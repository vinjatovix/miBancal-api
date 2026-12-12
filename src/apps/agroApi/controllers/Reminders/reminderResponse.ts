import type { Reminder } from '../../../../Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { reminderDomainMapper } from '../../../../Contexts/Agro/Reminders/mappers/reminderDomainMapper.js';
import type { ReminderResponse } from './responseSchemas.js';

export const toReminderResponse = (reminder: Reminder): ReminderResponse =>
  reminderDomainMapper.toPrimitives(reminder);
