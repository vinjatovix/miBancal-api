import type { Binary } from 'bson';
import type { Db } from 'mongodb';

import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { createUserId } from '../../../../Auth/domain/UserId.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoPageQuery } from '../../../../shared/infrastructure/persistence/mongo/MongoPageQuery.js';
import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import { createLocationId } from '../../../Locations/domain/LocationId.js';
import {
  LocationAccess,
  type SharedPermission
} from '../../domain/entities/LocationAccess.js';
import { createLocationAccessId } from '../../domain/LocationAccessId.js';
import type { LocationAccessRepository } from '../../domain/repositories/interfaces/LocationAccessRepository.js';

type LocationAccessDocument = {
  _id: string | Binary;
  locationId: string | Binary;
  ownerId: string | Binary;
  editorId: string | Binary;
  permission: SharedPermission;
  since: Date;
};

const toDocument = (access: LocationAccess): LocationAccessDocument => ({
  _id: toMongoId(access.id),
  locationId: toMongoId(access.locationId),
  ownerId: toMongoId(access.ownerId),
  editorId: toMongoId(access.editorId),
  permission: access.permission,
  since: access.since
});

const toDomain = (document: LocationAccessDocument): LocationAccess =>
  new LocationAccess({
    id: createLocationAccessId(fromMongoId(document._id)),
    locationId: createLocationId(fromMongoId(document.locationId)),
    ownerId: createUserId(fromMongoId(document.ownerId)),
    editorId: createUserId(fromMongoId(document.editorId)),
    since: document.since
  });

export class MongoLocationAccessRepository
  extends MongoRepository
  implements LocationAccessRepository
{
  constructor({ db }: { db: Db }) {
    super(db);
  }

  protected entityName(): string {
    return 'LocationAccess';
  }

  protected collectionName(): string {
    return 'location_accesses';
  }

  async create(access: LocationAccess): Promise<void> {
    await this.handleMongoError(() =>
      this.collection().insertOne(toDocument(access), this.sessionOptions())
    );
  }

  async findByEditorAndLocation(
    editorId: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>> {
    const document = await this.collection().findOne<LocationAccessDocument>(
      { editorId: toMongoId(editorId), locationId: toMongoId(locationId) },
      this.sessionOptions()
    );

    return document === null ? null : toDomain(document);
  }

  async findByEditorAndLocations(
    editorId: string,
    locationIds: readonly string[]
  ): Promise<LocationAccess[]> {
    if (locationIds.length === 0) return [];

    return this.findOldestFirst({
      editorId: toMongoId(editorId),
      locationId: { $in: [...new Set(locationIds)].map((id) => toMongoId(id)) }
    });
  }

  async findAllByEditor(editorId: string): Promise<LocationAccess[]> {
    return this.findOldestFirst({ editorId: toMongoId(editorId) });
  }

  async findAllByOwner(ownerId: string): Promise<LocationAccess[]> {
    return this.findOldestFirst({ ownerId: toMongoId(ownerId) });
  }

  async hasAccessToAnyLocationOf(
    editorId: string,
    ownerId: string
  ): Promise<boolean> {
    const document = await this.collection().findOne(
      { ownerId: toMongoId(ownerId), editorId: toMongoId(editorId) },
      { projection: { _id: 1 }, ...this.sessionOptions() }
    );

    return document !== null;
  }

  async listByLocation(
    locationId: string,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<LocationAccess>> {
    const page = await MongoPageQuery.find<LocationAccessDocument>(
      // Untyped on purpose: `PagedCollection` expects the default `_id` type.
      this.db.collection(this.collectionName()),
      {
        filter: { locationId: toMongoId(locationId) },
        sort: { since: 'asc', _id: 'asc' },
        ...(pagination && { pagination })
      }
    );

    return {
      data: page.documents.map(toDomain),
      pagination: page.pagination
    };
  }

  async findAllByLocation(locationId: string): Promise<LocationAccess[]> {
    return this.findOldestFirst({ locationId: toMongoId(locationId) });
  }

  async countByLocation(locationId: string): Promise<number> {
    return this.collection().countDocuments(
      { locationId: toMongoId(locationId) },
      this.sessionOptions()
    );
  }

  async deleteByIdAndLocation(
    id: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>> {
    return this.deleteOne({
      _id: toMongoId(id),
      locationId: toMongoId(locationId)
    });
  }

  async deleteByEditorAndLocation(
    editorId: string,
    locationId: string
  ): Promise<Nullable<LocationAccess>> {
    return this.deleteOne({
      editorId: toMongoId(editorId),
      locationId: toMongoId(locationId)
    });
  }

  async deleteAllByLocation(locationId: string): Promise<number> {
    const { deletedCount } = await this.collection().deleteMany(
      { locationId: toMongoId(locationId) },
      this.sessionOptions()
    );

    return deletedCount;
  }

  private async findOldestFirst(
    filter: UnknownRecord
  ): Promise<LocationAccess[]> {
    const documents = await this.collection()
      .find<LocationAccessDocument>(filter, this.sessionOptions())
      .sort({ since: 1, _id: 1 })
      .toArray();

    return documents.map(toDomain);
  }

  private async deleteOne(
    filter: UnknownRecord
  ): Promise<Nullable<LocationAccess>> {
    const document = (await this.collection().findOneAndDelete(
      filter,
      this.sessionOptions()
    )) as LocationAccessDocument | null;

    return document === null ? null : toDomain(document);
  }
}
