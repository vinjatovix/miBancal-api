import { asClass } from 'awilix';
import { FindCursor } from 'mongodb';

import { randomUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { MongoAccountNameReader } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAccountNameReader.js';
import { MongoAuthRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserMother } from '../../domain/mothers/UserMother.js';

describe('MongoAccountNameReader', () => {
  let context: DbTestContext;
  let reader: MongoAccountNameReader;

  beforeAll(async () => {
    context = await createDbTestContext({
      authRepository: asClass(MongoAuthRepository).singleton()
    });
    reader = new MongoAccountNameReader({ db: context.db });
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('answers the usernames and the emails of the named accounts only', async () => {
    const authRepository = context.container.resolve('authRepository');
    const named = UserMother.random();
    const another = UserMother.random();
    await authRepository.create(named);
    await authRepository.create(another);
    const ids = [named.id, named.id, randomUserId()];

    await expect(reader.usernamesOf(ids)).resolves.toEqual(
      new Map([[named.id, named.username.value]])
    );
    await expect(reader.emailsOf(ids)).resolves.toEqual(
      new Map([[named.id, named.email.value]])
    );
  });

  it('sees an account written earlier in the same unit of work', async () => {
    const authRepository = context.container.resolve('authRepository');
    const account = UserMother.random();

    const emails = await context.container
      .resolve('unitOfWork')
      .run(async () => {
        await authRepository.create(account);
        return reader.emailsOf([account.id]);
      });

    expect(emails.get(account.id)).toBe(account.email.value);
  });

  it('runs no query for an empty set', async () => {
    const query = jest.spyOn(FindCursor.prototype, 'toArray');

    await expect(reader.usernamesOf([])).resolves.toEqual(new Map());
    await expect(reader.emailsOf([])).resolves.toEqual(new Map());

    expect(query).not.toHaveBeenCalled();
    query.mockRestore();
  });
});
