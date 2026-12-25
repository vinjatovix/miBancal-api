import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import type { User } from '../../domain/entities/User.js';
import type { UserSession } from '../../domain/entities/UserSession.js';
import { InvalidSessionException } from '../../domain/errors/index.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import type { UserSessionRepository } from '../../domain/repositories/interfaces/UserSessionRepository.js';
import { createUserSessionId } from '../../domain/UserSessionId.js';
import type { CurrentSession } from '../interfaces/index.js';
import type { SessionTokenSigner } from '../services/SessionTokenSigner.js';

export type RefreshTokenRequest = CurrentSession & {
  /** Expiry of the token presented, which can be older than the session. */
  tokenExpiresAt: Date;
};

export type RefreshTokenDependencies = {
  authRepository: AuthRepository;
  userSessionRepository: UserSessionRepository;
  sessionTokenSigner: SessionTokenSigner;
  sessionClock: () => Date;
  sessionLifetimeMs: number;
};

const canRenew = (user: User, session: UserSession, at: Date): boolean =>
  user.canStartSession() &&
  user.admitsSession(session) &&
  !session.isClosed() &&
  !session.isExpiredAt(at);

export class RefreshToken {
  private readonly authRepository: AuthRepository;
  private readonly userSessionRepository: UserSessionRepository;
  private readonly sessionTokenSigner: SessionTokenSigner;
  private readonly sessionClock: () => Date;
  private readonly sessionLifetimeMs: number;

  constructor({
    authRepository,
    userSessionRepository,
    sessionTokenSigner,
    sessionClock,
    sessionLifetimeMs
  }: RefreshTokenDependencies) {
    this.authRepository = authRepository;
    this.userSessionRepository = userSessionRepository;
    this.sessionTokenSigner = sessionTokenSigner;
    this.sessionClock = sessionClock;
    this.sessionLifetimeMs = sessionLifetimeMs;
  }

  async run({
    userId,
    sessionId,
    tokenExpiresAt
  }: RefreshTokenRequest): Promise<string> {
    const at = this.sessionClock();
    const user = await this.authRepository.searchById(userId);
    const session = await this.searchSession(sessionId);
    if (!user || !session || !canRenew(user, session, at)) {
      throw new InvalidSessionException();
    }

    const expiresAt = session.renewedExpiry({
      tokenExpiresAt,
      at,
      lifetimeMs: this.sessionLifetimeMs
    });
    const token = await this.sessionTokenSigner.sign(user, {
      id: session.id,
      expiresAt
    });

    // A sign-out stored since the read wins, and its token is discarded.
    const isExtended = await this.userSessionRepository.extend(
      session.id,
      expiresAt,
      at
    );
    if (!isExtended) throw new InvalidSessionException();

    return token;
  }

  private searchSession(sessionId: string): Promise<Nullable<UserSession>> {
    return this.userSessionRepository.searchById(
      createUserSessionId(sessionId)
    );
  }
}
