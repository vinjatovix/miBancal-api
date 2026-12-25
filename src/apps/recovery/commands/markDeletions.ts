import type { MarkAccountsForDeletion } from '../../../Contexts/Auth/application/services/MarkAccountsForDeletion.js';
import {
  changeAccounts,
  type ChangeAccountsDependencies
} from './changeAccounts.js';

export type MarkDeletionsDependencies = ChangeAccountsDependencies & {
  markAccountsForDeletion: MarkAccountsForDeletion;
};

export const markDeletions = (
  dependencies: MarkDeletionsDependencies,
  userIds: readonly string[]
): Promise<number> =>
  changeAccounts(dependencies, dependencies.markAccountsForDeletion, {
    userIds,
    effect:
      'They cannot sign in from then on, and the application erases them for ever some hours later'
  });
