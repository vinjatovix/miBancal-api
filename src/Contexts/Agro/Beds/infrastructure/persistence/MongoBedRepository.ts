import type { Db } from 'mongodb';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { DomainConflictException } from '../../../../shared/domain/errors/index.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { PlantInstanceLifecycleStatus } from '../../../PlantInstances/domain/entities/types/index.js';
import type { Bed } from '../../domain/entities/Bed.js';
import type { BedFilter } from '../../domain/entities/types/BedFilter.js';
import type { BedPrimitives } from '../../domain/entities/types/BedPrimitives.js';
import type {
  BedRepository,
  SoftDeletedBedRef
} from '../../domain/repositories/interfaces/BedRepository.js';
import type { BedPersistenceMapper } from '../../mappers/interfaces/BedPersistenceMapper.js';
import type { MongoBedDocument } from './types/MongoBedDocument.js';

const PLANT_INSTANCES_COLLECTION = 'plant_instances';

type SoftDeletedBedDocument = Pick<MongoBedDocument, '_id' | 'userId'> & {
  deletedAt: string;
  metadata: Pick<MongoBedDocument['metadata'], 'updatedBy'>;
};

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
      throw new DomainConflictException(`Bed was modified concurrently: ${id}`);
    }
  }

  async updateLayouts(beds: Bed[]): Promise<void> {
    if (beds.length === 0) return;

    const operations = beds.map((bed) => {
      const doc = this.toMongoDocument(bed);
      const setFields: Record<string, unknown> = {
        metadata: doc.metadata
      };
      const unsetFields: Record<string, ''> = {};

      if (doc.position !== undefined) {
        setFields.position = doc.position;
      } else {
        unsetFields.position = '';
      }

      if (doc.rotation !== undefined) {
        setFields.rotation = doc.rotation;
      } else {
        unsetFields.rotation = '';
      }

      if (doc.netOrientation !== undefined) {
        setFields.netOrientation = doc.netOrientation;
      } else {
        unsetFields.netOrientation = '';
      }

      const update: Record<string, unknown> = {
        $set: setFields,
        $inc: { version: 1 }
      };

      if (Object.keys(unsetFields).length > 0) {
        update.$unset = unsetFields;
      }

      return {
        updateOne: {
          filter: {
            _id: doc._id,
            ...this.activeFilter()
          },
          update
        }
      };
    });

    await this.collection().bulkWrite(operations, this.sessionOptions());
  }

  async findSoftDeletedWithActiveCrops(
    deletedBefore: Date
  ): Promise<SoftDeletedBedRef[]> {
    const documents = await this.collection()
      .aggregate<SoftDeletedBedDocument>(
        [
          {
            $match: {
              deleted: true,
              deletedAt: { $lt: deletedBefore.toISOString() }
            }
          },
          { $sort: { deletedAt: 1 } },
          {
            $lookup: {
              from: PLANT_INSTANCES_COLLECTION,
              localField: '_id',
              foreignField: 'bedId',
              let: { ownerId: '$userId' },
              pipeline: [
                {
                  $match: {
                    instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
                    $expr: { $eq: ['$userId', '$$ownerId'] }
                  }
                },
                { $limit: 1 },
                { $project: { _id: 1 } }
              ],
              as: 'activeCrops'
            }
          },
          { $match: { activeCrops: { $ne: [] } } },
          {
            $project: {
              _id: 1,
              userId: 1,
              deletedAt: 1,
              'metadata.updatedBy': 1
            }
          }
        ],
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => ({
      id: fromMongoId(document._id),
      ownerId: fromMongoId(document.userId),
      deletedBy: document.metadata.updatedBy,
      deletedAt: new Date(document.deletedAt)
    }));
  }

  protected activeFilter(): UnknownRecord {
    return { deleted: { $ne: true } };
  }
}
