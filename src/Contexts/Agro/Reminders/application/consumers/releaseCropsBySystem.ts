import {
  DomainConcurrentModificationException,
  DomainStaleVersionException
} from '../../../../shared/domain/errors/index.js';
import type { WriteOutcome } from '../../../../shared/domain/repositories/WriteOutcome.js';
import type {
  CropReleaseCode,
  Reminder
} from '../../domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

export type CropReleaseCounts = {
  dismissed: number;
  shrunk: number;
};

// A stale version means another removal changed the set after this one read
// it: the event must be retried against the new set, never dropped.
const writeRetryable = async (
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

export const releaseCropsBySystem = async (
  reminders: Reminder[],
  cropIds: readonly string[],
  code: CropReleaseCode,
  at: Date,
  repository: ReminderRepository
): Promise<CropReleaseCounts> => {
  const counts: CropReleaseCounts = { dismissed: 0, shrunk: 0 };

  for (const reminder of reminders) {
    const before = reminder.toPrimitives();
    const outcome = reminder.releaseCrops(cropIds, code, at);
    if (outcome === 'untouched') continue;

    const after = reminder.toPrimitives();
    const written = await writeRetryable(repository, before, after); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    reminder.syncVersion(written);
    counts[outcome] += 1;
  }

  return counts;
};
