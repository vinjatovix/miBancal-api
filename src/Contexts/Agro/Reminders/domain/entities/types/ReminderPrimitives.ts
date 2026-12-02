import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type { ReminderScope } from './ReminderScope.js';
import type { ReminderStatus } from './ReminderStatus.js';
import type { ReminderType } from './ReminderType.js';

export type ReminderPrimitives = {
  id: string;
  userId: string;
  scope: ReminderScope;
  bedId: string;
  plantInstanceId?: string;
  type: ReminderType;
  scheduledDate: string;
  status: ReminderStatus;
  resolvedAt?: Date;
  dismissedReason?: string;
  notes?: string;
  metadata: MetadataPrimitives;
  version: number;
};
