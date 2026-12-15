import type { Db } from 'mongodb';

import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { SortOptions } from '../../../../../shared/domain/query/interfaces/SortOptions.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { DomainConflictException } from '../../../../shared/domain/errors/index.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhousePrimitives } from '../../domain/entities/types/GreenhousePrimitives.js';
import type {
  GreenhouseListOptions,
  GreenhouseRepository
} from '../../domain/repositories/interfaces/GreenhouseRepository.js';
import type { GreenhousePersistenceMapper } from '../../mappers/interfaces/GreenhousePersistenceMapper.js';
import type { MongoGreenhouseDocument } from './types/MongoGreenhouseDocument.js';

export type MongoGreenhouseRepositoryDependencies = {
  db: Db;
  greenhousePersistenceMapper: GreenhousePersistenceMapper;
};

const withCreationOrder = (sort: SortOptions | undefined): SortOptions => {
  const direction = sort?.createdAt ?? 'desc';

  return { createdAt: direction, _id: direction };
};

export class MongoGreenhouseRepository
  extends MongoCrudRepository<
    Greenhouse,
    GreenhousePrimitives,
    MongoGreenhouseDocument,
    UnknownRecord
  >
  implements GreenhouseRepository
{
  private readonly greenhousePersistenceMapper: GreenhousePersistenceMapper;

  constructor({
    db,
    greenhousePersistenceMapper
  }: MongoGreenhouseRepositoryDependencies) {
    super(db);
    this.greenhousePersistenceMapper = greenhousePersistenceMapper;
  }

  protected entityName(): string {
    return 'Greenhouse';
  }

  protected collectionName(): string {
    return 'greenhouses';
  }

  protected toDomain(document: MongoGreenhouseDocument): Greenhouse {
    return this.greenhousePersistenceMapper.fromMongoDocument(document);
  }

  protected toMongoDocument(entity: Greenhouse): MongoGreenhouseDocument {
    return this.greenhousePersistenceMapper.toMongoDocument(entity);
  }

  protected activeFilter(): UnknownRecord {
    return { status: 'active' };
  }

  protected toMongoSortField(key: string): string {
    return key === 'createdAt' ? 'metadata.createdAt' : key;
  }

  // The listing filter is built here, never from a request: the owner,
  // location and active scopes are all the repository ever queries by.
  protected toMongoFilter(filter?: UnknownRecord): Record<string, unknown> {
    return { ...filter, ...this.activeFilter() };
  }

  async create(greenhouse: Greenhouse): Promise<void> {
    const document = this.toMongoDocument(greenhouse);

    await this.handleMongoError(() =>
      this.collection().insertOne(document, this.sessionOptions())
    );
  }

  async findOwnedActiveById(
    id: string,
    locationId: string,
    userId: string
  ): Promise<Nullable<Greenhouse>> {
    return this.findOneDomain({
      _id: toMongoId(id),
      ...this.locationScope(locationId, userId),
      ...this.activeFilter()
    });
  }

  async findActiveByLocation(
    locationId: string,
    userId: string
  ): Promise<Greenhouse[]> {
    return this.findOldestFirst({
      ...this.locationScope(locationId, userId),
      ...this.activeFilter()
    });
  }

  async findActiveByLocationPaginated(
    locationId: string,
    userId: string,
    { pagination, sort }: GreenhouseListOptions
  ): Promise<PaginatedResult<Greenhouse>> {
    return this.findAll({
      filter: this.locationScope(locationId, userId),
      sort: withCreationOrder(sort),
      ...(pagination && { pagination })
    });
  }

  async findAllOwnedBy(userId: string): Promise<Greenhouse[]> {
    return this.findOldestFirst({ userId: toMongoId(userId) });
  }

  async findExistingIds(ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find(
        { _id: { $in: ids.map((id) => toMongoId(id)) } },
        { projection: { _id: 1 }, ...this.sessionOptions() }
      )
      .toArray();

    return documents.map((document) => fromMongoId(document._id));
  }

  // One write per greenhouse, not a `bulkWrite`: the refusal has to name the
  // one that missed, and a bulk result only counts them.
  async updateCanvasStates(greenhouses: readonly Greenhouse[]): Promise<void> {
    for (const greenhouse of greenhouses) {
      const { _id, position, rotation, metadata } =
        this.toMongoDocument(greenhouse);
      const placement =
        position === undefined
          ? { $set: { metadata }, $unset: { position: '', rotation: '' } }
          : { $set: { metadata, position, rotation } };

      const { matchedCount } = await this.collection().updateOne(
        {
          _id,
          $and: [this.activeFilter(), this.versionFilter(greenhouse.version)]
        },
        { ...placement, $inc: { version: 1 } },
        this.sessionOptions()
      );

      if (matchedCount === 0) {
        throw new DomainConflictException(
          `Greenhouse was modified concurrently: ${greenhouse.id}`,
          {
            conflictType: 'concurrentModification',
            greenhouseId: greenhouse.id
          }
        );
      }
    }
  }

  private async findOldestFirst(
    filter: Record<string, unknown>
  ): Promise<Greenhouse[]> {
    const documents = await this.collection()
      .find<MongoGreenhouseDocument>(filter, this.sessionOptions())
      .sort({ 'metadata.createdAt': 1, _id: 1 })
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  private locationScope(
    locationId: string,
    userId: string
  ): Record<string, unknown> {
    return {
      userId: toMongoId(userId),
      locationId: toMongoId(locationId)
    };
  }
}
