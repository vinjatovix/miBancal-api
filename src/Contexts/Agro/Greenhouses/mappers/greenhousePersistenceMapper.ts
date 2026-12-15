import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { Greenhouse } from '../domain/entities/Greenhouse.js';
import type { MongoGreenhouseDocument } from '../infrastructure/persistence/types/MongoGreenhouseDocument.js';
import type { GreenhousePersistenceMapper } from './interfaces/GreenhousePersistenceMapper.js';

export const greenhousePersistenceMapper: GreenhousePersistenceMapper = {
  fromMongoDocument(document: MongoGreenhouseDocument): Greenhouse {
    const { _id, userId, locationId, ...fields } = document;

    return Greenhouse.fromPrimitives({
      ...fields,
      id: fromMongoId(_id),
      userId: fromMongoId(userId),
      locationId: fromMongoId(locationId)
    });
  },

  toMongoDocument(greenhouse: Greenhouse): MongoGreenhouseDocument {
    const { id, userId, locationId, ...fields } = greenhouse.toPrimitives();

    return {
      _id: toMongoId(id),
      userId: toMongoId(userId),
      locationId: toMongoId(locationId),
      ...fields
    };
  }
};
