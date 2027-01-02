import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { Reminder } from '../domain/entities/Reminder.js';
import type { ReminderCausePrimitives } from '../domain/value-objects/ReminderCause.js';
import type {
  MongoReminderCause,
  MongoReminderDocument
} from '../infrastructure/persistence/types/MongoReminderDocument.js';
import type { ReminderPersistenceMapper } from './interfaces/ReminderPersistenceMapper.js';

const causeFromMongo = (cause: MongoReminderCause): ReminderCausePrimitives =>
  cause.kind === 'followUp'
    ? {
        kind: 'followUp',
        previousReminderId: fromMongoId(cause.previousReminderId)
      }
    : cause;

const causeToMongo = (cause: ReminderCausePrimitives): MongoReminderCause =>
  cause.kind === 'followUp'
    ? {
        kind: 'followUp',
        previousReminderId: toMongoId(cause.previousReminderId)
      }
    : cause;

export const reminderPersistenceMapper: ReminderPersistenceMapper = {
  fromMongoDocument(document: MongoReminderDocument): Reminder {
    const {
      _id,
      userId,
      bedId,
      plantInstanceIds,
      cause,
      recordedEntryIds,
      resolvedByEntry,
      ...fields
    } = document;

    return Reminder.fromPrimitives({
      ...fields,
      id: fromMongoId(_id),
      userId: fromMongoId(userId),
      bedId: fromMongoId(bedId),
      ...(plantInstanceIds !== undefined && {
        plantInstanceIds: plantInstanceIds.map((id) => fromMongoId(id))
      }),
      ...(cause !== undefined && { cause: causeFromMongo(cause) }),
      ...(recordedEntryIds !== undefined && {
        recordedEntryIds: recordedEntryIds.map((id) => fromMongoId(id))
      }),
      ...(resolvedByEntry !== undefined && {
        resolvedByEntry: {
          id: fromMongoId(resolvedByEntry.id),
          recordedAt: resolvedByEntry.recordedAt
        }
      })
    });
  },

  toMongoDocument(reminder: Reminder): MongoReminderDocument {
    const {
      id,
      userId,
      bedId,
      plantInstanceIds,
      cause,
      recordedEntryIds,
      resolvedByEntry,
      ...fields
    } = reminder.toPrimitives();

    return {
      _id: toMongoId(id),
      userId: toMongoId(userId),
      bedId: toMongoId(bedId),
      ...(plantInstanceIds !== undefined && {
        plantInstanceIds: plantInstanceIds.map((id) => toMongoId(id))
      }),
      ...(cause !== undefined && { cause: causeToMongo(cause) }),
      ...(recordedEntryIds !== undefined && {
        recordedEntryIds: recordedEntryIds.map((id) => toMongoId(id))
      }),
      ...(resolvedByEntry !== undefined && {
        resolvedByEntry: {
          id: toMongoId(resolvedByEntry.id),
          recordedAt: resolvedByEntry.recordedAt
        }
      }),
      ...fields
    };
  }
};
