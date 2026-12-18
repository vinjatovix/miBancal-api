import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { MongoGreenhouseDocument } from '../../infrastructure/persistence/types/MongoGreenhouseDocument.js';

export interface GreenhousePersistenceMapper {
  fromMongoDocument(document: MongoGreenhouseDocument): Greenhouse;
  toMongoDocument(greenhouse: Greenhouse): MongoGreenhouseDocument;
}
