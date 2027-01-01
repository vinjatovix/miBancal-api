import type { Binary, UUID } from 'mongodb';

import type { ReminderPrimitives } from '../../../domain/entities/types/ReminderPrimitives.js';
import type { OutlookEntry } from '../../../domain/value-objects/ReminderCause.js';

type MongoUuid = string | Binary | UUID;

export type MongoReminderCause =
  | { kind: 'anomalyRisk'; outlookEntry: OutlookEntry }
  | { kind: 'followUp'; previousReminderId: MongoUuid };

export type MongoReminderDocument = {
  _id: MongoUuid;
  userId: MongoUuid;
  scope: ReminderPrimitives['scope'];
  bedId: MongoUuid;
  plantInstanceIds?: MongoUuid[];
  type: ReminderPrimitives['type'];
  scheduledDate: string;
  status: ReminderPrimitives['status'];
  resolvedAt?: Date;
  dismissedReason?: string;
  notes?: string;
  /** Someone other than the creator wrote the current notes. */
  notesByOther?: true;
  origin: ReminderPrimitives['origin'];
  anomalySlug?: string;
  cause?: MongoReminderCause;
  deferral?: NonNullable<ReminderPrimitives['deferral']>;
  resolutionCode?: NonNullable<ReminderPrimitives['resolutionCode']>;
  recordedEntryIds?: MongoUuid[];
  /** The log entry that made the system close it. */
  resolvedByEntry?: { id: MongoUuid; recordedAt: Date };
  /** A person changed a reminder made by the system, whoever changed it last. */
  changedByPerson?: true;
  metadata: ReminderPrimitives['metadata'];
  version: number;
};
