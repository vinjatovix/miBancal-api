import type { Reminder } from '../../domain/entities/Reminder.js';
import type { DismissalCode } from '../../domain/entities/types/ResolutionCode.js';
import type { LoggedEntryKey } from '../../domain/LoggedAction.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { writeRetryable } from './writeRetryable.js';

export const dismissAllBySystem = async (
  reminders: readonly Reminder[],
  code: DismissalCode,
  at: Date,
  repository: ReminderRepository,
  entry?: LoggedEntryKey
): Promise<number> => {
  for (const reminder of reminders) {
    const current = reminder.toPrimitives();
    reminder.dismissBySystem(code, at, entry);
    await writeRetryable(repository, current, reminder.toPrimitives()); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
  }

  return reminders.length;
};
