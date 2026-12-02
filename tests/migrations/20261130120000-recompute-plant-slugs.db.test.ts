import type { Collection, Db } from 'mongodb';

import {
  up as createPlantSlugUniqueIndex,
  down as dropPlantSlugUniqueIndex
} from '../../migrations/scripts/20261031140000-plant-slug-unique.js';
import {
  recomputePlantSlugs,
  type SlugRecomputeCache,
  type SlugRecomputeLog
} from '../../migrations/scripts/20261130120000-recompute-plant-slugs.js';
import type { MongoPlantDocument } from '../../src/Contexts/Agro/Plants/infrastructure/persistence/types/MongoPlantDocument.js';
import { plantPersistenceMapper } from '../../src/Contexts/Agro/Plants/mappers/index.js';
import { PlantFactory } from '../Contexts/Agro/Plants/domain/mothers/PlantFactory.js';
import { PlantIdentityBuilder } from '../Contexts/Agro/Plants/domain/mothers/PlantIdentityBuilder.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../shared/infrastructure/persistence/mongo/dbTestContext.js';

type SeededPlant = { scientificName: string; slug: string; deleted?: boolean };

const silentLog: SlugRecomputeLog = {
  info: () => undefined,
  warn: () => undefined
};

const recordingCache = () => {
  const deleted: string[] = [];
  const cache: SlugRecomputeCache = {
    del: (key) => {
      deleted.push(key);

      return Promise.resolve(1);
    },
    incr: () => Promise.resolve(1),
    close: () => Promise.resolve()
  };

  return { cache, deleted };
};

const storedPlant = ({
  scientificName,
  slug,
  deleted = false
}: SeededPlant): MongoPlantDocument => {
  const plant = PlantFactory.random({
    identity: PlantIdentityBuilder.named('Test plant', scientificName)
  });
  if (deleted) plant.markAsDeleted('test-user');

  return { ...plantPersistenceMapper.toMongoDocument(plant), slug };
};

const LEGACY_DOTTED = {
  scientificName: 'Brassica oleracea var. italica',
  slug: 'brassica-oleracea-var.-italica'
};
const LEGACY_HYBRID = {
  scientificName: 'Citrus × limonia',
  slug: 'citrus-×-limonia'
};
const CORRECT = { scientificName: 'Lactuca sativa', slug: 'lactuca-sativa' };
const SOFT_DELETED_LEGACY = {
  scientificName: 'Aechmea spp.',
  slug: 'aechmea-spp.',
  deleted: true
};
const SWAP_A = { scientificName: 'Allium cepa', slug: 'allium-sativum' };
const SWAP_B = { scientificName: 'Allium sativum', slug: 'allium-cepa' };

describe('recomputing legacy plant slugs on MongoDB (db)', () => {
  let context: DbTestContext;
  let db: Db;
  let plants: Collection<MongoPlantDocument>;

  const slugsBy = async (): Promise<Map<string, string | undefined>> => {
    const documents = await plants.find({}).toArray();

    return new Map(
      documents.map((document) => [
        document.identity.scientificName,
        document.slug
      ])
    );
  };

  const versionsBy = async (): Promise<Map<string, number | undefined>> => {
    const documents = await plants.find({}).toArray();

    return new Map(
      documents.map((document) => [
        document.identity.scientificName,
        document.version
      ])
    );
  };

  beforeAll(async () => {
    context = await createDbTestContext();
    db = context.db;
    plants = db.collection<MongoPlantDocument>('plants');
    await createPlantSlugUniqueIndex(db);
  });

  // The test database is shared by every db suite, which seed plants without a
  // slug; a unique slug index left behind would make them collide.
  afterAll(async () => {
    await dropPlantSlugUniqueIndex(db);
    await context.close();
  });

  beforeEach(async () => {
    await plants.deleteMany({});
  });

  it('stores the derived slug of every drifted plant, swap pair included, and bumps each version once', async () => {
    const seeded = [
      LEGACY_DOTTED,
      LEGACY_HYBRID,
      CORRECT,
      SOFT_DELETED_LEGACY,
      SWAP_A,
      SWAP_B
    ].map(storedPlant);
    await plants.insertMany(seeded);
    const versionsBefore = await versionsBy();

    const summary = await recomputePlantSlugs(db, {
      cache: recordingCache().cache,
      log: silentLog
    });

    const slugs = await slugsBy();
    expect(slugs.get(LEGACY_DOTTED.scientificName)).toBe(
      'brassica-oleracea-var-italica'
    );
    expect(slugs.get(LEGACY_HYBRID.scientificName)).toBe('citrus-limonia');
    expect(slugs.get(SOFT_DELETED_LEGACY.scientificName)).toBe('aechmea-spp');
    expect(slugs.get(SWAP_A.scientificName)).toBe('allium-cepa');
    expect(slugs.get(SWAP_B.scientificName)).toBe('allium-sativum');
    expect(slugs.get(CORRECT.scientificName)).toBe('lactuca-sativa');

    const versionsAfter = await versionsBy();
    for (const plant of seeded) {
      const name = plant.identity.scientificName;
      const bump = name === CORRECT.scientificName ? 0 : 1;
      expect(versionsAfter.get(name)).toBe(
        (versionsBefore.get(name) ?? 0) + bump
      );
    }
    expect(summary.recomputed).toBe(5);
    expect(summary.unchanged).toBe(1);
  });

  it('changes nothing but the slug, version and update metadata of a recomputed plant', async () => {
    const seeded = storedPlant(LEGACY_DOTTED);
    await plants.insertOne(seeded);

    await recomputePlantSlugs(db, { cache: undefined, log: silentLog });

    const recomputed = await plants.findOne({ _id: seeded._id });
    const unchangedPart = (document: MongoPlantDocument | null) => {
      const {
        slug: _slug,
        version: _version,
        metadata,
        ...rest
      } = document ?? seeded;
      const { updatedAt: _at, updatedBy: _by, ...createdMetadata } = metadata;

      return { ...rest, metadata: createdMetadata };
    };
    expect(recomputed).not.toBeNull();
    expect(unchangedPart(recomputed)).toEqual(unchangedPart(seeded));
  });

  it('writes nothing on a second run', async () => {
    await plants.insertMany([LEGACY_DOTTED, SWAP_A, SWAP_B].map(storedPlant));
    await recomputePlantSlugs(db, { cache: undefined, log: silentLog });
    const versionsAfterFirstRun = await versionsBy();
    const { cache, deleted } = recordingCache();

    const summary = await recomputePlantSlugs(db, { cache, log: silentLog });

    expect(summary.recomputed).toBe(0);
    expect(await versionsBy()).toEqual(versionsAfterFirstRun);
    expect(deleted).toHaveLength(0);
  });

  it('refuses a run that would give two plants the same slug and keeps every stored slug', async () => {
    await plants.insertMany(
      [
        LEGACY_HYBRID,
        { scientificName: 'Citrus limonia', slug: 'citrus-limonia-legacy' },
        LEGACY_DOTTED
      ].map(storedPlant)
    );
    const slugsBefore = await slugsBy();

    await expect(
      recomputePlantSlugs(db, { cache: undefined, log: silentLog })
    ).rejects.toThrow('citrus-limonia');

    expect(await slugsBy()).toEqual(slugsBefore);
  });
});
