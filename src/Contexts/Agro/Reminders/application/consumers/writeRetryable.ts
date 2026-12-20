import {
  DomainConcurrentModificationException,
  DomainStaleVersionException
} from '../../../../shared/domain/errors/index.js';
import type { WriteOutcome } from '../../../../shared/domain/repositories/WriteOutcome.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

// A stale version means another change reached the reminder after it was read:
// the event must be retried against the new state, never dropped.
export const writeRetryable = async (
  repository: ReminderRepository,
  before: ReminderPrimitives,
  after: ReminderPrimitives
): Promise<WriteOutcome> => {
  try {
    return await repository.updateWithDiff(before, after);
  } catch (error) {
    if (error instanceof DomainStaleVersionException) {
      throw new DomainConcurrentModificationException();
    }
    throw error;
  }
};
