import type { AppLogger } from '../../../shared/plugins/index.js';
import { InvalidSessionException } from '../../domain/errors/index.js';
import type { UserSessionRepository } from '../../domain/repositories/interfaces/UserSessionRepository.js';
import { createUserSessionId } from '../../domain/UserSessionId.js';
import type { CurrentSession } from '../interfaces/index.js';

export type SignOutDependencies = {
  userSessionRepository: UserSessionRepository;
  sessionClock: () => Date;
  logger: AppLogger;
};

export class SignOut {
  private readonly userSessionRepository: UserSessionRepository;
  private readonly sessionClock: () => Date;
  private readonly logger: AppLogger;

  constructor({
    userSessionRepository,
    sessionClock,
    logger
  }: SignOutDependencies) {
    this.userSessionRepository = userSessionRepository;
    this.sessionClock = sessionClock;
    this.logger = logger;
  }

  async execute({ userId, sessionId }: CurrentSession): Promise<void> {
    const isClosed = await this.userSessionRepository.close(
      createUserSessionId(sessionId),
      this.sessionClock()
    );
    if (!isClosed) throw new InvalidSessionException();

    this.logger.info('Signed out', { userId });
  }
}
