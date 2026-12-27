import { type Binary, Collection } from 'mongodb';

import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import type { UserSession } from '../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import { randomUserSessionId } from '../../../../../src/Contexts/Auth/domain/UserSessionId.js';
import { MongoAuthRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { MongoSessionCheckReader } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoSessionCheckReader.js';
import { MongoUserSessionRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoUserSessionRepository.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { InternalServerError } from '../../../../../src/shared/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { UserSessionMother } from '../../domain/mothers/UserSessionMother.js';

describe('MongoSessionCheckReader', () => {
  let context: DbTestContext;
  let reader: MongoSessionCheckReader;

  const storeSessionOf = async (user: User): Promise<UserSession> => {
    const session = UserSessionMother.of(user);
    await new MongoAuthRepository({ db: context.db }).create(user);
    await new MongoUserSessionRepository({ db: context.db }).create(session);
    return session;
  };

  const change = async (
    collection: string,
    id: string,
    fields: Record<string, unknown>
  ): Promise<void> => {
    const { matchedCount } = await context.db
      .collection<{ _id: Binary | string }>(collection)
      .updateOne({ _id: toMongoId(id) }, { $set: fields });
    expect(matchedCount).toBe(1);
  };

  beforeAll(async () => {
    context = await createDbTestContext();
    reader = new MongoSessionCheckReader({ db: context.db });
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('answers the session with the stored identity, roles and generation of its account', async () => {
    const user = UserMother.withSessionGeneration({ number: 2 });
    const session = await storeSessionOf(user);
    await storeSessionOf(UserMother.active());

    expect(await reader.read(session.id)).toEqual({
      session,
      account: {
        id: user.id,
        email: user.email.value,
        username: user.username.value,
        roles: user.roles.toPrimitives(),
        sessionGeneration: user.sessionGeneration,
        isPendingDeletion: false
      }
    });
  });

  it('says when the account waits for deletion', async () => {
    const session = await storeSessionOf(UserMother.pendingDeletion());

    expect((await reader.read(session.id))?.account?.isPendingDeletion).toBe(
      true
    );
  });

  it('answers the session alone when its account is gone', async () => {
    const session = UserSessionMother.create();
    await new MongoUserSessionRepository({ db: context.db }).create(session);

    expect(await reader.read(session.id)).toEqual({ session });
  });

  it('answers nothing for an unknown session', async () => {
    expect(await reader.read(randomUserSessionId())).toBeNull();
  });

  it.each([
    [
      'generation of the account',
      (session: UserSession) =>
        change('users', session.userId, { sessionGeneration: { number: 'x' } })
    ],
    [
      'generation of the session',
      (session: UserSession) =>
        change('user_sessions', session.id, { generation: 'x' })
    ]
  ])(
    'fails as an internal error when the stored %s cannot be read',
    async (_case, corrupt) => {
      const session = await storeSessionOf(UserMother.active());
      await corrupt(session);

      await expect(reader.read(session.id)).rejects.toThrow(
        InternalServerError
      );
    }
  );

  it('reads both collections by id in one operation, without the password', async () => {
    const session = await storeSessionOf(UserMother.active());
    const aggregate = jest.spyOn(Collection.prototype, 'aggregate');
    await reader.read(session.id);
    const calls = [...aggregate.mock.calls];
    aggregate.mockRestore();

    expect(calls).toHaveLength(1);
    const [pipeline, options] = calls[0] ?? [];
    expect(options).toEqual({ readPreference: 'primary' });

    const sessions = context.db.collection('user_sessions');
    const [raw] = await sessions.aggregate(pipeline).toArray();
    expect(JSON.stringify(raw)).not.toContain('password');

    const explain = await sessions
      .aggregate(pipeline)
      .explain('executionStats');
    expect(explain).toMatchObject({
      stages: [
        { $cursor: { executionStats: { totalDocsExamined: 1 } } },
        { indexesUsed: ['_id_'], collectionScans: 0, totalDocsExamined: 1 }
      ]
    });
    expect(JSON.stringify(explain)).not.toContain('COLLSCAN');
  });
});
