import type { CollationOptions, Db } from 'mongodb';
import type { UnknownRecord } from '../../../../../../shared/domain/types/UnknownRecord.js';
import { MongoCrudRepository } from '../../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import { toMongoId } from '../../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { Plant } from '../../../domain/entities/Plant.js';
import type { PlantFilter } from '../../../domain/entities/types/PlantFilter.js';
import type { PlantPrimitives } from '../../../domain/entities/types/PlantPrimitives.js';
import { PlantStatus } from '../../../domain/entities/types/PlantStatus.js';
import type { PlantRepository } from '../../../domain/repositories/interfaces/PlantRepository.js';
import type { PlantPersistenceMapper } from '../../../mappers/interfaces/PlantPersistenceMapper.js';
import type { MongoPlantDocument } from '../types/MongoPlantDocument.js';
import { PlantQueryMapper } from './mappers/PlantQueryMapper.js';
import { toPlantSortField } from './plantSortFields.js';

export type MongoPlantRepositoryDependencies = {
  db: Db;
  plantPersistenceMapper: PlantPersistenceMapper;
  plantQueryMapper: PlantQueryMapper;
};

export class MongoPlantRepository
  extends MongoCrudRepository<
    Plant,
    PlantPrimitives,
    MongoPlantDocument,
    PlantFilter
  >
  implements PlantRepository
{
  private readonly plantPersistenceMapper: PlantPersistenceMapper;
  private readonly plantQueryMapper: PlantQueryMapper;

  constructor({
    db,
    plantPersistenceMapper,
    plantQueryMapper
  }: MongoPlantRepositoryDependencies) {
    super(db);
    this.plantPersistenceMapper = plantPersistenceMapper;
    this.plantQueryMapper = plantQueryMapper;
  }
  protected entityName(): string {
    return 'Plant';
  }
  protected collectionName(): string {
    return `${this.entityName().toLowerCase()}s`;
  }
  protected getCollation(): CollationOptions {
    return {
      locale: 'es',
      strength: 2
    };
  }

  protected toMongoSortField(key: string): string {
    return toPlantSortField(key);
  }

  protected toDomain(document: MongoPlantDocument): Plant {
    return this.plantPersistenceMapper.fromMongoDocument(document);
  }

  protected toMongoDocument(plant: Plant): MongoPlantDocument {
    return this.plantPersistenceMapper.toMongoDocument(plant);
  }

  protected toMongoFilter(filter: PlantFilter): UnknownRecord {
    return this.plantQueryMapper.toMongo(filter);
  }

  protected activeFilter(): UnknownRecord {
    return { status: { $ne: PlantStatus.DELETED } };
  }

  async findByIds(ids: string[]): Promise<Plant[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<MongoPlantDocument>(
        { _id: { $in: ids.map((id) => toMongoId(id)) } },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((doc) => this.toDomain(doc));
  }
}
