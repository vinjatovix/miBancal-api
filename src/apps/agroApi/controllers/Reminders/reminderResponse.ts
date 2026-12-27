import type { ListedReminder } from '../../../../Contexts/Agro/Reminders/application/useCases/ListUserReminders.js';
import type { Reminder } from '../../../../Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { reminderDomainMapper } from '../../../../Contexts/Agro/Reminders/mappers/reminderDomainMapper.js';
import type {
  ListedReminderResponse,
  ReminderResponse
} from './responseSchemas.js';

export const toReminderResponse = (reminder: Reminder): ReminderResponse => {
  const { notesByOther: _notesByOther, ...fields } =
    reminderDomainMapper.toPrimitives(reminder);

  return fields;
};

export const toListedReminderResponse = ({
  reminder,
  ...marks
}: ListedReminder): ListedReminderResponse => ({
  ...toReminderResponse(reminder),
  ...marks
});
