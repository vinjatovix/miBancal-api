import type { Db } from 'mongodb';

import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { SortOptions } from '../../../../../shared/domain/query/interfaces/SortOptions.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type {
  LiveSeedLot,
  SeedLotLookup
} from '../../../PlantInstances/application/queries/index.js';
import { createPlantId } from '../../../Plants/domain/PlantId.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotFilter } from '../../domain/entities/types/SeedLotFilter.js';
import type { SeedLotPrimitives } from '../../domain/entities/types/SeedLotPrimitives.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';
import { createSeedLotId, type SeedLotId } from '../../domain/SeedLotId.js';
import type { SeedLotPersistenceMapper } from '../../mappers/interfaces/SeedLotPersistenceMapper.js';
import type { MongoSeedLotDocument } from './types/MongoSeedLotDocument.js';

export type MongoSeedLotRepositoryDependencies = {
  db: Db;
  seedLotPersistenceMapper: SeedLotPersistenceMapper;
};

type LotPlantDocument = Pick<MongoSeedLotDocument, '_id' | 'plantId'>;

// Lots created at the same instant keep a stable order across pages: `_id`
// breaks ties in the direction of the creation sort, as the indexes store it.
const withCreationOrder = (sort: SortOptions | undefined): SortOptions => {
  const direction = sort?.createdAt ?? 'desc';

  return { createdAt: direction, _id: direction };
};

export class MongoSeedLotRepository
  extends MongoCrudRepository<
    SeedLot,
    SeedLotPrimitives,
    MongoSeedLotDocument,
    SeedLotFilter
  >
  implements SeedLotRepository, SeedLotLookup
{
  private readonly seedLotPersistenceMapper: SeedLotPersistenceMapper;

  constructor({
    db,
    seedLotPersistenceMapper
  }: MongoSeedLotRepositoryDependencies) {
    super(db);
    this.seedLotPersistenceMapper = seedLotPersistenceMapper;
  }

  protected entityName(): string {
    return 'SeedLot';
  }

  protected collectionName(): string {
    return 'seed_lots';
  }

  protected toDomain(document: MongoSeedLotDocument): SeedLot {
    return this.seedLotPersistenceMapper.fromMongoDocument(document);
  }

  protected toMongoDocument(entity: SeedLot): MongoSeedLotDocument {
    return this.seedLotPersistenceMapper.toMongoDocument(entity);
  }

  protected activeFilter(): UnknownRecord {
    return { status: 'active' };
  }

  protected toMongoSortField(key: string): string {
    return key === 'createdAt' ? 'metadata.createdAt' : key;
  }

  // Soft delete is never client-settable: every listing filter is merged with
  // the active scope here, as the use case merges the owner scope.
  protected toMongoFilter(filter?: SeedLotFilter): Record<string, unknown> {
    return { ...super.toMongoFilter(filter), ...this.activeFilter() };
  }

  async create(seedLot: SeedLot): Promise<void> {
    const document = this.toMongoDocument(seedLot);

    await this.handleMongoError(() =>
      this.collection().insertOne(document, this.sessionOptions())
    );
  }

  async findOwnedActiveById(
    id: string,
    userId: string
  ): Promise<Nullable<SeedLot>> {
    return this.findOneDomain({
      _id: toMongoId(id),
      userId: toMongoId(userId),
      ...this.activeFilter()
    });
  }

  async listOwned(
    options: QueryOptions<SeedLotFilter>
  ): Promise<PaginatedResult<SeedLot>> {
    return this.findAll({ ...options, sort: withCreationOrder(options.sort) });
  }

  async findAllOwnedBy(userId: string): Promise<SeedLot[]> {
    const documents = await this.collection()
      .find<MongoSeedLotDocument>({ userId: toMongoId(userId) })
      .sort({ 'metadata.createdAt': 1, _id: 1 })
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findLiveOwnedByIds(
    ids: readonly SeedLotId[],
    userId: string
  ): Promise<LiveSeedLot[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<LotPlantDocument>(
        {
          _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) },
          userId: toMongoId(userId),
          ...this.activeFilter()
        },
        { projection: { _id: 1, plantId: 1 }, ...this.sessionOptions() }
      )
      .toArray();

    return documents.map((document) => ({
      id: createSeedLotId(fromMongoId(document._id)),
      plantId: createPlantId(fromMongoId(document.plantId))
    }));
  }
}
