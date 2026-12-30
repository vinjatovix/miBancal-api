import type { Db } from 'mongodb';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { DomainConflictException } from '../../../../shared/domain/errors/index.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type { Bed } from '../../domain/entities/Bed.js';
import type { BedFilter } from '../../domain/entities/types/BedFilter.js';
import type { BedPrimitives } from '../../domain/entities/types/BedPrimitives.js';
import type {
  BedRef,
  BedRepository,
  SharedLocations
} from '../../domain/repositories/interfaces/BedRepository.js';
import type { BedPersistenceMapper } from '../../mappers/interfaces/BedPersistenceMapper.js';
import type { MongoBedDocument } from './types/MongoBedDocument.js';

export type MongoBedRepositoryDependencies = {
  db: Db;
  bedPersistenceMapper: BedPersistenceMapper;
};

export class MongoBedRepository
  extends MongoCrudRepository<Bed, BedPrimitives, MongoBedDocument, BedFilter>
  implements BedRepository
{
  private readonly bedPersistenceMapper: BedPersistenceMapper;

  constructor({ db, bedPersistenceMapper }: MongoBedRepositoryDependencies) {
    super(db);
    this.bedPersistenceMapper = bedPersistenceMapper;
  }
  protected entityName(): string {
    return 'Bed';
  }
  protected collectionName(): string {
    return `${this.entityName().toLowerCase()}s`;
  }

  protected toDomain(document: MongoBedDocument): Bed {
    return this.bedPersistenceMapper.fromMongoDocument(document);
  }

  protected toMongoDocument(entity: Bed): MongoBedDocument {
    return this.bedPersistenceMapper.toMongoDocument(entity);
  }

  protected override normalizePatch(diff: UnknownRecord): {
    set: UnknownRecord;
    unset: Record<string, ''>;
  } {
    const patch = super.normalizePatch(diff);
    if (typeof patch.set.locationId === 'string') {
      patch.set.locationId = toMongoId(patch.set.locationId);
    }
    return patch;
  }

  async findByUserId(userId: string, filter?: BedFilter): Promise<Bed[]> {
    const collection = this.collection();

    const query: Record<string, unknown> = {
      userId: toMongoId(userId),
      ...this.activeFilter()
    };

    if (filter?.locationId !== undefined) {
      const locationIdVal =
        typeof filter.locationId === 'object' &&
        // eslint-disable-next-line sonarjs/different-types-comparison -- runtime null guard: typeof null is object, so the explicit null check the static type omits is required
        filter.locationId !== null &&
        'eq' in filter.locationId
          ? filter.locationId.eq
          : filter.locationId;
      if (typeof locationIdVal === 'string') {
        query.locationId = toMongoId(locationIdVal);
      }
    }

    const documents = await collection.find(query).toArray();

    return documents.map((doc) => this.toDomain(doc as MongoBedDocument));
  }

  async findAllOwnedBy(userId: string): Promise<Bed[]> {
    const documents = await this.collection()
      .find<MongoBedDocument>({ userId: toMongoId(userId) })
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findOwnedActiveById(
    id: string,
    userId: string
  ): Promise<Nullable<Bed>> {
    return this.findOneDomain({
      _id: toMongoId(id),
      userId: toMongoId(userId),
      ...this.activeFilter()
    });
  }

  async findActiveOfAnyOwnerById(id: string): Promise<Nullable<Bed>> {
    return this.findActiveById(id);
  }

  async findActiveOfAnyOwnerByIds(ids: readonly string[]): Promise<Bed[]> {
    return this.findManyActiveByIds(ids);
  }

  async findOfAnyOwnerByIds(ids: readonly string[]): Promise<Bed[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<MongoBedDocument>(
        { _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) } },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findActiveRefsBySharedLocations(
    shared: readonly SharedLocations[]
  ): Promise<BedRef[]> {
    const places = shared.filter(({ locationIds }) => locationIds.length > 0);
    if (places.length === 0) return [];

    const documents = await this.collection()
      .find<Pick<MongoBedDocument, '_id' | 'userId'>>(
        {
          $or: places.map(({ ownerId, locationIds }) => ({
            userId: toMongoId(ownerId),
            locationId: { $in: locationIds.map((id) => toMongoId(id)) },
            deleted: false
          }))
        },
        { projection: { _id: 1, userId: 1 }, ...this.sessionOptions() }
      )
      .toArray();

    return documents.map(({ _id, userId }) => ({
      id: fromMongoId(_id),
      ownerId: fromMongoId(userId)
    }));
  }

  async findActiveByLocation(
    locationId: string,
    userId: string
  ): Promise<Bed[]> {
    const documents = await this.collection()
      .find<MongoBedDocument>(
        {
          userId: toMongoId(userId),
          locationId: toMongoId(locationId),
          deleted: false
        },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findOwnedActiveByIds(ids: string[], userId: string): Promise<Bed[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<MongoBedDocument>(
        {
          _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) },
          userId: toMongoId(userId),
          ...this.activeFilter()
        },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findOwnedByIds(ids: string[], userId: string): Promise<Bed[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<MongoBedDocument>(
        {
          _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) },
          userId: toMongoId(userId)
        },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async conditionalIncrementVersion(
    id: string,
    expectedVersion: number
  ): Promise<void> {
    // `$and` keeps both conditions even if they ever share a key, as in
    // `updateWithDiff`.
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
        `Bed was modified concurrently: ${id}`,
        {
          conflictType: 'concurrentModification',
          bedId: id
        }
      );
    }
  }

  // One write per bed, not a `bulkWrite`: the refusal has to name the bed that
  // missed, and a bulk result only counts them.
  async updateCanvasStates(beds: readonly Bed[]): Promise<void> {
    for (const bed of beds) {
      const { matchedCount } = await this.collection().updateOne(
        {
          _id: toMongoId(bed.id),
          $and: [this.activeFilter(), this.versionFilter(bed.version)]
        },
        this.canvasStateUpdate(bed),
        this.sessionOptions()
      );

      if (matchedCount === 0) {
        throw new DomainConflictException(
          `Bed was modified concurrently: ${bed.id}`,
          { conflictType: 'concurrentModification', bedId: bed.id }
        );
      }
    }
  }

  private canvasStateUpdate(bed: Bed): UnknownRecord {
    const { position, rotation, netOrientation, environment, metadata } =
      this.toMongoDocument(bed);
    const placement = { position, rotation, netOrientation };
    const set: UnknownRecord = {
      metadata,
      ...(environment !== undefined && { environment })
    };
    const unset: Record<string, ''> = {};

    for (const [field, value] of Object.entries(placement)) {
      if (value === undefined) unset[field] = '';
      else set[field] = value;
    }

    return {
      $set: set,
      ...(Object.keys(unset).length > 0 && { $unset: unset }),
      $inc: { version: 1 }
    };
  }

  async raiseSowingsRevision(
    ids: readonly string[],
    userId: string
  ): Promise<void> {
    if (ids.length === 0) return;

    await this.handleMongoError(() =>
      this.collection().updateMany(
        {
          _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) },
          userId: toMongoId(userId)
        },
        { $inc: { sowingsRevision: 1 } },
        this.sessionOptions()
      )
    );
  }

  async saveMany(beds: Bed[]): Promise<void> {
    if (beds.length === 0) return;

    const mongoDocuments = beds.map((bed) => this.toMongoDocument(bed));

    await this.handleMongoError(() =>
      this.collection().insertMany(mongoDocuments, this.sessionOptions())
    );
  }

  async findExistingIds(ids: string[]): Promise<string[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find(
        {
          _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) }
        },
        {
          projection: { _id: 1 },
          ...this.sessionOptions()
        }
      )
      .toArray();

    return documents.map((doc) => fromMongoId(doc._id));
  }

  async confirmVersion(id: string, version: number): Promise<void> {
    const count = await this.collection().countDocuments(
      {
        _id: toMongoId(id),
        $and: [this.activeFilter(), this.versionFilter(version)]
      },
      { limit: 1, ...this.sessionOptions() }
    );

    if (count === 0) {
      throw new DomainConflictException(
        `Bed was modified concurrently: ${id}`,
        {
          conflictType: 'concurrentModification',
          bedId: id
        }
      );
    }
  }

  protected activeFilter(): UnknownRecord {
    return { deleted: { $ne: true } };
  }
}
