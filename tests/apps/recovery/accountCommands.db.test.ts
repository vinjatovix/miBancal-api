jest.mock('../../../src/shared/infrastructure/config/loadEnvFile.js', () => ({
  loadEnvFile: jest.fn()
}));

import type { Binary, MongoClient } from 'mongodb';

import { runRecoveryCommand } from '../../../src/apps/recovery/runRecoveryCommand.js';
import type { User } from '../../../src/Contexts/Auth/domain/entities/User.js';
import { MongoAuthRepository } from '../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { toMongoId } from '../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { UserMother } from '../../Contexts/Auth/domain/mothers/UserMother.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { fakeTerminal } from './__fixtures__/fakeTerminal.js';

describe('commands on the accounts of a recovered database', () => {
  const originalEnv = process.env;
  let context: DbTestContext;
  let user: User;

  beforeAll(async () => {
    context = await createDbTestContext();
  });

  beforeEach(async () => {
    await context.reset();
    user = UserMother.active();
    await new MongoAuthRepository({ db: context.db }).create(user);
    process.env = {
      RECOVERY_MONGO_URI: `mongodb://owner:sekret@new.example/${context.db.databaseName}`
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  afterAll(async () => {
    await context.close();
  });

  const run = (command: string): Promise<number> =>
    runRecoveryCommand([command, user.id], {
      terminal: fakeTerminal([`new.example/${context.db.databaseName}`]),
      createClient: () =>
        ({
          connect: () => Promise.resolve(),
          close: () => Promise.resolve(),
          db: (name: string) => context.client.db(name)
        }) as unknown as MongoClient
    });

  const storedUser = () =>
    context.db
      .collection<{ _id: string | Binary }>('users')
      .findOne({ _id: toMongoId(user.id) });

  it('marks an account for deletion and keeps its password', async () => {
    await expect(run('mark-deletions')).resolves.toBe(0);

    await expect(storedUser()).resolves.toMatchObject({
      deletionRequestedAt: expect.any(Date) as Date,
      password: expect.any(String) as string
    });
  });

  it('cancels a password without marking the account for deletion', async () => {
    await expect(run('cancel-passwords')).resolves.toBe(0);

    const stored = await storedUser();
    expect(stored).not.toBeNull();
    expect(stored).not.toHaveProperty('password');
    expect(stored).not.toHaveProperty('deletionRequestedAt');
  });
});
