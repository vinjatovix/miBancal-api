import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import { DomainUnauthorizedException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  EncrypterAdapterMock,
  UserSessionRepositoryMock
} from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { SESSION_LIFETIME_MS } from '../../domain/mothers/UserSessionMother.js';
import { sessionOpenerWith } from '../__fixtures__/sessionOpening.js';

const NOW = new Date('2026-12-25T10:00:00.000Z');

describe('SessionOpener', () => {
  let encrypter: EncrypterAdapterMock;
  let sessions: UserSessionRepositoryMock;

  const open = (user: User): Promise<string> =>
    sessionOpenerWith({
      encrypter,
      userSessionRepository: sessions,
      sessionClock: () => NOW
    }).open(user);

  beforeEach(() => {
    encrypter = new EncrypterAdapterMock();
    sessions = new UserSessionRepositoryMock();
  });

  it('stores one session with the generation of the account it was given', async () => {
    const user = UserMother.withSessionGeneration({ number: 3 });

    await open(user);

    const expiresAt = new Date(NOW.getTime() + SESSION_LIFETIME_MS);
    const { claims, expiresAt: tokenExpiresAt } = encrypter.onlySigned();
    expect(sessions.sessions()).toEqual([
      {
        id: claims.sid,
        userId: user.id,
        generation: 3,
        openedAt: NOW,
        expiresAt
      }
    ]);
    expect(tokenExpiresAt).toEqual(expiresAt);
  });

  it('keeps the other sessions of the account', async () => {
    const user = UserMother.active();

    await open(user);
    await open(user);

    expect(sessions.sessions()).toHaveLength(2);
  });

  it('stores nothing when the token cannot be signed', async () => {
    encrypter.setSignedToken(null);

    await expect(open(UserMother.active())).rejects.toThrow(
      DomainUnauthorizedException
    );

    expect(sessions.sessions()).toEqual([]);
  });

  it('gives no token when the session was not stored', async () => {
    const failure = new TypeError('The database does not answer');
    sessions.failWith(failure);

    await expect(open(UserMother.active())).rejects.toBe(failure);
  });
});
