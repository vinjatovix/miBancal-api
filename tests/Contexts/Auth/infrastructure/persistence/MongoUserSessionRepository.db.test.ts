import { type Binary, type Collection, UUID } from 'mongodb';

import type { UserSession } from '../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import { randomUserSessionId } from '../../../../../src/Contexts/Auth/domain/UserSessionId.js';
import { MongoUserSessionRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoUserSessionRepository.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { UserSessionMother } from '../../domain/mothers/UserSessionMother.js';

type RawSession = { _id: Binary | string } & Record<string, unknown>;

const HOUR_MS = 60 * 60 * 1000;

describe('MongoUserSessionRepository', () => {
  let context: DbTestContext;
  let repository: MongoUserSessionRepository;

  const collection = (): Collection<RawSession> =>
    context.db.collection<RawSession>('user_sessions');

  const stored = (session: UserSession) =>
    collection().findOne({ _id: toMongoId(session.id) });

  const store = async (session: UserSession): Promise<UserSession> => {
    await repository.create(session);
    return session;
  };

  const later = (session: UserSession): Date =>
    new Date(session.expiresAt.getTime() + HOUR_MS);

  beforeAll(async () => {
    context = await createDbTestContext();
    repository = new MongoUserSessionRepository({ db: context.db });
  });

  beforeEach(async () => {
    await context.reset();
  });

  afterAll(async () => {
    await context.close();
  });

  it('stores exactly the fields of an open session', async () => {
    const session = await store(UserSessionMother.create({ generation: 2 }));

    expect(await stored(session)).toEqual({
      _id: new UUID(session.id).toBinary(),
      userId: new UUID(session.userId).toBinary(),
      generation: 2,
      openedAt: session.openedAt,
      expiresAt: session.expiresAt
    });
  });

  it('answers a stored session equal to the one it stored', async () => {
    const session = await store(UserSessionMother.closed());

    expect(await repository.searchById(session.id)).toEqual(session);
    expect(await repository.searchById(randomUserSessionId())).toBeNull();
  });

  describe('extension', () => {
    it('moves the expiry forward', async () => {
      const session = await store(UserSessionMother.create());

      await expect(
        repository.extend(session.id, later(session), new Date())
      ).resolves.toBe(true);

      expect((await stored(session))?.expiresAt).toEqual(later(session));
    });

    it.each([
      ['the same', 0],
      ['an earlier', -HOUR_MS]
    ])(
      'is served with %s expiry and never moves it back',
      async (_case, difference) => {
        const session = await store(UserSessionMother.create());
        const expiresAt = new Date(session.expiresAt.getTime() + difference);

        await expect(
          repository.extend(session.id, expiresAt, new Date())
        ).resolves.toBe(true);

        expect((await stored(session))?.expiresAt).toEqual(session.expiresAt);
      }
    );

    it.each([
      ['closed', () => UserSessionMother.closed()],
      ['expired', () => UserSessionMother.expired()]
    ])('does not match a session that is %s', async (_case, sessionOf) => {
      const session = await store(sessionOf());

      await expect(
        repository.extend(session.id, later(session), new Date())
      ).resolves.toBe(false);
    });

    it('does not match a session at the instant of its expiry', async () => {
      const session = await store(UserSessionMother.create());

      await expect(
        repository.extend(session.id, later(session), session.expiresAt)
      ).resolves.toBe(false);

      expect((await stored(session))?.expiresAt).toEqual(session.expiresAt);
    });

    it('never stores a session that is missing', async () => {
      const missing = UserSessionMother.create();

      await expect(
        repository.extend(missing.id, later(missing), new Date())
      ).resolves.toBe(false);

      expect(await collection().countDocuments()).toBe(0);
    });
  });

  describe('closing', () => {
    it('stores the closing time and leaves the other sessions open', async () => {
      const session = await store(UserSessionMother.create());
      const other = await store(
        UserSessionMother.create({ userId: session.userId })
      );
      const closedAt = new Date('2026-12-25T10:00:00.000Z');

      await expect(repository.close(session.id, closedAt)).resolves.toBe(true);

      expect((await stored(session))?.closedAt).toEqual(closedAt);
      expect(await stored(other)).not.toHaveProperty('closedAt');
    });

    it('keeps the first closing time of a closed session', async () => {
      const session = await store(UserSessionMother.closed());

      await expect(repository.close(session.id, later(session))).resolves.toBe(
        false
      );

      expect((await stored(session))?.closedAt).toEqual(session.closedAt);
    });

    it('answers that there was nothing to close when it is missing', async () => {
      await expect(
        repository.close(randomUserSessionId(), new Date())
      ).resolves.toBe(false);
    });
  });
});
