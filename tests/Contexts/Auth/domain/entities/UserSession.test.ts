import type { UserSessionPrimitives } from '../../../../../src/Contexts/Auth/domain/entities/types/UserSessionPrimitives.js';
import { UserSession } from '../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import { InvalidSessionException } from '../../../../../src/Contexts/Auth/domain/errors/index.js';
import { randomUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  SESSION_LIFETIME_MS,
  UserSessionMother
} from '../mothers/UserSessionMother.js';

const OPENED_AT = new Date('2026-12-01T10:00:00.750Z');
const FIRST_EXPIRY = new Date('2026-12-01T12:00:00.000Z');
const MAXIMUM = new Date('2026-12-31T10:00:00.000Z');

const openedAt = (at: Date): UserSession =>
  UserSession.open({
    userId: randomUserId(),
    generation: 0,
    at,
    lifetimeMs: SESSION_LIFETIME_MS
  });

const renew = (tokenExpiresAt: Date, at: Date): Date =>
  UserSessionMother.create({ openedAt: OPENED_AT }).renewedExpiry({
    tokenExpiresAt,
    at,
    lifetimeMs: SESSION_LIFETIME_MS
  });

describe('UserSession', () => {
  it('opens for one account and one token lifetime, in whole seconds', () => {
    const userId = randomUserId();

    const session = UserSession.open({
      userId,
      generation: 4,
      at: OPENED_AT,
      lifetimeMs: SESSION_LIFETIME_MS
    });

    expect(session.toPrimitives()).toEqual({
      id: session.id,
      userId,
      generation: 4,
      openedAt: OPENED_AT,
      expiresAt: FIRST_EXPIRY
    });
    expect(session.isClosed()).toBe(false);
  });

  it('never lasts more than 30 days, also with a longer token lifetime', () => {
    const session = UserSession.open({
      userId: randomUserId(),
      generation: 0,
      at: OPENED_AT,
      lifetimeMs: 60 * 24 * 60 * 60 * 1000
    });

    expect(session.expiresAt).toEqual(MAXIMUM);
  });

  it('gives each session its own id', () => {
    expect(openedAt(OPENED_AT).id).not.toBe(openedAt(OPENED_AT).id);
  });

  it('expires at its expiry and not before', () => {
    const session = openedAt(OPENED_AT);

    expect(session.isExpiredAt(new Date(FIRST_EXPIRY.getTime() - 1))).toBe(
      false
    );
    expect(session.isExpiredAt(FIRST_EXPIRY)).toBe(true);
  });

  it.each([
    ['open', UserSessionMother.create(), false],
    ['closed', UserSessionMother.closed(), true]
  ])(
    'is rebuilt equal from its primitives when it is %s',
    (_case, session, isClosed) => {
      const rebuilt = UserSession.fromPrimitives(session.toPrimitives());

      expect(rebuilt.toPrimitives()).toEqual(session.toPrimitives());
      expect(rebuilt.isClosed()).toBe(isClosed);
    }
  );

  describe('renewal', () => {
    it('gives one more token lifetime from now, in whole seconds', () => {
      expect(renew(FIRST_EXPIRY, new Date('2026-12-01T11:55:00.400Z'))).toEqual(
        new Date('2026-12-01T13:55:00.000Z')
      );
    });

    it('serves two tabs that renew in the same second', () => {
      const at = new Date('2026-12-01T11:55:00.100Z');
      const first = renew(FIRST_EXPIRY, at);

      expect(renew(first, new Date(at.getTime() + 500))).toEqual(first);
    });

    it('is cut at the 30 days of the session', () => {
      expect(
        renew(
          new Date('2026-12-31T09:30:00.000Z'),
          new Date('2026-12-31T09:20:00.000Z')
        )
      ).toEqual(MAXIMUM);
    });

    it('serves an older token of a session that already reached its maximum', () => {
      const session = UserSessionMother.create({
        openedAt: OPENED_AT,
        expiresAt: MAXIMUM
      });

      expect(
        session.renewedExpiry({
          tokenExpiresAt: new Date('2026-12-31T09:59:00.000Z'),
          at: new Date('2026-12-31T09:58:00.000Z'),
          lifetimeMs: SESSION_LIFETIME_MS
        })
      ).toEqual(MAXIMUM);
    });

    it('is refused to a token that already expires at the maximum', () => {
      expect(() =>
        renew(MAXIMUM, new Date('2026-12-31T09:58:00.000Z'))
      ).toThrow(InvalidSessionException);
    });
  });

  it.each<[string, Partial<Record<keyof UserSessionPrimitives, unknown>>]>([
    ['a generation that is not a number', { generation: 'one' }],
    ['a negative generation', { generation: -1 }],
    ['an expiry that is not a date', { expiresAt: 'tomorrow' }],
    ['an id that is not a UUID', { id: 'one' }]
  ])('refuses %s', (_case, stored) => {
    expect(() =>
      UserSession.fromPrimitives({
        ...UserSessionMother.create().toPrimitives(),
        ...(stored as Partial<UserSessionPrimitives>)
      })
    ).toThrow(InvalidArgumentException);
  });
});
