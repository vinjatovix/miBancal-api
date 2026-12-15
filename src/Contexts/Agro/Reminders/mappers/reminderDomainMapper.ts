import { Reminder } from '../domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../domain/entities/types/ReminderPrimitives.js';
import type { ReminderDomainMapper } from './interfaces/ReminderDomainMapper.js';

export const reminderDomainMapper: ReminderDomainMapper = {
  toPrimitives(reminder: Reminder): ReminderPrimitives {
    return reminder.toPrimitives();
  },

  fromPrimitives(primitives: ReminderPrimitives): Reminder {
    return Reminder.fromPrimitives(primitives);
  }
};
