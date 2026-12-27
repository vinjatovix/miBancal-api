import type { CancelAccountPasswords } from '../../../Contexts/Auth/application/services/CancelAccountPasswords.js';
import {
  changeAccounts,
  type ChangeAccountsDependencies
} from './changeAccounts.js';

export type CancelPasswordsDependencies = ChangeAccountsDependencies & {
  cancelAccountPasswords: CancelAccountPasswords;
};

export const cancelPasswords = (
  dependencies: CancelPasswordsDependencies,
  userIds: readonly string[]
): Promise<number> =>
  changeAccounts(dependencies, dependencies.cancelAccountPasswords, {
    userIds,
    effect:
      'They lose their password and every open session, and each grower sets a new one by email. Other ways to sign in stay'
  });
