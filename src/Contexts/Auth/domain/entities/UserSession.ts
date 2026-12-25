import { AggregateRoot } from '../../../shared/domain/entities/AggregateRoot.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { Serializable } from '../../../shared/domain/interfaces/Serializable.js';
import { InvalidSessionException } from '../errors/index.js';
import { createUserId, type UserId } from '../UserId.js';
import {
  createUserSessionId,
  randomUserSessionId,
  type UserSessionId
} from '../UserSessionId.js';
import type { UserSessionPrimitives } from './types/UserSessionPrimitives.js';

export const MAXIMUM_SESSION_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const SECOND_MS = 1000;

// A token holds whole seconds: an instant with milliseconds would never equal
// the expiry that the token carries.
const inWholeSeconds = (instantMs: number): number =>
  Math.floor(instantMs / SECOND_MS) * SECOND_MS;

export type UserSessionOpening = {
  userId: UserId;
  generation: number;
  at: Date;
  lifetimeMs: number;
};

export type UserSessionRenewal = {
  tokenExpiresAt: Date;
  at: Date;
  lifetimeMs: number;
};

type UserSessionState = {
  id: UserSessionId;
  userId: UserId;
  generation: number;
  openedAt: Date;
  expiresAt: Date;
  closedAt?: Date;
};

export class UserSession
  extends AggregateRoot<UserSessionId>
  implements Serializable<UserSessionPrimitives>
{
  readonly userId: UserId;
  readonly generation: number;
  readonly openedAt: Date;
  readonly expiresAt: Date;
  readonly closedAt?: Date;

  private constructor(state: UserSessionState) {
    super(state.id);
    UserSession.ensureGeneration(state.generation);
    this.userId = state.userId;
    this.generation = state.generation;
    this.openedAt = UserSession.ensureDate('openedAt', state.openedAt);
    this.expiresAt = UserSession.ensureDate('expiresAt', state.expiresAt);
    if (state.closedAt !== undefined) {
      this.closedAt = UserSession.ensureDate('closedAt', state.closedAt);
    }
  }

  static open({
    userId,
    generation,
    at,
    lifetimeMs
  }: UserSessionOpening): UserSession {
    return new UserSession({
      id: randomUserSessionId(),
      userId,
      generation,
      openedAt: at,
      expiresAt: UserSession.expiryWithinMaximum(at, at, lifetimeMs)
    });
  }

  static fromPrimitives({
    id,
    userId,
    ...state
  }: UserSessionPrimitives): UserSession {
    return new UserSession({
      ...state,
      id: createUserSessionId(id),
      userId: createUserId(userId)
    });
  }

  /**
   * Compares the token presented and not the session: another tab can still
   * hold an older token of a session that already reached its maximum.
   */
  renewedExpiry({ tokenExpiresAt, at, lifetimeMs }: UserSessionRenewal): Date {
    if (tokenExpiresAt.getTime() >= UserSession.maximumOf(this.openedAt)) {
      throw new InvalidSessionException();
    }

    return UserSession.expiryWithinMaximum(this.openedAt, at, lifetimeMs);
  }

  isExpiredAt(at: Date): boolean {
    return this.expiresAt.getTime() <= at.getTime();
  }

  isClosed(): boolean {
    return this.closedAt !== undefined;
  }

  toPrimitives(): UserSessionPrimitives {
    return {
      id: this.id,
      userId: this.userId,
      generation: this.generation,
      openedAt: this.openedAt,
      expiresAt: this.expiresAt,
      ...(this.closedAt !== undefined && { closedAt: this.closedAt })
    };
  }

  private static maximumOf(openedAt: Date): number {
    return inWholeSeconds(openedAt.getTime() + MAXIMUM_SESSION_AGE_MS);
  }

  private static expiryWithinMaximum(
    openedAt: Date,
    at: Date,
    lifetimeMs: number
  ): Date {
    return new Date(
      Math.min(
        inWholeSeconds(at.getTime() + lifetimeMs),
        UserSession.maximumOf(openedAt)
      )
    );
  }

  private static ensureGeneration(generation: unknown): void {
    if (!Number.isSafeInteger(generation) || Number(generation) < 0) {
      throw new InvalidArgumentException(
        '<UserSession> generation must be a non-negative integer'
      );
    }
  }

  private static ensureDate(field: string, value: unknown): Date {
    if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
      throw new InvalidArgumentException(
        `<UserSession> ${field} must be a valid date`
      );
    }

    return new Date(value);
  }
}
