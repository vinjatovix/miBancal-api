import type { Reminder } from '../../domain/entities/Reminder.js';
import type { MongoReminderDocument } from '../../infrastructure/persistence/types/MongoReminderDocument.js';

export interface ReminderPersistenceMapper {
  fromMongoDocument(document: MongoReminderDocument): Reminder;
  toMongoDocument(reminder: Reminder): MongoReminderDocument;
}
