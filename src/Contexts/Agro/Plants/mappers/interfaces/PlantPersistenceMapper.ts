import type { Plant } from '../../domain/entities/Plant.js';
import type { MongoPlantDocument } from '../../infrastructure/persistence/types/MongoPlantDocument.js';

export interface PlantPersistenceMapper {
  fromMongoDocument(document: MongoPlantDocument): Plant;
  toMongoDocument(plant: Plant): MongoPlantDocument;
}
