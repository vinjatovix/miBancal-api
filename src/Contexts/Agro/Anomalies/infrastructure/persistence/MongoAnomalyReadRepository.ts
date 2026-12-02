import type { Db } from 'mongodb';
import type { ReadOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoReadRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoReadRepository.js';
import type {
  AnomalyField,
  AnomalyReadRepository,
  AnomalyReadView,
  AnomalySparseView,
  FavourableConditionsView,
  PestEmergenceView
} from '../../application/queries/index.js';
import type { AnomalyFilter } from '../../domain/entities/types/AnomalyFilter.js';
import {
  toAnomalyReadView,
  toAnomalySparseView,
  type StoredAnomalyDocument
} from './anomalyReadViewMapper.js';
import { toAnomalyMongoFilter } from './toAnomalyMongoFilter.js';

export type MongoAnomalyReadRepositoryDependencies = {
  db: Db;
};

// Contract fields only: unknown stored fields never leave the database.
const ANOMALY_PROJECTION = {
  slug: 1,
  name: 1,
  scientificName: 1,
  category: 1,
  description: 1,
  symptoms: 1,
  damage: 1,
  causes: 1,
  affectedCrops: 1,
  prevention: 1,
  treatment: 1,
  naturalEnemies: 1,
  resources: 1,
  confusedWith: 1,
  remedies: 1,
  emergence: 1,
  favourableConditions: 1,
  status: 1,
  deletedAt: 1,
  metadata: 1,
  version: 1
} as const satisfies Record<Exclude<AnomalyField, 'id'>, 1>;

const SLUG_PROJECTION = { slug: 1 } as const;

const FAVOURABLE_CONDITIONS_PROJECTION = {
  _id: 0,
  slug: 1,
  name: 1,
  category: 1,
  scientificName: 1,
  favourableConditions: 1,
  remedies: 1
} as const;

const PEST_EMERGENCE_PROJECTION = {
  _id: 0,
  slug: 1,
  name: 1,
  scientificName: 1,
  emergence: 1,
  remedies: 1
} as const;

// Same values as `AnomalyStatus` and `AnomalyCategory`; a type-only import keeps
// the read side free of domain values.
const ACTIVE_STATUS: AnomalyReadView['status'] = 'ACTIVE';
const DELETED_STATUS: AnomalyReadView['status'] = 'DELETED';
const PEST_CATEGORY: AnomalyReadView['category'] = 'pest';
const DISEASE_CATEGORY: AnomalyReadView['category'] = 'disease';

type StoredAnomalySlug = Pick<StoredAnomalyDocument, 'slug'>;

export class MongoAnomalyReadRepository
  extends MongoReadRepository<
    StoredAnomalyDocument,
    AnomalyFilter,
    AnomalySparseView,
    AnomalyField
  >
  implements AnomalyReadRepository
{
  constructor({ db }: MongoAnomalyReadRepositoryDependencies) {
    super(db);
  }

  protected collectionName(): string {
    return 'anomalies';
  }

  protected projection(): Readonly<Record<string, 1>> {
    return ANOMALY_PROJECTION;
  }

  protected toView(
    document: StoredAnomalyDocument,
    fields?: readonly AnomalyField[]
  ): AnomalySparseView {
    return fields === undefined
      ? toAnomalyReadView(document)
      : toAnomalySparseView(document, fields);
  }

  protected override toMongoFilter(
    filter?: AnomalyFilter
  ): Record<string, unknown> {
    return toAnomalyMongoFilter(filter);
  }

  /** Soft-deleted anomalies are hidden from non-privileged readers. */
  private activeFilter(): UnknownRecord {
    return { status: { $ne: DELETED_STATUS } };
  }

  async findActiveById(
    id: string,
    options: ReadOptions<AnomalyField> = {}
  ): Promise<Nullable<AnomalySparseView>> {
    return this.findOneView(
      { _id: toMongoId(id), ...this.activeFilter() },
      options
    );
  }

  async findBySlug(
    slug: string,
    options: ReadOptions<AnomalyField> = {}
  ): Promise<Nullable<AnomalySparseView>> {
    return this.findOneView({ slug }, options);
  }

  async findActiveBySlug(
    slug: string,
    options: ReadOptions<AnomalyField> = {}
  ): Promise<Nullable<AnomalySparseView>> {
    return this.findOneView({ slug, ...this.activeFilter() }, options);
  }

  async findExistingSlugs(
    slugs: readonly string[]
  ): Promise<readonly string[]> {
    const unique = [...new Set(slugs)];
    if (unique.length === 0) return [];

    const filter: UnknownRecord = {
      slug: { $in: unique },
      ...this.activeFilter()
    };
    const documents = await this.collection()
      .find<StoredAnomalySlug>(filter, { projection: SLUG_PROJECTION })
      .toArray();

    return documents.map((document) => document.slug);
  }

  async listActivePestEmergences(): Promise<PestEmergenceView[]> {
    return this.collection()
      .find<PestEmergenceView>(
        {
          status: ACTIVE_STATUS,
          category: PEST_CATEGORY,
          emergence: { $exists: true }
        },
        { projection: PEST_EMERGENCE_PROJECTION }
      )
      .sort({ slug: 1 })
      .toArray();
  }

  async listActiveFavourableConditions(): Promise<FavourableConditionsView[]> {
    return this.collection()
      .find<FavourableConditionsView>(
        {
          status: ACTIVE_STATUS,
          category: { $in: [DISEASE_CATEGORY, PEST_CATEGORY] },
          favourableConditions: { $exists: true }
        },
        { projection: FAVOURABLE_CONDITIONS_PROJECTION }
      )
      .sort({ slug: 1 })
      .toArray();
  }
}
