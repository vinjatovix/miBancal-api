import type { CollationOptions, Db } from 'mongodb';
import { validate as validateUuid } from 'uuid';
import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type {
  QueryOptions,
  ReadOptions
} from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../../shared/domain/types/UnknownRecord.js';
import { deriveGenus } from '../../../../../../shared/domain/utils/deriveGenus.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import {
  MongoReadRepository,
  type ProjectionExpression,
  type ReadProjection
} from '../../../../../shared/infrastructure/persistence/mongo/MongoReadRepository.js';
import { withIdTieBreak } from '../../../../../shared/infrastructure/persistence/mongo/withIdTieBreak.js';
import type {
  PlantCatalogNames,
  PlantField,
  PlantReadRepository,
  PlantReadView,
  PlantSparseView,
  PlantSummary,
  PlantTaxonomy
} from '../../../application/queries/index.js';
import type { PlantFilter } from '../../../domain/entities/types/PlantFilter.js';
import type { PlantQueryMapper } from './mappers/PlantQueryMapper.js';
import {
  toPlantReadView,
  toPlantSparseView,
  type StoredPlantDocument
} from './plantReadViewMapper.js';
import { toPlantSortField } from './plantSortFields.js';

export type MongoPlantReadRepositoryDependencies = {
  db: Db;
  plantQueryMapper: PlantQueryMapper;
};

// The primary image: the first `knowledge.resources` entry whose `type` is
// exactly `image`, in stored order (`PlantKnowledge.primaryImage()` on the
// write side). Computed here, so a read of `image` without `knowledge` never
// fetches the rest of `knowledge`. `$elemMatch` cannot be used: MongoDB
// rejects it on a nested field. The type is matched with a regex, not `$eq`:
// the listing runs with the case-insensitive plant collation, under which
// `$eq` would also take `Image`; a regex ignores the collation.
const PRIMARY_IMAGE: ProjectionExpression = {
  $first: {
    $filter: {
      input: '$knowledge.resources',
      as: 'resource',
      cond: {
        $and: [
          { $eq: [{ $type: '$$resource.type' }, 'string'] },
          { $regexMatch: { input: '$$resource.type', regex: '^image$' } }
        ]
      },
      limit: 1
    }
  }
};

// Contract fields only: unknown stored fields never leave the database.
const PLANT_PROJECTION: ReadProjection = {
  slug: 1,
  identity: 1,
  traits: 1,
  phenology: 1,
  knowledge: 1,
  anomalies: 1,
  image: PRIMARY_IMAGE,
  metadata: 1,
  status: 1,
  deletedAt: 1,
  version: 1,
  likesCount: 1
};

type PlantAnomalyList = {
  readonly id: string;
  readonly slug: string;
  readonly anomalies?: readonly string[];
};

type StoredPlantAnomalyList = Pick<
  StoredPlantDocument,
  '_id' | 'slug' | 'anomalies'
>;

type StoredPlantTaxonomy = Pick<StoredPlantDocument, '_id'> & {
  identity: { scientificName: string; family?: string };
};

type PlantRotationTraits = {
  readonly id: string;
  readonly familyId: string;
  readonly genus?: string;
  readonly spacingCm: { min: number; max: number };
};

type StoredPlantRotationTraits = Pick<StoredPlantDocument, '_id'> & {
  identity: { scientificName: string; family: string };
  traits: { spacingCm: { min: number; max: number } };
};

const toRotationTraits = ({
  _id,
  identity,
  traits
}: StoredPlantRotationTraits): PlantRotationTraits => {
  const genus = deriveGenus(identity.scientificName);

  return {
    id: fromMongoId(_id),
    familyId: identity.family,
    ...(genus !== undefined && { genus }),
    spacingCm: { min: traits.spacingCm.min, max: traits.spacingCm.max }
  };
};

// Same value as `PlantStatus.DELETED`; a type-only import keeps the read side
// free of domain values.
const DELETED_STATUS: PlantReadView['status'] = 'DELETED';

export class MongoPlantReadRepository
  extends MongoReadRepository<
    StoredPlantDocument,
    PlantFilter,
    PlantSparseView,
    PlantField
  >
  implements PlantReadRepository
{
  private readonly plantQueryMapper: PlantQueryMapper;

  constructor({ db, plantQueryMapper }: MongoPlantReadRepositoryDependencies) {
    super(db);
    this.plantQueryMapper = plantQueryMapper;
  }

  protected collectionName(): string {
    return 'plants';
  }

  protected projection(): ReadProjection {
    return PLANT_PROJECTION;
  }

  protected toView(
    document: StoredPlantDocument,
    fields?: readonly PlantField[]
  ): PlantSparseView {
    return fields === undefined
      ? toPlantReadView(document)
      : toPlantSparseView(document, fields);
  }

  /** Soft-deleted plants are hidden from non-privileged readers. */
  private activeFilter(): UnknownRecord {
    return { status: { $ne: DELETED_STATUS } };
  }

  protected getCollation(): CollationOptions {
    return { locale: 'es', strength: 2 };
  }

  protected toMongoSortField(key: string): string {
    return toPlantSortField(key);
  }

  protected toMongoFilter(filter?: PlantFilter): Record<string, unknown> {
    return filter ? this.plantQueryMapper.toMongo(filter) : {};
  }

  protected override async findPage(
    options: Partial<QueryOptions<PlantFilter, PlantField>>
  ): Promise<PaginatedResult<PlantSparseView>> {
    return super.findPage({
      ...options,
      sort: withIdTieBreak(options.sort, { id: 'asc' })
    });
  }

  async findActiveById(
    id: string,
    options: ReadOptions<PlantField> = {}
  ): Promise<Nullable<PlantSparseView>> {
    return this.findOneView(
      { _id: toMongoId(id), ...this.activeFilter() },
      options
    );
  }

  /** Any status, deleted plants included. */
  async findBySlug(
    slug: string,
    options: ReadOptions<PlantField> = {}
  ): Promise<Nullable<PlantSparseView>> {
    return this.findOneView({ slug }, options);
  }

  /** Only a plant that is not deleted. */
  async findActiveBySlug(
    slug: string,
    options: ReadOptions<PlantField> = {}
  ): Promise<Nullable<PlantSparseView>> {
    return this.findOneView({ slug, ...this.activeFilter() }, options);
  }

  async findAnomalyListsByIds(
    ids: readonly string[]
  ): Promise<readonly PlantAnomalyList[]> {
    const mongoIds = [...new Set(ids)].filter(validateUuid).map(toMongoId);
    if (mongoIds.length === 0) return [];

    const filter: UnknownRecord = { _id: { $in: mongoIds } };
    const documents = await this.collection()
      .find<StoredPlantAnomalyList>(filter, {
        projection: { _id: 1, slug: 1, anomalies: 1 }
      })
      .toArray();

    return documents.map(({ _id, slug, anomalies }) => ({
      id: fromMongoId(_id),
      slug: slug ?? '',
      ...(anomalies !== undefined && anomalies.length > 0 && { anomalies })
    }));
  }

  /** Reads the collection, never the catalog cache: it guards a write. */
  async countActiveNaming(anomalySlug: string): Promise<number> {
    return this.collection().countDocuments(
      { anomalies: anomalySlug, ...this.activeFilter() },
      { collation: this.getCollation() }
    );
  }

  async findRotationTraitsByIds(
    ids: readonly string[]
  ): Promise<readonly PlantRotationTraits[]> {
    const mongoIds = [...new Set(ids)].filter(validateUuid).map(toMongoId);
    if (mongoIds.length === 0) return [];

    const filter: UnknownRecord = { _id: { $in: mongoIds } };
    const documents = await this.collection()
      .find<StoredPlantRotationTraits>(filter, {
        projection: {
          _id: 1,
          'identity.scientificName': 1,
          'identity.family': 1,
          'traits.spacingCm': 1
        }
      })
      .toArray();

    return documents.map(toRotationTraits);
  }

  async findTaxonomiesByIds(
    ids: readonly string[]
  ): Promise<readonly PlantTaxonomy[]> {
    const mongoIds = [...new Set(ids)].filter(validateUuid).map(toMongoId);
    if (mongoIds.length === 0) return [];

    const filter: UnknownRecord = {
      _id: { $in: mongoIds },
      ...this.activeFilter()
    };
    const documents = await this.collection()
      .find<StoredPlantTaxonomy>(filter, {
        projection: {
          _id: 1,
          'identity.scientificName': 1,
          'identity.family': 1
        }
      })
      .toArray();

    return documents.map(({ _id, identity }) => ({
      id: fromMongoId(_id),
      scientificName: identity.scientificName,
      ...(identity.family && { familyId: identity.family })
    }));
  }

  async findSummariesByIds(
    ids: readonly string[]
  ): Promise<readonly PlantSummary[]> {
    const mongoIds = [...new Set(ids)].filter(validateUuid).map(toMongoId);
    if (mongoIds.length === 0) return [];

    const filter: UnknownRecord = {
      _id: { $in: mongoIds },
      ...this.activeFilter()
    };
    const documents = await this.collection()
      .find<StoredPlantDocument>(filter, {
        projection: {
          _id: 1,
          slug: 1,
          'identity.name': 1,
          'identity.scientificName': 1,
          image: PRIMARY_IMAGE
        }
      })
      .toArray();

    return documents.map((doc) => ({
      id: fromMongoId(doc._id),
      slug: doc.slug ?? '',
      name: {
        primary: doc.identity.name.primary,
        ...(doc.identity.name.aliases && { aliases: doc.identity.name.aliases })
      },
      scientificName: doc.identity.scientificName,
      image: doc.image
        ? {
            url: doc.image.url,
            ...(doc.image.title && { title: doc.image.title }),
            ...(doc.image.source && { source: doc.image.source })
          }
        : null
    }));
  }

  async findNamesByIds(
    ids: readonly string[]
  ): Promise<readonly PlantCatalogNames[]> {
    const mongoIds = [...new Set(ids)].filter(validateUuid).map(toMongoId);
    if (mongoIds.length === 0) return [];

    const filter: UnknownRecord = { _id: { $in: mongoIds } };
    const documents = await this.collection()
      .find<StoredPlantDocument>(filter, {
        projection: {
          _id: 1,
          'identity.name.primary': 1,
          'identity.scientificName': 1
        }
      })
      .toArray();

    return documents.map((doc) => ({
      id: fromMongoId(doc._id),
      name: doc.identity.name.primary,
      scientificName: doc.identity.scientificName
    }));
  }
}
