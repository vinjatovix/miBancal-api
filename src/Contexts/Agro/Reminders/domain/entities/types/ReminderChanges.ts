import type { CalendarDate } from '../../../../../../shared/domain/value-objects/CalendarDate.js';
import type { DismissalReason } from '../../value-objects/DismissalReason.js';
import type { ReminderNotes } from '../../value-objects/ReminderNotes.js';
import type { ReminderStatus } from './ReminderStatus.js';
import type { ReminderType } from './ReminderType.js';

export type ReminderChanges = {
  status?: ReminderStatus;
  dismissedReason?: DismissalReason | null;
  scheduledDate?: CalendarDate;
  type?: ReminderType;
  notes?: ReminderNotes | null;
};
