import type { Mock, Mocked } from 'vitest';

import type { PlantLikesCounterRepository } from '../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import { Username } from '../../../../src/Contexts/Auth/domain/value-objects/Username.js';
import { EraseDueAccounts } from '../../../../src/Contexts/PersonalData/application/services/EraseDueAccounts.js';
import {
  AUDITED_RECORD_KINDS,
  ERASABLE_RECORD_KINDS,
  USER_OWNED_RECORD_KINDS
} from '../../../../src/Contexts/PersonalData/domain/index.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { maskValue } from '../../../../src/Contexts/shared/plugins/masking/maskValue.js';
import { AuthRepositoryMock } from '../../Auth/__mocks__/AuthRepositoryMock.js';
import { UserMother } from '../../Auth/domain/mothers/UserMother.js';
import { UnitOfWorkMock } from '../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../shared/fixtures/random.js';
import { AuthorEraserMock } from '../__mocks__/AuthorEraserMock.js';
import { OwnedRecordsEraserMock } from '../__mocks__/OwnedRecordsEraserMock.js';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;
const SAFETY_MARGIN_MS = 60 * 1000;
const CUTOFF = new Date(NOW.getTime() - SESSION_LIFETIME_MS - SAFETY_MARGIN_MS);
const BATCH_SIZE = 100;
const ACCOUNTS_PER_RUN = 100;
const USERNAME = 'marta';
/** One batch per kind, one for the invitations and one per audited kind. */
const UNITS_OF_AN_EMPTY_ACCOUNT =
  ERASABLE_RECORD_KINDS.length + 1 + AUDITED_RECORD_KINDS.length;

const buildLogger = (): Mocked<AppLogger> => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

describe('EraseDueAccounts', () => {
  let authRepository: AuthRepositoryMock;
  let eraser: OwnedRecordsEraserMock;
  let authorEraser: AuthorEraserMock;
  let unitOfWork: UnitOfWorkMock;
  let decrementMany: Mock<(...args: [readonly string[]]) => Promise<void>>;
  let logger: Mocked<AppLogger>;
  let eraseDueAccounts: EraseDueAccounts;

  beforeEach(() => {
    authRepository = new AuthRepositoryMock();
    authRepository.setSearchByIdResult(
      UserMother.active({ username: new Username(USERNAME) })
    );
    eraser = new OwnedRecordsEraserMock();
    authorEraser = new AuthorEraserMock();
    unitOfWork = new UnitOfWorkMock();
    decrementMany = vi.fn<(...args: [readonly string[]]) => Promise<void>>();
    decrementMany.mockImplementation(
      unitOfWork.trace('decrementMany', () => Promise.resolve())
    );
    const plantLikesCounterRepository: PlantLikesCounterRepository = {
      setLikesCount: vi.fn(),
      decrementMany,
      getLikesCount: vi.fn(),
      getLikesCounts: vi.fn()
    };
    logger = buildLogger();
    eraseDueAccounts = new EraseDueAccounts({
      authRepository,
      ownedRecordsEraser: eraser,
      authorEraser,
      plantLikesCounterRepository,
      unitOfWork,
      clock: () => NOW,
      logger,
      sessionLifetimeMs: SESSION_LIFETIME_MS
    });
  });

  it('asks for at most one page of accounts whose request is older than one session lifetime plus a minute', async () => {
    await eraseDueAccounts.execute();

    authRepository.assertDueAccountsAskedWith(CUTOFF, ACCOUNTS_PER_RUN);
  });

  it('erases every kind of record of a due account, then the account', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);
    for (const kind of USER_OWNED_RECORD_KINDS) eraser.hold(userId, kind, 2);

    const outcome = await eraseDueAccounts.execute();

    expect(
      USER_OWNED_RECORD_KINDS.map((kind) => eraser.batchesOf(userId, kind))
    ).toEqual(USER_OWNED_RECORD_KINDS.map(() => 1));
    expect(await eraser.holdsAny(userId)).toBe(false);
    authRepository.assertDeletedIfDue(userId, CUTOFF);
    expect(outcome).toEqual({
      erasedAccounts: 1,
      deletedRecords: 2 * USER_OWNED_RECORD_KINDS.length,
      keptAccounts: 0,
      failedAccounts: 0
    });
  });

  it('erases the seed lots right after the crops sown from them', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);
    for (const kind of USER_OWNED_RECORD_KINDS) eraser.hold(userId, kind, 1);

    await eraseDueAccounts.execute();

    const erasedKinds = eraser.batches.map(({ kind }) => kind);
    expect(erasedKinds.indexOf('seedLots')).toBe(
      erasedKinds.indexOf('crops') + 1
    );
  });

  it('erases a kind in batches of at most 100 until a batch comes back short', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);
    eraser.hold(userId, 'crops', 2 * BATCH_SIZE + 1);

    await eraseDueAccounts.execute();

    expect(eraser.batchesOf(userId, 'crops')).toBe(3);
    expect(eraser.batches.every(({ limit }) => limit === BATCH_SIZE)).toBe(
      true
    );
  });

  it('runs every batch in its own unit of work', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);
    const insideUnit: boolean[] = [];
    const recordUnit = (): void => {
      insideUnit.push(unitOfWork.isInsideUnit());
    };
    eraser.runOnEveryBatch(recordUnit);
    authorEraser.runOnEveryBatch(recordUnit);

    await eraseDueAccounts.execute();

    expect(insideUnit).toHaveLength(UNITS_OF_AN_EMPTY_ACCOUNT);
    expect(insideUnit.every(Boolean)).toBe(true);
    expect(unitOfWork.runCount).toBe(UNITS_OF_AN_EMPTY_ACCOUNT);
  });

  it('lowers the counter of every liked plant in the unit of work that deleted the likes', async () => {
    const userId = random.uuid();
    const plantIds = [random.uuid(), random.uuid()];
    authRepository.setIdsDueForErasure([userId]);
    eraser.holdLikes(userId, plantIds);

    await eraseDueAccounts.execute();

    expect(decrementMany).toHaveBeenCalledTimes(1);
    expect(decrementMany).toHaveBeenCalledWith(plantIds);
    expect(unitOfWork.tracedCalls).toEqual([
      expect.objectContaining({ name: 'decrementMany', insideUnit: true })
    ]);
  });

  it('touches no counter when the account liked nothing', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);
    eraser.hold(userId, 'beds', 1);

    await eraseDueAccounts.execute();

    expect(decrementMany).not.toHaveBeenCalled();
  });

  it('keeps the account when a record was written while it was being erased', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);
    eraser.receivesLateRecordFor(userId);

    const outcome = await eraseDueAccounts.execute();

    expect(authRepository.accountsDeletedIfDue()).toEqual([]);
    expect(outcome).toMatchObject({ erasedAccounts: 0, keptAccounts: 1 });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('counts as kept, not failed, an account that is no longer due or already gone', async () => {
    authRepository.setIdsDueForErasure([random.uuid()]);
    authRepository.setDeleteIfDueForErasureResult(false);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome).toMatchObject({
      erasedAccounts: 0,
      keptAccounts: 1,
      failedAccounts: 0
    });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('logs a failing account and goes on with the others', async () => {
    const failing = random.uuid();
    const healthy = random.uuid();
    const failure = new TypeError('storage unavailable');
    authRepository.setIdsDueForErasure([failing, healthy]);
    eraser.failFor(failing, failure);

    const outcome = await eraseDueAccounts.execute();

    expect(authRepository.accountsDeletedIfDue()).toEqual([healthy]);
    expect(outcome).toMatchObject({ erasedAccounts: 1, failedAccounts: 1 });
    expect(logger.error).toHaveBeenCalledWith(
      'Account could not be erased',
      failure,
      { userId: failing }
    );
  });

  it('warns when a full page of accounts is due, so a backlog shows', async () => {
    authRepository.setIdsDueForErasure(
      Array.from({ length: ACCOUNTS_PER_RUN }, () => random.uuid())
    );

    await eraseDueAccounts.execute();

    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('logs each erased account by id with the records deleted per kind', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);
    eraser.hold(userId, 'locations', 2);

    const deletedByKind: unknown = expect.objectContaining({
      locations: 2,
      beds: 0
    });

    await eraseDueAccounts.execute();

    expect(logger.info).toHaveBeenCalledWith('Account erased', {
      userId,
      deletedByKind,
      detachedInvitations: 0,
      markedRecords: 0
    });
  });

  it('logs the count of every kind without the masking hiding one', async () => {
    const userId = random.uuid();
    authRepository.setIdsDueForErasure([userId]);

    await eraseDueAccounts.execute();

    const logged = logger.info.mock.calls.find(
      ([message]) => message === 'Account erased'
    )?.[1];
    expect(maskValue(logged)).toEqual(logged);
  });

  describe('an account that shares locations', () => {
    const dueAccount = (): string => {
      const userId = random.uuid();
      authRepository.setIdsDueForErasure([userId]);
      return userId;
    };

    it('ends the invited emails, then the accesses to its locations, and only then deletes its records', async () => {
      dueAccount();

      await eraseDueAccounts.execute();

      expect(eraser.steps).toEqual([
        'sentInvitations',
        'grantedAccesses',
        ...USER_OWNED_RECORD_KINDS,
        'heldAccesses',
        'invitationQuota',
        'sessions',
        'invitations'
      ]);
      expect(authorEraser.kinds).toEqual(AUDITED_RECORD_KINDS);
    });

    it('waits for the next run when it ended the access of an editor, without a warning', async () => {
      const userId = dueAccount();
      eraser.hold(userId, 'grantedAccesses', 1);

      const first = await eraseDueAccounts.execute();

      expect(first).toMatchObject({ erasedAccounts: 0, keptAccounts: 1 });
      expect(authRepository.accountsDeletedIfDue()).toEqual([]);
      expect(logger.info.mock.calls).toEqual([
        ['Account kept: access of editors just ended', { userId }]
      ]);
      expect(logger.warn).not.toHaveBeenCalled();

      eraser.hold(userId, 'beds', 1);
      const second = await eraseDueAccounts.execute();

      expect(second).toMatchObject({ erasedAccounts: 1, deletedRecords: 1 });
      expect(authRepository.accountsDeletedIfDue()).toEqual([userId]);
    });

    it('does not wait when it only edited locations of others', async () => {
      const userId = dueAccount();
      eraser.hold(userId, 'heldAccesses', 2);

      const outcome = await eraseDueAccounts.execute();

      expect(outcome).toMatchObject({ erasedAccounts: 1, deletedRecords: 2 });
    });

    it.each(['reminders', 'cultivationLogEntries'] as const)(
      'takes the name out of the %s that others keep, in batches of 100',
      async (kind) => {
        dueAccount();
        authorEraser.names(USERNAME, kind, BATCH_SIZE + 1);

        const outcome = await eraseDueAccounts.execute();

        expect(outcome).toMatchObject({ erasedAccounts: 1, deletedRecords: 0 });
        expect(await authorEraser.namesAny(USERNAME)).toBe(false);
      }
    );

    it('goes on in batches of 100 with the invitations and the names', async () => {
      const userId = dueAccount();
      eraser.receiveInvitations(userId, BATCH_SIZE + 1);
      authorEraser.names(USERNAME, 'crops', 2 * BATCH_SIZE);

      const outcome = await eraseDueAccounts.execute();

      expect(outcome).toMatchObject({ erasedAccounts: 1, deletedRecords: 0 });
      expect(logger.info).toHaveBeenCalledWith(
        'Account erased',
        expect.objectContaining({
          detachedInvitations: BATCH_SIZE + 1,
          markedRecords: 2 * BATCH_SIZE
        })
      );
    });

    it('keeps the account while a record still names it', async () => {
      const userId = dueAccount();
      authorEraser.receivesLateNameOf(USERNAME);

      const outcome = await eraseDueAccounts.execute();

      expect(outcome).toMatchObject({ erasedAccounts: 0, keptAccounts: 1 });
      expect(authRepository.accountsDeletedIfDue()).toEqual([]);
      expect(logger.warn).toHaveBeenCalledWith(expect.any(String), undefined, {
        userId
      });
    });

    it('never logs its username', async () => {
      const userId = dueAccount();
      authorEraser.names(USERNAME, 'beds', 1);
      eraser.hold(userId, 'grantedAccesses', 1);

      await eraseDueAccounts.execute();
      await eraseDueAccounts.execute();

      expect(
        JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls])
      ).not.toContain(USERNAME);
    });
  });

  it('deletes nothing for an account that no longer exists', async () => {
    authRepository.setIdsDueForErasure([random.uuid()]);
    authRepository.setSearchByIdResult(null);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome).toMatchObject({ keptAccounts: 1, failedAccounts: 0 });
    expect(eraser.steps).toEqual([]);
  });
});
