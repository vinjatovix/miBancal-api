import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import {
  type AccountChange,
  type AccountChanger,
  changeAccounts,
  countAccounts
} from './changeAccounts.js';

export type CancelAccountPasswordsDependencies = {
  authRepository: AuthRepository;
  clock: () => Date;
};

/** Cancels the old passwords that a restored database brought back. */
export class CancelAccountPasswords implements AccountChanger {
  private readonly authRepository: AuthRepository;
  private readonly clock: () => Date;

  constructor({ authRepository, clock }: CancelAccountPasswordsDependencies) {
    this.authRepository = authRepository;
    this.clock = clock;
  }

  countFound(userIds: readonly string[]): Promise<number> {
    return countAccounts(this.authRepository, userIds);
  }

  execute(userIds: readonly string[]): Promise<AccountChange[]> {
    return changeAccounts(this.authRepository, userIds, (user) =>
      user.cancelPassword(this.clock())
    );
  }
}
