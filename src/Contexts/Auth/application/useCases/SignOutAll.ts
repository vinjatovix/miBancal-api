import type { AppLogger } from '../../../shared/plugins/index.js';
import { InvalidSessionException } from '../../domain/errors/index.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import type { CurrentSession } from '../interfaces/index.js';
import { changeAccountWithRetry } from '../services/changeAccountWithRetry.js';
import { logSessionsClosed } from '../services/logSessionsClosed.js';

export type SignOutAllDependencies = {
  authRepository: AuthRepository;
  sessionClock: () => Date;
  logger: AppLogger;
};

export class SignOutAll {
  private readonly authRepository: AuthRepository;
  private readonly sessionClock: () => Date;
  private readonly logger: AppLogger;

  constructor({
    authRepository,
    sessionClock,
    logger
  }: SignOutAllDependencies) {
    this.authRepository = authRepository;
    this.sessionClock = sessionClock;
    this.logger = logger;
  }

  async execute({ userId }: Pick<CurrentSession, 'userId'>): Promise<void> {
    const user = await changeAccountWithRetry({
      authRepository: this.authRepository,
      find: () => this.authRepository.searchById(userId),
      change: (found) => found.closeSessions(this.sessionClock())
    });
    if (user === null) throw new InvalidSessionException();

    logSessionsClosed(this.logger, userId, 'signOutAll');
  }
}
