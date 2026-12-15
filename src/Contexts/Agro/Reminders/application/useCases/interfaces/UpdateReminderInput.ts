import type { ReminderStatus } from '../../../domain/entities/types/ReminderStatus.js';
import type { ReminderType } from '../../../domain/entities/types/ReminderType.js';

export type UpdateReminderInput = {
  id: string;
  userId: string;
  status?: ReminderStatus;
  dismissedReason?: string | null;
  scheduledDate?: string;
  type?: ReminderType;
  notes?: string | null;
};
