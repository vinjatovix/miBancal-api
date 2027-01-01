import type { CollationOptions, Db } from 'mongodb';

import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { DomainConflictException } from '../../../../shared/domain/errors/index.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoPageQuery } from '../../../../shared/infrastructure/persistence/mongo/MongoPageQuery.js';
import { Location } from '../../domain/entities/Location.js';
import type { LocationFilter } from '../../domain/entities/types/LocationFilter.js';
import type { LocationPrimitives } from '../../domain/entities/types/LocationPrimitives.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import type { LocationPersistenceMapper } from '../../mappers/interfaces/LocationPersistenceMapper.js';
import type { MongoLocationDocument } from './types/MongoLocationDocument.js';

export type MongoLocationRepositoryDependencies = {
  db: Db;
  locationPersistenceMapper: LocationPersistenceMapper;
};

const NAME_COLLATION: CollationOptions = { locale: 'es', strength: 1 };

export class MongoLocationRepository
  extends MongoCrudRepository<
    Location,
    LocationPrimitives,
    MongoLocationDocument,
    LocationFilter
  >
  implements LocationRepository
{
  private readonly locationPersistenceMapper: LocationPersistenceMapper;

  constructor({
    db,
    locationPersistenceMapper
  }: MongoLocationRepositoryDependencies) {
    super(db);
    this.locationPersistenceMapper = locationPersistenceMapper;
  }

  protected entityName(): string {
    return 'Location';
  }

  protected collectionName(): string {
    return 'locations';
  }

  protected toDomain(document: MongoLocationDocument): Location {
    return this.locationPersistenceMapper.fromMongoDocument(document);
  }

  protected toMongoDocument(entity: Location): MongoLocationDocument {
    return this.locationPersistenceMapper.toMongoDocument(entity);
  }

  protected activeFilter(): UnknownRecord {
    return { status: { $ne: 'deleted' } };
  }

  protected getCollation(): CollationOptions {
    return NAME_COLLATION;
  }

  protected toMongoSortField(key: string): string {
    return key === 'createdAt' ? 'metadata.createdAt' : key;
  }

  // Owner scoping and soft-delete are never client-settable: every listing
  // filter is merged with the active scope here.
  protected toMongoFilter(filter?: LocationFilter): Record<string, unknown> {
    const mongoFilter = super.toMongoFilter(filter);
    if (typeof mongoFilter.userId === 'string') {
      mongoFilter.userId = toMongoId(mongoFilter.userId);
    }
    return { ...mongoFilter, ...this.activeFilter() };
  }

  // Insert-only: the id comes from the client, like Bed/PlantInstance. A
  // duplicate id or a duplicate active name (partial unique index) is
  // translated to `DomainConflictException` by `handleMongoError`.
  async create(location: Location): Promise<void> {
    const document = this.toMongoDocument(location);
    await this.handleMongoError(() =>
      this.collection().insertOne(document, this.sessionOptions())
    );
  }

  async findOwnedActiveById(
    id: string,
    userId: string
  ): Promise<Nullable<Location>> {
    return this.findOneDomain({
      _id: toMongoId(id),
      userId: toMongoId(userId),
      ...this.activeFilter()
    });
  }

  async findActiveOfAnyOwnerById(id: string): Promise<Nullable<Location>> {
    return this.findActiveById(id);
  }

  async findActiveOfAnyOwnerByIds(ids: readonly string[]): Promise<Location[]> {
    return this.findManyActiveByIds(ids);
  }

  async conditionalIncrementVersion(
    id: string,
    expectedVersion: number
  ): Promise<void> {
    const filter = {
      _id: toMongoId(id),
      $and: [this.activeFilter(), this.versionFilter(expectedVersion)]
    };

    const result = await this.collection().updateOne(
      filter,
      { $inc: { version: 1 } },
      this.sessionOptions()
    );

    if (result.matchedCount === 0) {
      throw new DomainConflictException(
        `Location was modified concurrently: ${id}`,
        {
          conflictType: 'concurrentModification',
          locationId: id
        }
      );
    }
  }

  async reserveSharingGuard(id: string, ownerId: string): Promise<boolean> {
    const { matchedCount } = await this.collection().updateOne(
      {
        _id: toMongoId(id),
        userId: toMongoId(ownerId),
        ...this.activeFilter()
      },
      { $inc: { sharingRevision: 1 } },
      this.sessionOptions()
    );

    return matchedCount === 1;
  }

  async findActiveByIdsForOwner(
    ids: string[],
    userId: string
  ): Promise<Location[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<MongoLocationDocument>({
        _id: { $in: ids.map((id) => toMongoId(id)) },
        userId: toMongoId(userId),
        ...this.activeFilter()
      })
      .collation(NAME_COLLATION)
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findOwnedByIds(ids: string[], userId: string): Promise<Location[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<MongoLocationDocument>(
        {
          _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) },
          userId: toMongoId(userId)
        },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  // Equality under the `es`/strength-1 collation (case/accent-insensitive),
  // never a regex: served by the partial unique index on { userId, name }.
  async findActiveByNameForOwner(
    userId: string,
    name: string
  ): Promise<Nullable<Location>> {
    const document = await this.collection().findOne<MongoLocationDocument>(
      { userId: toMongoId(userId), name, ...this.activeFilter() },
      { collation: NAME_COLLATION, ...this.sessionOptions() }
    );

    return document === null ? null : this.toDomain(document);
  }

  async listOwnedOrShared(
    userId: string,
    sharedIds: readonly string[],
    { sort, pagination }: Omit<QueryOptions<LocationFilter>, 'filter'> = {}
  ): Promise<PaginatedResult<Location>> {
    const page = await MongoPageQuery.find<MongoLocationDocument>(
      // Untyped on purpose: `PagedCollection` expects the default `_id` type.
      this.db.collection(this.collectionName()),
      {
        filter: this.ownedOrShared(userId, sharedIds),
        toSortField: (key) => this.toMongoSortField(key),
        // Two owners can use one name, so a tie needs a stable order across pages.
        sort: { ...sort, _id: 'asc' },
        ...(pagination && { pagination }),
        collation: NAME_COLLATION
      }
    );

    return {
      data: page.documents.map((document) => this.toDomain(document)),
      pagination: page.pagination
    };
  }

  async findAllOwnedOrShared(
    userId: string,
    sharedIds: readonly string[]
  ): Promise<Location[]> {
    const documents = await this.collection()
      .find<MongoLocationDocument>(this.ownedOrShared(userId, sharedIds))
      .collation(NAME_COLLATION)
      .sort({ name: 1, _id: 1 })
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  private ownedOrShared(
    userId: string,
    sharedIds: readonly string[]
  ): UnknownRecord {
    return {
      $or: [
        { userId: toMongoId(userId) },
        { _id: { $in: sharedIds.map((id) => toMongoId(id)) } }
      ],
      ...this.activeFilter()
    };
  }

  async findAllOwnedBy(userId: string): Promise<Location[]> {
    const documents = await this.collection()
      .find<MongoLocationDocument>({ userId: toMongoId(userId) })
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }
}
