import type { ReminderScope } from '../../../domain/entities/types/ReminderScope.js';
import type { ReminderType } from '../../../domain/entities/types/ReminderType.js';

export type CreateReminderInput = {
  id: string;
  userId: string;
  scope: ReminderScope;
  bedId: string;
  plantInstanceIds?: string[];
  type: ReminderType;
  scheduledDate: string;
  notes?: string;
  anomalySlug?: string;
};
