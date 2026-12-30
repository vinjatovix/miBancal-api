import type { Db } from 'mongodb';
import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { SortOptions } from '../../../../../shared/domain/query/interfaces/SortOptions.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoPageQuery } from '../../../../shared/infrastructure/persistence/mongo/MongoPageQuery.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type { TransplantRecordPrimitives } from '../../domain/entities/TransplantRecord.js';
import {
  CropEndReason,
  PlantInstanceLifecycleStatus,
  type PlantInstancePrimitives,
  PRESENCE_END_REASONS
} from '../../domain/entities/types/index.js';
import type {
  EndedStaySourceParams,
  ListPlantInstancesParams,
  PlantInstanceOutline,
  PlantInstanceRef,
  PlantInstanceRepository
} from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type { PlantInstancePersistenceMapper } from '../../mappers/interfaces/PlantInstancePersistenceMapper.js';
import { toMongoTransplantRecord } from './mongoTransplantRecord.js';
import type { MongoPlantInstanceDocument } from './types/MongoPlantInstanceDocument.js';

// Earliest sown first, `_id` as tie-break, so a bed lists its crops stably.
const BED_CROPS_SORT = { sownAt: 1, _id: 1 } as const;

type MongoPlantInstanceOutline = Pick<
  MongoPlantInstanceDocument,
  | '_id'
  | 'bedId'
  | 'plantId'
  | 'position'
  | 'growthStatus'
  | 'version'
  | 'sownAt'
  | 'boughtSeedling'
  | 'arrival'
  | 'transplantedAt'
  | 'seedLotId'
  | 'holeId'
>;

const OUTLINE_PROJECTION = {
  _id: 1,
  bedId: 1,
  plantId: 1,
  position: 1,
  growthStatus: 1,
  version: 1,
  sownAt: 1,
  'boughtSeedling.plantedAt': 1,
  'arrival.arrivedAt': 1,
  transplantedAt: 1,
  seedLotId: 1,
  holeId: 1
} as const;

const toOutlineSeedSource = (
  doc: MongoPlantInstanceOutline
): Pick<PlantInstanceOutline, 'seedLotId' | 'holeId'> => ({
  ...(doc.seedLotId !== undefined && {
    seedLotId: fromMongoId(doc.seedLotId)
  }),
  ...(doc.holeId !== undefined && { holeId: doc.holeId })
});

const toOutline = (doc: MongoPlantInstanceOutline): PlantInstanceOutline => ({
  id: fromMongoId(doc._id),
  bedId: fromMongoId(doc.bedId),
  plantId: fromMongoId(doc.plantId),
  ...(doc.position && { position: { x: doc.position.x, y: doc.position.y } }),
  growthStatus: doc.growthStatus,
  version: doc.version,
  sownAt: doc.sownAt,
  ...(doc.boughtSeedling && {
    boughtSeedlingPlantedAt: doc.boughtSeedling.plantedAt
  }),
  ...(doc.arrival && { arrivedAt: doc.arrival.arrivedAt }),
  ...(doc.transplantedAt !== undefined && {
    transplantedAt: doc.transplantedAt
  }),
  ...toOutlineSeedSource(doc)
});

export type MongoPlantInstanceRepositoryDependencies = {
  db: Db;
  plantInstancePersistenceMapper: PlantInstancePersistenceMapper;
};

export class MongoPlantInstanceRepository
  extends MongoCrudRepository<
    PlantInstance,
    PlantInstancePrimitives,
    MongoPlantInstanceDocument,
    unknown
  >
  implements PlantInstanceRepository
{
  private readonly persistenceMapper: PlantInstancePersistenceMapper;

  constructor({
    db,
    plantInstancePersistenceMapper
  }: MongoPlantInstanceRepositoryDependencies) {
    super(db);
    this.persistenceMapper = plantInstancePersistenceMapper;
  }

  protected entityName(): string {
    return 'PlantInstance';
  }

  protected collectionName(): string {
    return 'plant_instances';
  }

  protected toDomain(document: MongoPlantInstanceDocument): PlantInstance {
    return this.persistenceMapper.fromMongoDocument(document);
  }

  protected toMongoDocument(entity: PlantInstance): MongoPlantInstanceDocument {
    return this.persistenceMapper.toMongoDocument(entity);
  }

  protected activeFilter(): UnknownRecord {
    return { instanceStatus: PlantInstanceLifecycleStatus.ACTIVE };
  }

  // A transplant is the only diff that changes `bedId` or the history; both
  // must keep the UUID type the bed queries and indexes match on.
  protected override normalizePatch(diff: UnknownRecord): {
    set: UnknownRecord;
    unset: Record<string, ''>;
  } {
    const patch = super.normalizePatch(diff);

    for (const field of ['bedId', 'seedLotId'] as const) {
      if (typeof patch.set[field] === 'string') {
        patch.set[field] = toMongoId(patch.set[field]);
      }
    }

    if (Array.isArray(patch.set.transplants)) {
      patch.set.transplants = (
        patch.set.transplants as TransplantRecordPrimitives[]
      ).map(toMongoTransplantRecord);
    }

    return patch;
  }

  // Insert-only: the id comes from the client, so an upsert would let a
  // request overwrite someone else's crop. A taken id fails as a conflict.
  async save(instance: PlantInstance): Promise<void> {
    const mongoDocument = this.toMongoDocument(instance);
    await this.handleMongoError(() =>
      this.collection().insertOne(mongoDocument, this.sessionOptions())
    );
  }

  async saveMany(instances: PlantInstance[]): Promise<void> {
    if (instances.length === 0) return;
    const mongoDocuments = instances.map((instance) =>
      this.toMongoDocument(instance)
    );
    await this.handleMongoError(() =>
      this.collection().insertMany(mongoDocuments, this.sessionOptions())
    );
  }

  async takeBackSowings(
    ids: readonly string[],
    userId: string,
    { by, at }: { by: string; at: Date }
  ): Promise<void> {
    await this.collection().updateMany(
      {
        _id: { $in: ids.map((id) => toMongoId(id)) },
        userId: toMongoId(userId),
        instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
        sownHere: true
      },
      {
        $unset: { sownHere: '' },
        $set: { 'metadata.updatedAt': at, 'metadata.updatedBy': by },
        $inc: { version: 1 }
      },
      this.sessionOptions()
    );
  }

  async findActiveOfAnyOwnerById(id: string): Promise<Nullable<PlantInstance>> {
    return this.findActiveById(id);
  }

  async findActiveOfAnyOwnerByIds(
    ids: readonly string[]
  ): Promise<PlantInstance[]> {
    return this.findManyActiveByIds(ids);
  }

  async findOfAnyOwnerById(id: string): Promise<Nullable<PlantInstance>> {
    return this.findById(id);
  }

  async findOfAnyOwnerByIds(ids: readonly string[]): Promise<PlantInstance[]> {
    return this.findInAnyStatus(ids);
  }

  async findOwnedByIds(
    ids: readonly string[],
    userId: string
  ): Promise<PlantInstance[]> {
    return this.findInAnyStatus(ids, { userId: toMongoId(userId) });
  }

  async findOwnedById(
    id: string,
    userId: string
  ): Promise<Nullable<PlantInstance>> {
    return this.findOneDomain({
      _id: toMongoId(id),
      userId: toMongoId(userId)
    });
  }

  async findAllOwnedBy(userId: string): Promise<PlantInstance[]> {
    const documents = await this.collection()
      .find<MongoPlantInstanceDocument>({ userId: toMongoId(userId) })
      .toArray();

    return documents.map((doc) => this.toDomain(doc));
  }

  async listOwnedActive(
    params: ListPlantInstancesParams
  ): Promise<PaginatedResult<PlantInstance>> {
    const filter = this.listedCropsFilter(params);

    // `_id` breaks ties: crops sown on the same day are common, and without a
    // total order skip/limit could repeat or skip them across pages.
    const order = params.sort?.order ?? 'desc';
    const sort: SortOptions = { sownAt: order, _id: order };

    const { documents, pagination } =
      await MongoPageQuery.find<MongoPlantInstanceDocument>(
        // Untyped on purpose: `PagedCollection` expects the default `_id`
        // type, and this collection's typed `_id` is a UUID/string.
        this.db.collection(this.collectionName()),
        {
          filter,
          sort,
          pagination: params.pagination
        }
      );

    return {
      data: documents.map((doc) => this.toDomain(doc)),
      pagination
    };
  }

  async findActiveByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstance[]> {
    if (bedIds.length === 0) return [];

    const documents = await this.collection()
      .find<MongoPlantInstanceDocument>(
        this.activeInBedsFilter(bedIds, userId),
        this.sessionOptions()
      )
      .sort(BED_CROPS_SORT)
      .toArray();

    return documents.map((doc) => this.toDomain(doc));
  }

  async findActiveRefsByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceRef[]> {
    if (bedIds.length === 0) return [];

    const documents = await this.collection()
      .find<Pick<MongoPlantInstanceDocument, '_id' | 'bedId'>>(
        this.activeInBedsFilter(bedIds, userId),
        { projection: { _id: 1, bedId: 1 } }
      )
      .sort(BED_CROPS_SORT)
      .toArray();

    return documents.map((doc) => ({
      id: fromMongoId(doc._id),
      bedId: fromMongoId(doc.bedId)
    }));
  }

  async findActiveOutlinesByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceOutline[]> {
    if (bedIds.length === 0) return [];

    const documents = await this.collection()
      .find<MongoPlantInstanceOutline>(
        this.activeInBedsFilter(bedIds, userId),
        {
          projection: OUTLINE_PROJECTION
        }
      )
      .sort(BED_CROPS_SORT)
      .toArray();

    return documents.map(toOutline);
  }

  async findActiveByBedId(
    bedId: string,
    userId: string
  ): Promise<PlantInstance[]> {
    return this.findActiveByBedIds([bedId], userId);
  }

  async hasCropRemovedAsThinnedSince(
    bedId: string,
    userId: string,
    since: Date
  ): Promise<boolean> {
    const documents = await this.collection()
      .find(
        {
          userId: toMongoId(userId),
          bedId: toMongoId(bedId),
          endReason: CropEndReason.THINNED,
          removedAt: { $gte: since.toISOString() }
        },
        {
          projection: { _id: 1 },
          limit: 1,
          ...this.sessionOptions()
        }
      )
      .toArray();

    return documents.length > 0;
  }

  async findEndedStaySources({
    userId,
    bedIds,
    sharedBeds = [],
    includedPresenceEndReasons,
    enteredNotAfter
  }: EndedStaySourceParams): Promise<PlantInstance[]> {
    const excludedReasons = PRESENCE_END_REASONS.filter(
      (reason) => !includedPresenceEndReasons.includes(reason)
    );
    const common: UnknownRecord = {
      ...(excludedReasons.length > 0 && {
        endReason: { $nin: excludedReasons }
      }),
      ...(enteredNotAfter !== undefined && {
        sownAt: { $lte: enteredNotAfter }
      })
    };
    // Each branch carries the whole filter and nothing stays outside `$or`,
    // so the planner picks an index per branch instead of one scan of all the
    // user's crops.
    const places = [{ ownerId: userId, bedIds }, ...sharedBeds].filter(
      (place) => place.bedIds.length > 0
    );
    const documents = await this.collection()
      .find<MongoPlantInstanceDocument>(
        {
          $or: places.flatMap((place) =>
            this.endedStaySourceClauses(place.bedIds).map((clause) => ({
              userId: toMongoId(place.ownerId),
              ...common,
              ...clause
            }))
          )
        },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((doc) => this.toDomain(doc));
  }

  async findIdsRetiredWithBed(
    bedId: string,
    userId: string,
    deletedAt: Date
  ): Promise<string[]> {
    const documents = await this.collection()
      .find<Pick<MongoPlantInstanceDocument, '_id'>>(
        {
          userId: toMongoId(userId),
          bedId: toMongoId(bedId),
          $or: [
            this.activeFilter(),
            {
              removedAt: { $gte: deletedAt.toISOString() },
              endReason: { $exists: false }
            }
          ]
        },
        { ...this.sessionOptions(), projection: { _id: 1 } }
      )
      .toArray();

    return documents.map((doc) => fromMongoId(doc._id));
  }

  async markAllInBedAsRemoved(
    bedId: string,
    userId: string,
    removedAt: Date,
    updatedBy: string
  ): Promise<number> {
    const result = await this.collection().updateMany(
      {
        bedId: toMongoId(bedId),
        userId: toMongoId(userId),
        ...this.activeFilter()
      },
      {
        $set: {
          instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
          removedAt: removedAt.toISOString(),
          'metadata.updatedAt': removedAt.toISOString(),
          'metadata.updatedBy': updatedBy
        },
        $inc: { version: 1 }
      },
      this.sessionOptions()
    );

    return result.modifiedCount;
  }

  private async findInAnyStatus(
    ids: readonly string[],
    owner: UnknownRecord = {}
  ): Promise<PlantInstance[]> {
    if (ids.length === 0) return [];

    const documents = await this.collection()
      .find<MongoPlantInstanceDocument>(
        {
          _id: { $in: [...new Set(ids)].map((id) => toMongoId(id)) },
          ...owner
        },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((doc) => this.toDomain(doc));
  }

  private listedCropsFilter({
    userId,
    bedIds,
    plantIds,
    sharedBeds = []
  }: ListPlantInstancesParams): UnknownRecord {
    const common: UnknownRecord = {
      ...this.activeFilter(),
      ...(plantIds && {
        plantId: { $in: plantIds.map((id) => toMongoId(id)) }
      })
    };
    const own: UnknownRecord = {
      userId: toMongoId(userId),
      ...(bedIds && { bedId: { $in: bedIds.map((id) => toMongoId(id)) } }),
      ...common
    };
    if (sharedBeds.length === 0) return own;

    return {
      $or: [
        own,
        ...sharedBeds.map((shared) => ({
          userId: toMongoId(shared.ownerId),
          bedId: { $in: shared.bedIds.map((id) => toMongoId(id)) },
          ...common
        }))
      ]
    };
  }

  private endedStaySourceClauses(bedIds: readonly string[]): UnknownRecord[] {
    const beds = { $in: bedIds.map((id) => toMongoId(id)) };

    return [
      { bedId: beds, instanceStatus: PlantInstanceLifecycleStatus.REMOVED },
      // Repeats the partial filter of the transplant-source index so the
      // planner can choose it for this branch.
      { transplants: { $exists: true }, 'transplants.fromBedId': beds }
    ];
  }

  private activeInBedsFilter(bedIds: string[], userId: string): UnknownRecord {
    return {
      userId: toMongoId(userId),
      bedId: { $in: bedIds.map((id) => toMongoId(id)) },
      ...this.activeFilter()
    };
  }
}
