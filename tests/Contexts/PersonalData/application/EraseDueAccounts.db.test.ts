import type { Binary, Db } from 'mongodb';

import { MongoPlantLikesCounterRepository } from '../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import type { User } from '../../../../src/Contexts/Auth/domain/entities/User.js';
import { MongoAuthRepository } from '../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { EraseDueAccounts } from '../../../../src/Contexts/PersonalData/application/index.js';
import { USER_OWNED_RECORD_KINDS } from '../../../../src/Contexts/PersonalData/domain/index.js';
import { MongoOwnedRecordsEraser } from '../../../../src/Contexts/PersonalData/infrastructure/index.js';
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

  const storeAccount = async (askedAt?: Date): Promise<User> => {
    const user =
      askedAt === undefined
        ? UserMother.active()
        : UserMother.pendingDeletion(UserMother.active(), askedAt);
    await authRepository.create(user);
    return user;
  };

  const storeOneOfEveryKind = async (userId: string): Promise<void> => {
    for (const kind of USER_OWNED_RECORD_KINDS) {
      await storeOwnedRecords(db, kind, userId, 1);
    }
  };

  const recordsLeft = async (userId: string): Promise<number[]> =>
    Promise.all(
      USER_OWNED_RECORD_KINDS.map((kind) => countOwnedRecords(db, kind, userId))
    );

  const noRecords = USER_OWNED_RECORD_KINDS.map(() => 0);

  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    authRepository = new MongoAuthRepository({ db });
    eraseDueAccounts = new EraseDueAccounts({
      authRepository,
      ownedRecordsEraser: new MongoOwnedRecordsEraser({ db }),
      plantLikesCounterRepository: new MongoPlantLikesCounterRepository({ db }),
      unitOfWork: context.container.resolve<UnitOfWork>('unitOfWork'),
      clock: () => NOW,
      logger: silentLogger,
      sessionLifetimeMs: SESSION_LIFETIME_MS
    });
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
      USER_OWNED_RECORD_KINDS.map(() => 1)
    );
  });

  it('erases every record of a due account and then the account, leaving other accounts untouched', async () => {
    const due = await storeAccount(LONG_AGO);
    const other = await storeAccount();
    await storeOneOfEveryKind(due.id);
    await storeOneOfEveryKind(other.id);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome).toEqual({
      erasedAccounts: 1,
      deletedRecords: USER_OWNED_RECORD_KINDS.length,
      keptAccounts: 0,
      failedAccounts: 0
    });
    expect(await recordsLeft(due.id)).toEqual(noRecords);
    expect(await authRepository.searchById(due.id)).toBeNull();
    expect(await recordsLeft(other.id)).toEqual(
      USER_OWNED_RECORD_KINDS.map(() => 1)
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

  it('finishes an erasure that stopped half-way', async () => {
    const due = await storeAccount(LONG_AGO);
    await storeOwnedRecords(db, 'reminders', due.id, 2);
    await storeOwnedRecords(db, 'bookmarks', due.id, 1);

    const outcome = await eraseDueAccounts.execute();

    expect(outcome.erasedAccounts).toBe(1);
    expect(await recordsLeft(due.id)).toEqual(noRecords);
    expect(await authRepository.searchById(due.id)).toBeNull();
  });
});
