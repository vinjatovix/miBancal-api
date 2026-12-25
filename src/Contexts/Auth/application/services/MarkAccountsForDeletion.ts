import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import {
  type AccountChange,
  type AccountChanger,
  changeAccounts,
  countAccounts
} from './changeAccounts.js';

export type MarkAccountsForDeletionDependencies = {
  authRepository: AuthRepository;
  clock: () => Date;
};

/** Records again the deletion requests that a restored database lost. */
export class MarkAccountsForDeletion implements AccountChanger {
  private readonly authRepository: AuthRepository;
  private readonly clock: () => Date;

  constructor({ authRepository, clock }: MarkAccountsForDeletionDependencies) {
    this.authRepository = authRepository;
    this.clock = clock;
  }

  countFound(userIds: readonly string[]): Promise<number> {
    return countAccounts(this.authRepository, userIds);
  }

  execute(userIds: readonly string[]): Promise<AccountChange[]> {
    return changeAccounts(this.authRepository, userIds, (user) =>
      user.requestDeletion(this.clock())
    );
  }
}
