import type { Reminder } from '../../domain/entities/Reminder.js';
import type { LoggedEntryKey } from '../../domain/LoggedAction.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { writeRetryable } from './writeRetryable.js';

export const completeAllBySystem = async (
  reminders: readonly Reminder[],
  at: Date,
  repository: ReminderRepository,
  entry?: LoggedEntryKey
): Promise<number> => {
  for (const reminder of reminders) {
    const current = reminder.toPrimitives();
    reminder.completeBySystem(at, entry);
    await writeRetryable(repository, current, reminder.toPrimitives()); // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
  }

  return reminders.length;
};
