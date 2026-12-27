import type { Binary, Db } from 'mongodb';

import { MongoPlantLikesCounterRepository } from '../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import type { User } from '../../../../src/Contexts/Auth/domain/entities/User.js';
import { MongoAuthRepository } from '../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { EraseDueAccounts } from '../../../../src/Contexts/PersonalData/application/index.js';
import {
  AUDITED_RECORD_KINDS,
  ERASABLE_RECORD_KINDS,
  ERASED_AUTHOR_MARK
} from '../../../../src/Contexts/PersonalData/domain/index.js';
import {
  MongoAuthorEraser,
  MongoOwnedRecordsEraser
} from '../../../../src/Contexts/PersonalData/infrastructure/index.js';
import type { UnitOfWork } from '../../../../src/Contexts/shared/application/interfaces/index.js';
import { toMongoId } from '../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserMother } from '../../Auth/domain/mothers/UserMother.js';
import {
  countOwnedRecords,
  storeOwnedRecords
} from '../fixtures/ownedRecords.js';

type StoredPlantCounter = { _id: string | Binary; likesCount: number };

const NOW = new Date('2026-12-10T12:00:00.000Z');
const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;
const LONG_AGO = new Date(NOW.getTime() - SESSION_LIFETIME_MS - 2 * 60 * 1000);
const RECENTLY = new Date(NOW.getTime() - 30 * 60 * 1000);

const silentLogger: AppLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

describe('EraseDueAccounts on MongoDB', () => {
  let context: DbTestContext;
  let db: Db;
  let authRepository: MongoAuthRepository;
  let eraseDueAccounts: EraseDueAccounts;

  const erasureWith = (unitOfWork: UnitOfWork): EraseDueAccounts =>
    new EraseDueAccounts({
      authRepository,
      ownedRecordsEraser: new MongoOwnedRecordsEraser({ db }),
      authorEraser: new MongoAuthorEraser({ db }),
      plantLikesCounterRepository: new MongoPlantLikesCounterRepository({ db }),
      unitOfWork,
      clock: () => NOW,
      logger: silentLogger,
      sessionLifetimeMs: SESSION_LIFETIME_MS
    });

  /** Runs whole units until `completed` of them, then fails like a stopped worker. */
  const stoppingAfter = (completed: number): UnitOfWork => {
    const unitOfWork = context.container.resolve<UnitOfWork>('unitOfWork');
    let started = 0;

    return {
      run: (work) => {
        started += 1;
        return started > completed
          ? Promise.reject(new TypeError('The worker stopped'))
          : unitOfWork.run(work);
      }
    };
  };

  const storeAccount = async (askedAt?: Date): Promise<User> => {
    const user =
      askedAt === undefined
        ? UserMother.active()
        : UserMother.pendingDeletion(UserMother.active(), askedAt);
    await authRepository.create(user);
    return user;
  };

  const storeOneOfEveryKind = async (userId: string): Promise<void> => {
    for (const kind of ERASABLE_RECORD_KINDS) {
      await storeOwnedRecords(db, kind, userId, 1);
    }
  };

  const recordsLeft = async (userId: string): Promise<number[]> =>
    Promise.all(
      ERASABLE_RECORD_KINDS.map((kind) => countOwnedRecords(db, kind, userId))
    );

  const noRecords = ERASABLE_RECORD_KINDS.map(() => 0);

  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    authRepository = new MongoAuthRepository({ db });
    eraseDueAccounts = erasureWith(
      context.container.resolve<UnitOfWork>('unitOfWork')
    );
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('erases nothing of an account whose sessions may still be valid', async () => {
    const user = await storeAccount(RECENTLY);
    await storeOneOfEveryKind(user.id);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome.erasedAccounts).toBe(0);
    expect(await authRepository.searchById(user.id)).not.toBeNull();
    expect(await recordsLeft(user.id)).toEqual(
      ERASABLE_RECORD_KINDS.map(() => 1)
    );
  });

  it('erases every record of a due account and, once its editors have had time to finish, the account, leaving other accounts untouched', async () => {
    const due = await storeAccount(LONG_AGO);
    const other = await storeAccount();
    await storeOneOfEveryKind(due.id);
    await storeOneOfEveryKind(other.id);

    const firstRun = await eraseDueAccounts.execute();

    expect(firstRun).toEqual({
      erasedAccounts: 0,
      deletedRecords: ERASABLE_RECORD_KINDS.length,
      keptAccounts: 1,
      failedAccounts: 0
    });
    expect(await authRepository.searchById(due.id)).not.toBeNull();

    const nextRun = await eraseDueAccounts.execute();

    expect(nextRun).toMatchObject({ erasedAccounts: 1, deletedRecords: 0 });
    expect(await recordsLeft(due.id)).toEqual(noRecords);
    expect(await authRepository.searchById(due.id)).toBeNull();
    expect(await recordsLeft(other.id)).toEqual(
      ERASABLE_RECORD_KINDS.map(() => 1)
    );
    expect(await authRepository.searchById(other.id)).not.toBeNull();
  });

  it('erases more records of one kind than fit in a batch', async () => {
    const due = await storeAccount(LONG_AGO);
    await storeOwnedRecords(db, 'crops', due.id, 250);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome.deletedRecords).toBe(250);
    expect(await countOwnedRecords(db, 'crops', due.id)).toBe(0);
  });

  it('lowers the likes counter of every plant the erased account liked', async () => {
    const due = await storeAccount(LONG_AGO);
    const [plantId] = await storeOwnedRecords(db, 'plantLikes', due.id, 1);
    if (plantId === undefined) throw new TypeError('No like was stored');
    const plants = db.collection<StoredPlantCounter>('plants');
    await plants.insertOne({ _id: toMongoId(plantId), likesCount: 3 });

    await eraseDueAccounts.execute();

    expect(
      (await plants.findOne({ _id: toMongoId(plantId) }))?.likesCount
    ).toBe(2);
  });

  it('deletes every session of the account and keeps those of the others', async () => {
    const due = await storeAccount(LONG_AGO);
    const other = await storeAccount();
    await storeOwnedRecords(db, 'sessions', due.id, 3);
    await storeOwnedRecords(db, 'sessions', other.id, 2);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome).toMatchObject({ erasedAccounts: 1, deletedRecords: 3 });
    expect(await countOwnedRecords(db, 'sessions', due.id)).toBe(0);
    expect(await countOwnedRecords(db, 'sessions', other.id)).toBe(2);
  });

  it('finishes an erasure that stopped half-way', async () => {
    const due = await storeAccount(LONG_AGO);
    await storeOwnedRecords(db, 'reminders', due.id, 2);
    await storeOwnedRecords(db, 'bookmarks', due.id, 1);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome.erasedAccounts).toBe(1);
    expect(await recordsLeft(due.id)).toEqual(noRecords);
    expect(await authRepository.searchById(due.id)).toBeNull();
  });

  it('deletes what an editor wrote in the garden between two runs', async () => {
    const due = await storeAccount(LONG_AGO);
    await storeOwnedRecords(db, 'grantedAccesses', due.id, 1);
    await eraseDueAccounts.execute();
    await storeOwnedRecords(db, 'crops', due.id, 1);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome).toMatchObject({ erasedAccounts: 1, deletedRecords: 1 });
    expect(await recordsLeft(due.id)).toEqual(noRecords);
  });

  describe('stopped after some of its units of work', () => {
    const UNITS =
      ERASABLE_RECORD_KINDS.length + 1 + AUDITED_RECORD_KINDS.length;

    it.each(Array.from({ length: UNITS }, (_unit, completed) => completed))(
      'is finished by the following runs after %i of them',
      async (completed) => {
        const due = await storeAccount(LONG_AGO);
        const { username } = due.toPrimitives();
        const owner = await storeAccount();
        await storeOneOfEveryKind(due.id);
        const entries = db.collection('location_invited_emails');
        await storeOwnedRecords(db, 'sentInvitations', owner.id, 1);
        await entries.updateOne(
          { ownerId: toMongoId(owner.id) },
          { $set: { invitation: { accountId: toMongoId(due.id) } } }
        );
        await storeOwnedRecords(db, 'beds', owner.id, 1);
        await db.collection('beds').updateOne(
          { userId: toMongoId(owner.id) },
          {
            $set: {
              metadata: { createdBy: username, updatedBy: username },
              version: 0
            }
          }
        );

        await storeOwnedRecords(db, 'reminders', owner.id, 1);
        await db.collection('reminders').updateOne(
          { userId: toMongoId(owner.id) },
          {
            $set: {
              metadata: { createdBy: username, updatedBy: username },
              version: 0
            }
          }
        );
        await storeOwnedRecords(db, 'cultivationLogEntries', owner.id, 1);
        await db
          .collection('cultivation_log_entries')
          .updateOne(
            { userId: toMongoId(owner.id) },
            { $set: { recordedBy: username } }
          );

        const stopped = await erasureWith(stoppingAfter(completed)).execute();

        expect(stopped).toMatchObject({ failedAccounts: 1, erasedAccounts: 0 });
        expect(await authRepository.searchById(due.id)).not.toBeNull();

        await eraseDueAccounts.execute();
        await eraseDueAccounts.execute();

        expect(await authRepository.searchById(due.id)).toBeNull();
        expect(await recordsLeft(due.id)).toEqual(noRecords);
        expect(
          await entries.findOne({ ownerId: toMongoId(owner.id) })
        ).not.toHaveProperty('invitation');
        expect(
          await db.collection('beds').findOne({ userId: toMongoId(owner.id) })
        ).toMatchObject({
          metadata: {
            createdBy: ERASED_AUTHOR_MARK,
            updatedBy: ERASED_AUTHOR_MARK
          },
          version: 1
        });
        expect(
          await db
            .collection('reminders')
            .findOne({ userId: toMongoId(owner.id) })
        ).toMatchObject({
          metadata: {
            createdBy: ERASED_AUTHOR_MARK,
            updatedBy: ERASED_AUTHOR_MARK
          },
          version: 1
        });
        const entry = await db
          .collection('cultivation_log_entries')
          .findOne({ userId: toMongoId(owner.id) });
        expect(entry).toMatchObject({
          recordedBy: ERASED_AUTHOR_MARK,
          version: 1
        });
        expect(entry).not.toHaveProperty('metadata');
      }
    );
  });
});
