import type { Binary, UUID } from 'mongodb';

import type { ReminderPrimitives } from '../../../domain/entities/types/ReminderPrimitives.js';

type MongoUuid = string | Binary | UUID;

export type MongoReminderDocument = {
  _id: MongoUuid;
  userId: MongoUuid;
  scope: ReminderPrimitives['scope'];
  bedId: MongoUuid;
  plantInstanceId?: MongoUuid;
  type: ReminderPrimitives['type'];
  scheduledDate: string;
  status: ReminderPrimitives['status'];
  resolvedAt?: Date;
  dismissedReason?: string;
  notes?: string;
  metadata: ReminderPrimitives['metadata'];
  version: number;
};
