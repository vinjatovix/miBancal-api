import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import { DomainConflictException } from '../../../shared/domain/errors/index.js';
import type { User } from '../../domain/entities/User.js';
import type { AuthRepository } from '../../domain/repositories/interfaces/AuthRepository.js';
import { CONCURRENT_CHANGE_MESSAGE } from '../messages.js';

const MAX_ATTEMPTS = 3;

export type RetriedAccountChange = {
  authRepository: AuthRepository;
  /** Runs again before each attempt, so the change sees what won the race. */
  find: () => Promise<Nullable<User>>;
  change: (user: User) => void | Promise<void>;
};

export const changeAccountWithRetry = async ({
  authRepository,
  find,
  change
}: RetriedAccountChange): Promise<Nullable<User>> => {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const user = await find();
    if (user === null) return null;

    const before = user.toPrimitives();
    await change(user);
    const outcome = await authRepository.update(before, user.toPrimitives());

    if (outcome !== 'stale') return user;
  }

  throw new DomainConflictException(CONCURRENT_CHANGE_MESSAGE);
};
