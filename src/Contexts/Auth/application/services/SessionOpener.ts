import type { User } from '../../domain/entities/User.js';
import { UserSession } from '../../domain/entities/UserSession.js';
import type { UserSessionRepository } from '../../domain/repositories/interfaces/UserSessionRepository.js';
import type { SessionTokenSigner } from './SessionTokenSigner.js';

export type SessionOpenerDependencies = {
  userSessionRepository: UserSessionRepository;
  sessionTokenSigner: SessionTokenSigner;
  sessionClock: () => Date;
  sessionLifetimeMs: number;
};

export class SessionOpener {
  private readonly userSessionRepository: UserSessionRepository;
  private readonly sessionTokenSigner: SessionTokenSigner;
  private readonly sessionClock: () => Date;
  private readonly sessionLifetimeMs: number;

  constructor({
    userSessionRepository,
    sessionTokenSigner,
    sessionClock,
    sessionLifetimeMs
  }: SessionOpenerDependencies) {
    this.userSessionRepository = userSessionRepository;
    this.sessionTokenSigner = sessionTokenSigner;
    this.sessionClock = sessionClock;
    this.sessionLifetimeMs = sessionLifetimeMs;
  }

  /**
   * `user` must be the account as it was read with the credentials: if it
   * closed its sessions since then, the generation of this one is already old
   * and it never opens.
   */
  async open(user: User): Promise<string> {
    const session = UserSession.open({
      userId: user.id,
      generation: user.sessionGeneration.number,
      at: this.sessionClock(),
      lifetimeMs: this.sessionLifetimeMs
    });
    const token = await this.sessionTokenSigner.sign(user, session);
    await this.userSessionRepository.create(session);

    return token;
  }
}
