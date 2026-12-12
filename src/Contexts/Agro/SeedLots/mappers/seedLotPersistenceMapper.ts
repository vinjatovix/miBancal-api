import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { SeedLot } from '../domain/entities/SeedLot.js';
import type { MongoSeedLotDocument } from '../infrastructure/persistence/types/MongoSeedLotDocument.js';
import type { SeedLotPersistenceMapper } from './interfaces/SeedLotPersistenceMapper.js';

export const seedLotPersistenceMapper: SeedLotPersistenceMapper = {
  fromMongoDocument(document: MongoSeedLotDocument): SeedLot {
    const { _id, userId, plantId, ...fields } = document;

    return SeedLot.fromPrimitives({
      ...fields,
      id: fromMongoId(_id),
      userId: fromMongoId(userId),
      plantId: fromMongoId(plantId)
    });
  },

  toMongoDocument(seedLot: SeedLot): MongoSeedLotDocument {
    const { id, userId, plantId, ...fields } = seedLot.toPrimitives();

    return {
      _id: toMongoId(id),
      userId: toMongoId(userId),
      plantId: toMongoId(plantId),
      ...fields
    };
  }
};
