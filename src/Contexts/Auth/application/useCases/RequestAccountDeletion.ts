import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import type { AppLogger } from '../../../shared/plugins/index.js';
import type { User } from '../../domain/entities/User.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import { changeAccountWithRetry } from '../services/changeAccountWithRetry.js';
import { logSessionsClosed } from '../services/logSessionsClosed.js';

export type RequestAccountDeletionRequest = {
  userId: string;
};

export type RequestAccountDeletionDependencies = {
  authRepository: AuthRepository;
  clock: () => Date;
  logger: AppLogger;
};

/**
 * Records that the owner wants the account erased and closes its sessions. The
 * caller learns nothing more when it was already recorded or no account is left.
 */
export class RequestAccountDeletion {
  private readonly authRepository: AuthRepository;
  private readonly clock: () => Date;
  private readonly logger: AppLogger;

  constructor({
    authRepository,
    clock,
    logger
  }: RequestAccountDeletionDependencies) {
    this.authRepository = authRepository;
    this.clock = clock;
    this.logger = logger;
  }

  async execute({ userId }: RequestAccountDeletionRequest): Promise<void> {
    const user = await changeAccountWithRetry({
      authRepository: this.authRepository,
      find: () => this.searchNotWaiting(userId),
      change: (found) => found.requestDeletion(this.clock())
    });
    if (user === null) return;

    this.logger.info('Account deletion requested', { userId });
    logSessionsClosed(this.logger, userId, 'deletionRequest');
  }

  private async searchNotWaiting(userId: string): Promise<Nullable<User>> {
    const user = await this.authRepository.searchById(userId);

    return user?.isPendingDeletion() ? null : user;
  }
}
