import type { PlantLikesCounterRepository } from '../../../../src/Contexts/Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import { EraseDueAccounts } from '../../../../src/Contexts/PersonalData/application/services/EraseDueAccounts.js';
import { USER_OWNED_RECORD_KINDS } from '../../../../src/Contexts/PersonalData/domain/index.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { AuthRepositoryMock } from '../../Auth/__mocks__/AuthRepositoryMock.js';
import { UnitOfWorkMock } from '../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../shared/fixtures/random.js';
import { OwnedRecordsEraserMock } from '../__mocks__/OwnedRecordsEraserMock.js';

const NOW = new Date('2026-12-10T12:00:00.000Z');
const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;
const SAFETY_MARGIN_MS = 60 * 1000;
const CUTOFF = new Date(NOW.getTime() - SESSION_LIFETIME_MS - SAFETY_MARGIN_MS);
const BATCH_SIZE = 100;
const ACCOUNTS_PER_RUN = 100;

const buildLogger = (): jest.Mocked<AppLogger> => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

describe('EraseDueAccounts', () => {
  let authRepository: AuthRepositoryMock;
  let eraser: OwnedRecordsEraserMock;
  let unitOfWork: UnitOfWorkMock;
  let decrementMany: jest.Mock<Promise<void>, [readonly string[]]>;
  let logger: jest.Mocked<AppLogger>;
  let eraseDueAccounts: EraseDueAccounts;

  beforeEach(() => {
    authRepository = new AuthRepositoryMock();
    eraser = new OwnedRecordsEraserMock();
    unitOfWork = new UnitOfWorkMock();
    decrementMany = jest.fn<Promise<void>, [readonly string[]]>();
    decrementMany.mockImplementation(
      unitOfWork.trace('decrementMany', () => Promise.resolve())
    );
    const plantLikesCounterRepository: PlantLikesCounterRepository = {
      increment: jest.fn(),
      decrement: jest.fn(),
      decrementMany,
      getLikesCount: jest.fn(),
      getLikesCounts: jest.fn()
    };
    logger = buildLogger();
    eraseDueAccounts = new EraseDueAccounts({
      authRepository,
      ownedRecordsEraser: eraser,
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
    eraser.runOnEveryBatch(() => {
      insideUnit.push(unitOfWork.isInsideUnit());
    });

    await eraseDueAccounts.execute();

    expect(insideUnit).toHaveLength(USER_OWNED_RECORD_KINDS.length);
    expect(insideUnit.every(Boolean)).toBe(true);
    expect(unitOfWork.runCount).toBe(USER_OWNED_RECORD_KINDS.length);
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
      deletedByKind
    });
  });
});
