import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { MongoSeedLotDocument } from '../../infrastructure/persistence/types/MongoSeedLotDocument.js';

export interface SeedLotPersistenceMapper {
  fromMongoDocument(document: MongoSeedLotDocument): SeedLot;
  toMongoDocument(seedLot: SeedLot): MongoSeedLotDocument;
}
