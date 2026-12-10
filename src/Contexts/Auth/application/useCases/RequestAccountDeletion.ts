import type { AppLogger } from '../../../shared/plugins/index.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';

export type RequestAccountDeletionRequest = {
  userId: string;
};

export type RequestAccountDeletionDependencies = {
  authRepository: AuthRepository;
  clock: () => Date;
  logger: AppLogger;
};

/**
 * Records that the owner wants the account erased. Every outcome is the same
 * to the caller: recorded now, already recorded, or no account left.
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
    const user = await this.authRepository.searchById(userId);
    if (user === null || user.isPendingDeletion()) return;

    const before = user.toPrimitives();
    user.requestDeletion(this.clock());
    const outcome = await this.authRepository.update(
      before,
      user.toPrimitives()
    );
    // `stale` means a concurrent request stored its time first.
    if (outcome !== 'written') return;

    this.logger.info(`Account <${userId}> asked to be deleted`);
  }
}
