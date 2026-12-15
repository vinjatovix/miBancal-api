import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';

export interface ReminderDomainMapper {
  toPrimitives(reminder: Reminder): ReminderPrimitives;
  fromPrimitives(primitives: ReminderPrimitives): Reminder;
}
