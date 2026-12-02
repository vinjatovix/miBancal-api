import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { Reminder } from '../domain/entities/Reminder.js';
import type { MongoReminderDocument } from '../infrastructure/persistence/types/MongoReminderDocument.js';
import type { ReminderPersistenceMapper } from './interfaces/ReminderPersistenceMapper.js';

export const reminderPersistenceMapper: ReminderPersistenceMapper = {
  fromMongoDocument(document: MongoReminderDocument): Reminder {
    const { _id, userId, bedId, plantInstanceId, ...fields } = document;

    return Reminder.fromPrimitives({
      ...fields,
      id: fromMongoId(_id),
      userId: fromMongoId(userId),
      bedId: fromMongoId(bedId),
      ...(plantInstanceId !== undefined && {
        plantInstanceId: fromMongoId(plantInstanceId)
      })
    });
  },

  toMongoDocument(reminder: Reminder): MongoReminderDocument {
    const { id, userId, bedId, plantInstanceId, ...fields } =
      reminder.toPrimitives();

    return {
      _id: toMongoId(id),
      userId: toMongoId(userId),
      bedId: toMongoId(bedId),
      ...(plantInstanceId !== undefined && {
        plantInstanceId: toMongoId(plantInstanceId)
      }),
      ...fields
    };
  }
};
