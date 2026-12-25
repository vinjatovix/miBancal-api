import { isDeepStrictEqual } from 'node:util';

import type { User } from '../../domain/entities/User.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';

/** `conflict`: another change was stored at the same time, so run it again. */
export type AccountChangeResult =
  'changed' | 'unchanged' | 'notFound' | 'conflict';

export type AccountChange = {
  userId: string;
  result: AccountChangeResult;
};

export type AccountChanger = {
  countFound(userIds: readonly string[]): Promise<number>;
  execute(userIds: readonly string[]): Promise<AccountChange[]>;
};

const changeAccount = async (
  authRepository: AuthRepository,
  userId: string,
  change: (user: User) => void
): Promise<AccountChangeResult> => {
  const user = await authRepository.searchById(userId);
  if (user === null) return 'notFound';

  const before = user.toPrimitives();
  change(user);
  const after = user.toPrimitives();
  if (isDeepStrictEqual(before, after)) return 'unchanged';

  const outcome = await authRepository.update(before, after);
  if (outcome === 'stale') return 'conflict';

  return outcome === 'written' ? 'changed' : 'unchanged';
};

/** One account that cannot be changed does not stop the others. */
export const changeAccounts = async (
  authRepository: AuthRepository,
  userIds: readonly string[],
  change: (user: User) => void
): Promise<AccountChange[]> => {
  const changes: AccountChange[] = [];
  for (const userId of userIds) {
    const result = await changeAccount(authRepository, userId, change);
    changes.push({ userId, result });
  }

  return changes;
};

export const countAccounts = async (
  authRepository: AuthRepository,
  userIds: readonly string[]
): Promise<number> => {
  let found = 0;
  for (const userId of userIds) {
    if ((await authRepository.searchById(userId)) !== null) found += 1;
  }

  return found;
};
