import { AuthenticateSession } from '../../../../../src/Contexts/Auth/application/index.js';
import type { UserSession } from '../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import type { UnknownRecord } from '../../../../../src/shared/domain/types/UnknownRecord.js';
import { random } from '../../../shared/fixtures/index.js';
import {
  EncrypterAdapterMock,
  SessionCheckReaderFake
} from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { UserSessionMother } from '../../domain/mothers/UserSessionMother.js';

const TOKEN = 'the-token';

const TOKEN_EXPIRES_AT = new Date(
  Math.floor(Date.now() / 1000) * 1000 + 60 * 60 * 1000
);

const claimsOf = ({ id, userId }: UserSession): UnknownRecord => ({
  sid: id,
  id: userId,
  exp: TOKEN_EXPIRES_AT.getTime() / 1000,
  roles: ['admin']
});

describe('AuthenticateSession', () => {
  let encrypter: EncrypterAdapterMock;
  let reader: SessionCheckReaderFake;
  let authenticateSession: AuthenticateSession;

  beforeEach(() => {
    encrypter = new EncrypterAdapterMock();
    reader = new SessionCheckReaderFake();
    authenticateSession = new AuthenticateSession({
      encrypter,
      sessionCheckReader: reader,
      sessionClock: () => new Date()
    });
  });

  it('should answer the stored identity and roles, never those of the token', async () => {
    const user = UserMother.active();
    const session = UserSessionMother.of(user);
    reader.hold(session, user);
    encrypter.setVerifiedClaims(claimsOf(session));

    await expect(authenticateSession.execute(TOKEN)).resolves.toEqual({
      user: {
        id: user.id,
        email: user.email.value,
        username: user.username.value,
        roles: ['user']
      },
      session: { id: session.id, tokenExpiresAt: TOKEN_EXPIRES_AT }
    });
    encrypter.assertVerifyTokenHasBeenCalledWith(TOKEN);
  });

  it('should refuse a token that does not verify without reading the session', async () => {
    encrypter.setVerifiedClaims(null);

    await expect(authenticateSession.execute(TOKEN)).resolves.toEqual({
      rejection: 'invalid_token'
    });
    expect(reader.reads).toEqual([]);
  });

  it.each<[string, UnknownRecord]>([
    ['no session', { sid: undefined }],
    ['a session that is not an id', { sid: { $ne: null } }],
    ['an account that is not an id', { id: 'someone' }],
    ['no expiry', { exp: undefined }]
  ])(
    'should refuse a token with %s without reading the session',
    async (_case, claims) => {
      encrypter.setVerifiedClaims({
        ...claimsOf(UserSessionMother.create()),
        ...claims
      });

      await expect(authenticateSession.execute(TOKEN)).resolves.toEqual({
        rejection: 'token_without_session'
      });
      expect(reader.reads).toEqual([]);
    }
  );

  it('should refuse a session that is not stored', async () => {
    encrypter.setVerifiedClaims(claimsOf(UserSessionMother.create()));

    await expect(authenticateSession.execute(TOKEN)).resolves.toEqual({
      rejection: 'session_not_found'
    });
  });

  it('should refuse the session of another account', async () => {
    const user = UserMother.active();
    const session = UserSessionMother.of(user);
    reader.hold(session, user);
    encrypter.setVerifiedClaims({ ...claimsOf(session), id: random.uuid() });

    await expect(authenticateSession.execute(TOKEN)).resolves.toEqual({
      rejection: 'session_not_found'
    });
  });

  const user = UserMother.active();
  const signedOutEverywhere = UserMother.withSessionGeneration({ number: 1 });
  const waiting = UserMother.pendingDeletion();

  it.each([
    [
      'expired, also when it is closed',
      UserSessionMother.expired({ userId: user.id, closedAt: new Date() }),
      user,
      'session_expired'
    ],
    [
      'closed',
      UserSessionMother.of(user, { closedAt: new Date() }),
      user,
      'session_closed'
    ],
    [
      'closed, of an account that is gone',
      UserSessionMother.closed(),
      undefined,
      'session_closed'
    ],
    [
      'of an earlier generation',
      UserSessionMother.of(signedOutEverywhere, { generation: 0 }),
      signedOutEverywhere,
      'session_closed'
    ],
    [
      'of an account that waits for deletion',
      UserSessionMother.of(waiting),
      waiting,
      'session_closed'
    ],
    [
      'of an account that is gone',
      UserSessionMother.create(),
      undefined,
      'account_not_found'
    ]
  ])('should refuse a session %s', async (_case, session, account, reason) => {
    reader.hold(session, account);
    encrypter.setVerifiedClaims(claimsOf(session));

    await expect(authenticateSession.execute(TOKEN)).resolves.toEqual({
      rejection: reason
    });
  });

  it('should pass on a failure of the storage instead of refusing the session', async () => {
    const failure = new TypeError('The database does not answer');
    reader.failWith(failure);
    encrypter.setVerifiedClaims(claimsOf(UserSessionMother.create()));

    await expect(authenticateSession.execute(TOKEN)).rejects.toBe(failure);
  });
});
