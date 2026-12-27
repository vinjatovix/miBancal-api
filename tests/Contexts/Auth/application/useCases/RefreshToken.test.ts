import { RefreshToken } from '../../../../../src/Contexts/Auth/application/index.js';
import { SessionTokenSigner } from '../../../../../src/Contexts/Auth/application/services/index.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import type { UserSession } from '../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import { InvalidSessionException } from '../../../../../src/Contexts/Auth/domain/errors/index.js';
import { DomainUnauthorizedException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  AuthRepositoryMock,
  EncrypterAdapterMock,
  UserSessionRepositoryMock
} from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import {
  SESSION_LIFETIME_MS,
  UserSessionMother
} from '../../domain/mothers/UserSessionMother.js';

const NOW = new Date('2026-12-25T11:00:00.000Z');
const OPENED_AT = new Date('2026-12-25T10:00:00.000Z');
const RENEWED_EXPIRY = new Date(NOW.getTime() + SESSION_LIFETIME_MS);

describe('RefreshToken', () => {
  let repository: AuthRepositoryMock;
  let sessions: UserSessionRepositoryMock;
  let encrypter: EncrypterAdapterMock;

  const renew = (
    session: UserSession,
    tokenExpiresAt = session.expiresAt
  ): Promise<string> =>
    new RefreshToken({
      authRepository: repository,
      userSessionRepository: sessions,
      sessionTokenSigner: new SessionTokenSigner({ encrypter }),
      sessionClock: () => NOW,
      sessionLifetimeMs: SESSION_LIFETIME_MS
    }).run({
      userId: session.userId,
      sessionId: session.id,
      tokenExpiresAt
    });

  const holdSessionOf = (
    user: User,
    overrides: Parameters<typeof UserSessionMother.of>[1] = {}
  ): UserSession => {
    const session = UserSessionMother.of(user, {
      openedAt: OPENED_AT,
      ...overrides
    });
    repository.setSearchByIdResult(user);
    sessions.hold(session);

    return session;
  };

  beforeEach(() => {
    repository = new AuthRepositoryMock();
    sessions = new UserSessionRepositoryMock();
    encrypter = new EncrypterAdapterMock();
    encrypter.setSignedToken('renewed-token');
  });

  it('should renew the same session, with one expiry for the token and the session', async () => {
    const user = UserMother.active();
    const session = holdSessionOf(user);

    await expect(renew(session)).resolves.toBe('renewed-token');

    const { claims, expiresAt } = encrypter.onlySigned();
    expect(claims).toMatchObject({
      sid: session.id,
      id: user.id,
      roles: user.roles.toPrimitives()
    });
    expect(expiresAt).toEqual(RENEWED_EXPIRY);
    expect(sessions.sessions()).toEqual([
      { ...session.toPrimitives(), expiresAt: RENEWED_EXPIRY }
    ]);
    repository.assertSearchByIdHasBeenCalledWith(user.id);
  });

  it.each([
    ['the email is not validated', () => UserMother.pending()],
    ['the account is waiting to be deleted', () => UserMother.pendingDeletion()]
  ])('should refuse when %s', async (_case, userOf) => {
    const session = holdSessionOf(userOf());

    await expect(renew(session)).rejects.toThrow(InvalidSessionException);
    encrypter.assertNothingSigned();
  });

  it('should refuse when the account no longer exists', async () => {
    const session = holdSessionOf(UserMother.active());
    repository.setSearchByIdResult(null);

    await expect(renew(session)).rejects.toThrow(InvalidSessionException);
  });

  it('should refuse a session that is not stored', async () => {
    const user = UserMother.active();
    repository.setSearchByIdResult(user);

    await expect(renew(UserSessionMother.of(user))).rejects.toThrow(
      InvalidSessionException
    );
  });

  it.each([
    ['closed', { closedAt: OPENED_AT }],
    ['expired', { expiresAt: NOW }]
  ])('should refuse a session that is %s', async (_case, overrides) => {
    const session = holdSessionOf(UserMother.active(), overrides);

    await expect(renew(session, RENEWED_EXPIRY)).rejects.toThrow(
      InvalidSessionException
    );
    encrypter.assertNothingSigned();
  });

  it('should refuse when the password changed after the check of the request', async () => {
    const session = holdSessionOf(UserMother.active());
    repository.setSearchByIdResult(
      UserMother.withSessionGeneration({ number: 1 })
    );

    await expect(renew(session)).rejects.toThrow(InvalidSessionException);
    encrypter.assertNothingSigned();
  });

  it('should refuse a token that already expires at the maximum of the session', async () => {
    const openedAt = new Date(
      NOW.getTime() - 30 * 24 * 60 * 60 * 1000 + 60 * 1000
    );
    const session = holdSessionOf(UserMother.active(), {
      openedAt,
      expiresAt: UserSessionMother.maximumOf(openedAt)
    });

    await expect(renew(session)).rejects.toThrow(InvalidSessionException);
  });

  it('should discard the token when a sign-out was stored during the renewal', async () => {
    const session = holdSessionOf(UserMother.active());
    jest.spyOn(sessions, 'extend').mockResolvedValue(false);

    await expect(renew(session)).rejects.toThrow(InvalidSessionException);
  });

  it('should extend nothing when the token cannot be signed', async () => {
    encrypter.setSignedToken(null);
    const session = holdSessionOf(UserMother.active());

    await expect(renew(session)).rejects.toThrow(DomainUnauthorizedException);

    expect(encrypter.onlySigned().claims.sid).toBe(session.id);
    expect(sessions.extensions).toEqual([]);
  });
});
