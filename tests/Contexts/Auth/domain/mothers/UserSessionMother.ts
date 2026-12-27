import type { UserSessionPrimitives } from '../../../../../src/Contexts/Auth/domain/entities/types/UserSessionPrimitives.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import {
  MAXIMUM_SESSION_AGE_MS,
  UserSession
} from '../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import { random } from '../../../shared/fixtures/index.js';

export const SESSION_LIFETIME_MS = 2 * 60 * 60 * 1000;

const MINUTE_MS = 60 * 1000;

const inWholeSeconds = (instantMs: number): Date =>
  new Date(Math.floor(instantMs / 1000) * 1000);

export class UserSessionMother {
  /** Opened a minute before now, with a whole token lifetime ahead. */
  static create(overrides: Partial<UserSessionPrimitives> = {}): UserSession {
    const openedAt = overrides.openedAt ?? new Date(Date.now() - MINUTE_MS);

    return UserSession.fromPrimitives({
      id: random.uuid(),
      userId: random.uuid(),
      generation: 0,
      openedAt,
      expiresAt: inWholeSeconds(openedAt.getTime() + SESSION_LIFETIME_MS),
      ...overrides
    });
  }

  /** An open session of the account, opened with its current generation. */
  static of(
    user: User,
    overrides: Partial<UserSessionPrimitives> = {}
  ): UserSession {
    return UserSessionMother.create({
      userId: user.id,
      generation: user.sessionGeneration.number,
      ...overrides
    });
  }

  static closed(overrides: Partial<UserSessionPrimitives> = {}): UserSession {
    return UserSessionMother.create({ closedAt: new Date(), ...overrides });
  }

  static expired(overrides: Partial<UserSessionPrimitives> = {}): UserSession {
    return UserSessionMother.create({
      openedAt: new Date(Date.now() - 2 * SESSION_LIFETIME_MS),
      ...overrides
    });
  }

  /** The last instant that a session opened at `openedAt` can reach. */
  static maximumOf(openedAt: Date): Date {
    return inWholeSeconds(openedAt.getTime() + MAXIMUM_SESSION_AGE_MS);
  }
}
