import type {
  CropReleaseCode,
  Reminder
} from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { writeRetryable } from './writeRetryable.js';

export type CropReleaseCounts = {
  dismissed: number;
  shrunk: number;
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
