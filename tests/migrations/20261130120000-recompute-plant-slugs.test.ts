import { Binary } from 'mongodb';

import type {
  MigrationDb,
  MigrationDocument,
  MigrationUpdateOperation,
  RedisClientLike,
  SlugRecomputeCache,
  SlugRecomputeLog,
  SlugRecomputeSummary
} from '../../migrations/scripts/20261130120000-recompute-plant-slugs.js';
import {
  down,
  openPlantCache,
  plantCacheKeys,
  recomputePlantSlugs,
  slugify,
  up
} from '../../migrations/scripts/20261130120000-recompute-plant-slugs.js';
import {
  catalogIdKey,
  catalogNamespace,
  catalogSlugKey
} from '../../src/Contexts/shared/application/cache/index.js';
import { slugify as applicationSlugify } from '../../src/shared/domain/utils/slugify.js';

jest.mock('ioredis', () => ({ Redis: jest.fn() }));

type PlantId = string | Binary;

type FakePlant = {
  _id: PlantId;
  slug?: string;
  identity: { scientificName?: string; name: { primary: string } };
  deletedAt: Date | null;
  version: number;
  metadata: { updatedAt: Date; updatedBy: string };
};

type FakePlantSpec = {
  id: PlantId;
  scientificName?: string;
  slug?: string;
  deletedAt?: Date;
  version?: number;
};

type RecordedWrite = { id: string; slug: string | undefined };

type FakeDbOptions = { beforeWrite?: (stored: FakePlant[]) => void };

const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

const fakePlant = ({
  id,
  scientificName,
  slug,
  deletedAt,
  version = 3
}: FakePlantSpec): FakePlant => ({
  _id: id,
  ...(slug === undefined ? {} : { slug }),
  identity: {
    name: { primary: 'Test plant' },
    ...(scientificName === undefined ? {} : { scientificName })
  },
  deletedAt: deletedAt ?? null,
  version,
  metadata: { updatedAt: CREATED_AT, updatedBy: 'seed' }
});

const idOf = (id: PlantId): string =>
  typeof id === 'string' ? id : id.toUUID().toString();

const clone = (plant: FakePlant): FakePlant => ({
  ...plant,
  identity: { ...plant.identity },
  metadata: { ...plant.metadata }
});

const matchesSlug = (plant: FakePlant, condition: unknown): boolean => {
  if (typeof condition === 'object' && condition !== null) {
    const exists = (condition as { $exists: boolean }).$exists;

    return (plant.slug !== undefined) === exists;
  }

  return plant.slug === condition;
};

// The migration writes with `{ _id, slug }`: honouring the whole filter makes
// a dropped slug guard visible (the write would land on a changed plant).
const matchesFilter = (
  plant: FakePlant,
  filter: Record<string, unknown>
): boolean =>
  idOf(plant._id) === idOf(filter._id as PlantId) &&
  (!('slug' in filter) || matchesSlug(plant, filter.slug));

// The fake rejects any write it does not model, so a migration that touched
// another field fails here instead of being silently dropped.
const unexpectedWrite = (what: string): Error =>
  new Error(`the migration writes an unexpected ${what}`);

const SETTERS: Record<string, (plant: FakePlant, value: unknown) => void> = {
  slug: (plant, value) => {
    plant.slug = value as string;
  },
  'metadata.updatedAt': (plant, value) => {
    plant.metadata.updatedAt = value as Date;
  },
  'metadata.updatedBy': (plant, value) => {
    plant.metadata.updatedBy = value as string;
  }
};

const UPDATE_OPERATORS = new Set(['$set', '$inc']);

const assertKnownOperators = (update: Record<string, unknown>): void => {
  const unknown = Object.keys(update).find((op) => !UPDATE_OPERATORS.has(op));
  if (unknown !== undefined) throw unexpectedWrite(`operator ${unknown}`);
};

const applySet = (plant: FakePlant, $set: Record<string, unknown>): void => {
  for (const [path, value] of Object.entries($set)) {
    const set = SETTERS[path];
    if (set === undefined) throw unexpectedWrite(`field ${path}`);
    set(plant, value);
  }
};

const applyInc = (plant: FakePlant, $inc: Record<string, number>): void => {
  for (const [path, by] of Object.entries($inc)) {
    if (path !== 'version') throw unexpectedWrite(`increment of ${path}`);
    plant.version += by;
  }
};

// Mimics `plants_slug_unique`: a write that would give a slug already held by
// another plant is rejected, so a wrong write order is caught.
const assertSlugIsFree = (stored: FakePlant[], plant: FakePlant): void => {
  const holder = stored.find(
    (other) => other !== plant && other.slug === plant.slug
  );
  if (holder) {
    throw new Error(`E11000 duplicate key plants_slug_unique ${plant.slug}`);
  }
};

const buildFakeDb = (plants: FakePlant[], options: FakeDbOptions = {}) => {
  const stored = plants.map(clone);
  const writes: RecordedWrite[] = [];

  const applyOperation = ({
    updateOne: { filter, update }
  }: MigrationUpdateOperation): number => {
    const plant = stored.find((candidate) => matchesFilter(candidate, filter));
    if (!plant) return 0;
    const updated = clone(plant);
    assertKnownOperators(update);
    applySet(updated, (update.$set ?? {}) as Record<string, unknown>);
    applyInc(updated, (update.$inc ?? {}) as Record<string, number>);
    assertSlugIsFree(stored, updated);
    Object.assign(plant, updated);
    writes.push({ id: idOf(plant._id), slug: plant.slug });

    return 1;
  };

  const collection = {
    find: () => ({
      toArray: () =>
        Promise.resolve(stored.map(clone) as unknown as MigrationDocument[])
    }),
    bulkWrite: (operations: MigrationUpdateOperation[]) => {
      options.beforeWrite?.(stored);
      let matchedCount = 0;
      for (const operation of operations) {
        matchedCount += applyOperation(operation);
      }

      return Promise.resolve({ matchedCount });
    }
  };
  const db: MigrationDb = { collection: () => collection };

  return { db, stored, writes };
};

const recordingLog = () => {
  const infos: string[] = [];
  const warnings: string[] = [];
  const log: SlugRecomputeLog = {
    info: (message) => {
      infos.push(message);
    },
    warn: (message, error) => {
      const detail =
        error instanceof Error ? error.message : JSON.stringify(error);
      warnings.push([message, detail].join(' '));
    }
  };

  return { log, infos, warnings };
};

const recordingCache = (failing = false) => {
  const deleted: string[] = [];
  const incremented: string[] = [];
  const closed: number[] = [];
  const outcome = <T>(value: T): Promise<T> =>
    failing
      ? Promise.reject(new Error('cache backend unavailable'))
      : Promise.resolve(value);
  const cache: SlugRecomputeCache = {
    del: (key) => {
      deleted.push(key);

      return outcome(1);
    },
    incr: (key) => {
      incremented.push(key);

      return outcome(1);
    },
    close: () => {
      closed.push(1);

      return Promise.resolve();
    }
  };

  return { cache, deleted, incremented, closed };
};

const silentRun = (
  db: MigrationDb,
  cache?: SlugRecomputeCache
): Promise<SlugRecomputeSummary> =>
  recomputePlantSlugs(db, { cache, log: recordingLog().log });

const storedPlant = (stored: FakePlant[], id: string): FakePlant | undefined =>
  stored.find((plant) => idOf(plant._id) === id);

const rejectionOf = async (promise: Promise<unknown>): Promise<Error> => {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected the promise to reject');
};

const restoreEnv = (name: string, value: string | undefined): void => {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
};

const uuidBinary = (uuid: string): Binary =>
  new Binary(Buffer.from(uuid.replaceAll('-', ''), 'hex'), Binary.SUBTYPE_UUID);

const BROCCOLI = {
  id: 'broccoli',
  scientificName: 'Brassica oleracea var. italica',
  slug: 'brassica-oleracea-var.-italica'
};
const GOATGRASS = {
  id: '365c280e-a91e-4df7-9318-d8d954fc0538',
  scientificName: 'Aegilops tauschii',
  slug: 'portulaca-oleracea'
};

describe('slug rule of the recompute migration', () => {
  it.each([
    'Brassica oleracea var. italica',
    'Brassica rapa subsp. pekinensis',
    'Aechmea spp.',
    'Citrus × limonia',
    '× Citrofortunella microcarpa',
    'Fragaria x ananassa',
    "Crocosmia 'Lucifer'",
    'Rosa sp.. hybrid',
    'Solanum pimpinellifólium',
    '  Allium   cepa  ',
    'LACTUCA SATIVA',
    '-Dashed - name-'
  ])('derives the same slug as the application for %p', (scientificName) => {
    expect(slugify(scientificName)).toBe(applicationSlugify(scientificName));
  });
});

describe('plant cache keys of the recompute migration', () => {
  const uuid = '365c280e-a91e-4df7-9318-d8d954fc0538';

  it('builds the same plant id key as the application', () => {
    expect(plantCacheKeys.id(uuid)).toBe(catalogIdKey('plants', uuid));
  });

  it('builds the same plant slug key as the application', () => {
    expect(plantCacheKeys.slug('citrus-limonia')).toBe(
      catalogSlugKey('plants', 'citrus-limonia')
    );
  });

  it('builds the same plant generation key as the shared cache', () => {
    expect(plantCacheKeys.generation).toBe(`${catalogNamespace('plants')}:gen`);
  });
});

describe('recomputing legacy plant slugs', () => {
  it('gives a plant with a legacy slug its derived slug and records the change', async () => {
    const { db, stored } = buildFakeDb([fakePlant(BROCCOLI)]);
    const startedAt = new Date();

    await silentRun(db);

    const plant = storedPlant(stored, BROCCOLI.id);
    expect(plant?.slug).toBe('brassica-oleracea-var-italica');
    expect(plant?.version).toBe(4);
    expect(plant?.metadata.updatedBy).toBe('system');
    expect(plant?.metadata.updatedAt.getTime()).toBeGreaterThanOrEqual(
      startedAt.getTime()
    );
  });

  it('recomputes a soft-deleted plant too', async () => {
    const { db, stored } = buildFakeDb([
      fakePlant({ ...BROCCOLI, deletedAt: CREATED_AT })
    ]);

    await silentRun(db);

    expect(storedPlant(stored, BROCCOLI.id)?.slug).toBe(
      'brassica-oleracea-var-italica'
    );
  });

  it('does not write a plant whose slug already matches its scientific name', async () => {
    const { db, stored, writes } = buildFakeDb([
      fakePlant({
        id: 'lettuce',
        scientificName: 'Lactuca sativa',
        slug: 'lactuca-sativa'
      })
    ]);

    const summary = await silentRun(db);

    expect(writes).toHaveLength(0);
    expect(storedPlant(stored, 'lettuce')?.version).toBe(3);
    expect(summary.unchanged).toBe(1);
  });

  it('gives a plant without a stored slug its derived slug', async () => {
    const { db, stored } = buildFakeDb([
      fakePlant({ id: 'lemon', scientificName: 'Citrus × limonia' })
    ]);

    await silentRun(db);

    expect(storedPlant(stored, 'lemon')?.slug).toBe('citrus-limonia');
  });

  it('gives the goatgrass its own slug and keeps its scientific name', async () => {
    const { db, stored } = buildFakeDb([fakePlant(GOATGRASS)]);

    await silentRun(db);

    const plant = storedPlant(stored, GOATGRASS.id);
    expect(plant?.slug).toBe('aegilops-tauschii');
    expect(plant?.identity.scientificName).toBe('Aegilops tauschii');
  });

  it('writes nothing on a second run', async () => {
    const { db, writes } = buildFakeDb([
      fakePlant(BROCCOLI),
      fakePlant(GOATGRASS)
    ]);
    await silentRun(db);
    const writesOfFirstRun = writes.length;

    const summary = await silentRun(db);

    expect(writes).toHaveLength(writesOfFirstRun);
    expect(summary.recomputed).toBe(0);
  });

  it('keeps the slug of a plant without scientific name and reports it', async () => {
    const { db, stored } = buildFakeDb([
      fakePlant({ id: 'nameless', slug: 'nameless-plant' })
    ]);
    const { log, infos } = recordingLog();

    const summary = await recomputePlantSlugs(db, { cache: undefined, log });

    expect(storedPlant(stored, 'nameless')?.slug).toBe('nameless-plant');
    expect(summary.withoutScientificName).toEqual(['nameless']);
    expect(infos).toContainEqual(expect.stringContaining('nameless'));
  });

  it('reports how many plants were recomputed and how many were already right', async () => {
    const { db } = buildFakeDb([
      fakePlant(BROCCOLI),
      fakePlant(GOATGRASS),
      fakePlant({
        id: 'lettuce',
        scientificName: 'Lactuca sativa',
        slug: 'lactuca-sativa'
      })
    ]);
    const { log, infos } = recordingLog();

    const summary = await recomputePlantSlugs(db, { cache: undefined, log });

    expect(summary).toEqual({
      recomputed: 2,
      unchanged: 1,
      withoutScientificName: [],
      notMatched: [],
      cacheCleared: false
    });
    expect(infos).toHaveLength(1);
  });
});

describe('refusing slug collisions', () => {
  it('rejects before any write when two plants would share a slug', async () => {
    const { db, writes } = buildFakeDb([
      fakePlant({
        id: 'lemon-hybrid',
        scientificName: 'Citrus × limonia',
        slug: 'citrus-×-limonia'
      }),
      fakePlant({
        id: 'lemon-plain',
        scientificName: 'Citrus limonia',
        slug: 'citrus-limonia-legacy'
      })
    ]);

    const error = await rejectionOf(silentRun(db));

    expect(writes).toHaveLength(0);
    expect(error.message).toEqual(expect.stringContaining('citrus-limonia'));
    expect(error.message).toEqual(expect.stringContaining('lemon-hybrid'));
    expect(error.message).toEqual(expect.stringContaining('lemon-plain'));
  });

  it('rejects before any write when the derived slug is held by a plant that keeps its slug', async () => {
    const { db, writes } = buildFakeDb([
      fakePlant({
        id: 'lemon-hybrid',
        scientificName: 'Citrus × limonia',
        slug: 'citrus-×-limonia'
      }),
      fakePlant({ id: 'nameless', slug: 'citrus-limonia' })
    ]);

    const error = await rejectionOf(silentRun(db));

    expect(writes).toHaveLength(0);
    expect(error.message).toEqual(expect.stringContaining('lemon-hybrid'));
    expect(error.message).toEqual(expect.stringContaining('nameless'));
  });
});

describe('writing under the unique slug index', () => {
  const swapPair = () => [
    fakePlant({
      id: 'plant-a',
      scientificName: 'Allium cepa',
      slug: 'allium-sativum'
    }),
    fakePlant({
      id: 'plant-b',
      scientificName: 'Allium sativum',
      slug: 'allium-cepa'
    })
  ];

  it('swaps the slugs of two plants that hold each other’s slug', async () => {
    const { db, stored, writes } = buildFakeDb(swapPair());

    await silentRun(db);

    expect(storedPlant(stored, 'plant-a')?.slug).toBe('allium-cepa');
    expect(storedPlant(stored, 'plant-b')?.slug).toBe('allium-sativum');
    expect(writes).toContainEqual({ id: 'plant-a', slug: 'recompute-plant-a' });
  });

  it('bumps the version of a swapped plant only once', async () => {
    const { db, stored } = buildFakeDb(swapPair());

    await silentRun(db);

    expect(storedPlant(stored, 'plant-a')?.version).toBe(4);
  });

  it('finishes a plant left with a temporary slug by an interrupted run', async () => {
    const { db, stored } = buildFakeDb([
      fakePlant({
        id: 'plant-a',
        scientificName: 'Allium cepa',
        slug: 'recompute-plant-a'
      })
    ]);

    await silentRun(db);

    expect(storedPlant(stored, 'plant-a')?.slug).toBe('allium-cepa');
  });

  it('leaves a plant changed after it was read and reports it as not matched', async () => {
    const { db, stored } = buildFakeDb([fakePlant(BROCCOLI)], {
      beforeWrite: (plants) => {
        const plant = plants[0];
        if (plant) plant.slug = 'edited-concurrently';
      }
    });

    const summary = await silentRun(db);

    expect(storedPlant(stored, BROCCOLI.id)?.slug).toBe('edited-concurrently');
    expect(summary.notMatched).toEqual([BROCCOLI.id]);
    expect(summary.recomputed).toBe(0);
  });

  it('reports a plant stored with a UUID binary id by its UUID', async () => {
    const { db } = buildFakeDb([
      fakePlant({
        id: 'nameless',
        slug: 'nameless-plant'
      }),
      fakePlant({ ...GOATGRASS, id: uuidBinary(GOATGRASS.id) }),
      fakePlant({
        id: uuidBinary('0f9a4f3c-1111-4d2e-8f00-000000000001'),
        slug: 'other-nameless-plant'
      })
    ]);

    const summary = await silentRun(db);

    expect(summary.withoutScientificName).toEqual([
      'nameless',
      '0f9a4f3c-1111-4d2e-8f00-000000000001'
    ]);
    expect(summary.recomputed).toBe(1);
  });
});

describe('clearing the plant cache after the recompute', () => {
  it('deletes the id, old slug and new slug keys of each recomputed plant and retires the plant lists once', async () => {
    const { db } = buildFakeDb([
      fakePlant(BROCCOLI),
      fakePlant({ id: 'lemon', scientificName: 'Citrus × limonia' })
    ]);
    const { cache, deleted, incremented } = recordingCache();

    const summary = await silentRun(db, cache);

    expect(deleted).toEqual(
      expect.arrayContaining([
        plantCacheKeys.id(BROCCOLI.id),
        plantCacheKeys.slug(BROCCOLI.slug),
        plantCacheKeys.slug('brassica-oleracea-var-italica'),
        plantCacheKeys.id('lemon'),
        plantCacheKeys.slug('citrus-limonia')
      ])
    );
    expect(deleted).toHaveLength(5);
    expect(incremented).toEqual([plantCacheKeys.generation]);
    expect(summary.cacheCleared).toBe(true);
  });

  it('does not contact the cache when nothing was recomputed', async () => {
    const { db } = buildFakeDb([
      fakePlant({
        id: 'lettuce',
        scientificName: 'Lactuca sativa',
        slug: 'lactuca-sativa'
      })
    ]);
    const { cache, deleted, incremented, closed } = recordingCache();

    const summary = await silentRun(db, cache);

    expect(deleted).toHaveLength(0);
    expect(incremented).toHaveLength(0);
    expect(closed).toHaveLength(1);
    expect(summary.cacheCleared).toBe(false);
  });

  it('reports the cache as not cleared when there is no cache', async () => {
    const { db } = buildFakeDb([fakePlant(BROCCOLI)]);

    const summary = await silentRun(db);

    expect(summary.cacheCleared).toBe(false);
  });

  it('keeps the new slugs and warns once when the cache fails', async () => {
    const { db, stored } = buildFakeDb([fakePlant(BROCCOLI)]);
    const { cache, closed } = recordingCache(true);
    const { log, warnings } = recordingLog();

    const summary = await recomputePlantSlugs(db, { cache, log });

    expect(summary.cacheCleared).toBe(false);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toEqual(expect.stringContaining('plant cache'));
    expect(storedPlant(stored, BROCCOLI.id)?.slug).toBe(
      'brassica-oleracea-var-italica'
    );
    expect(closed).toHaveLength(1);
  });

  it('closes the cache when the run is refused', async () => {
    const { db } = buildFakeDb([
      fakePlant({ id: 'lemon-a', scientificName: 'Citrus × limonia' }),
      fakePlant({ id: 'lemon-b', scientificName: 'Citrus limonia' })
    ]);
    const { cache, closed } = recordingCache();

    await rejectionOf(silentRun(db, cache));

    expect(closed).toHaveLength(1);
  });
});

describe('opening the plant cache from the environment', () => {
  const fakeRedisClient = (connects = true) => {
    const client = {
      connect: jest.fn(() =>
        connects
          ? Promise.resolve()
          : Promise.reject(new Error('connection refused'))
      ),
      del: jest.fn(() => Promise.resolve(1)),
      incr: jest.fn(() => Promise.resolve(1)),
      quit: jest.fn(() => Promise.resolve('OK')),
      disconnect: jest.fn(),
      on: jest.fn()
    };
    const createClient = jest.fn((): RedisClientLike => client);

    return { client, createClient };
  };

  it('opens no cache when caching is disabled', async () => {
    const { createClient } = fakeRedisClient();

    const cache = await openPlantCache(
      { CACHE_ENABLED: 'false', REDIS_URL: 'redis://cache:6379' },
      recordingLog().log,
      createClient
    );

    expect(cache).toBeUndefined();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('opens no cache when no Redis address is configured', async () => {
    const { createClient } = fakeRedisClient();

    const cache = await openPlantCache(
      { REDIS_URL: '' },
      recordingLog().log,
      createClient
    );

    expect(cache).toBeUndefined();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('warns once and opens no cache when Redis does not answer', async () => {
    const { client, createClient } = fakeRedisClient(false);
    const { log, warnings } = recordingLog();

    const cache = await openPlantCache(
      { REDIS_URL: 'redis://cache:6379' },
      log,
      createClient
    );

    expect(cache).toBeUndefined();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toEqual(expect.stringContaining('plant cache'));
    expect(client.disconnect).toHaveBeenCalledTimes(1);
  });

  it('never writes the Redis address to the log', async () => {
    const { createClient } = fakeRedisClient(false);
    const { log, warnings, infos } = recordingLog();

    await openPlantCache(
      { REDIS_URL: 'redis://secret@cache:6379' },
      log,
      createClient
    );

    expect([...warnings, ...infos].join(' ')).not.toContain('secret');
  });

  it('opens a cache that deletes, increments and quits through Redis', async () => {
    const { client, createClient } = fakeRedisClient();

    const cache = await openPlantCache(
      { REDIS_URL: 'redis://cache:6379' },
      recordingLog().log,
      createClient
    );
    await cache?.del('agro:v1:plants:id:x');
    await cache?.incr('agro:v1:plants:gen');
    await cache?.close();

    expect(createClient).toHaveBeenCalledWith('redis://cache:6379');
    expect(client.del).toHaveBeenCalledWith('agro:v1:plants:id:x');
    expect(client.incr).toHaveBeenCalledWith('agro:v1:plants:gen');
    expect(client.quit).toHaveBeenCalledTimes(1);
  });

  it('disconnects when quitting Redis fails', async () => {
    const { client, createClient } = fakeRedisClient();
    client.quit.mockRejectedValueOnce(new Error('connection lost'));

    const cache = await openPlantCache(
      { REDIS_URL: 'redis://cache:6379' },
      recordingLog().log,
      createClient
    );
    await cache?.close();

    expect(client.disconnect).toHaveBeenCalledTimes(1);
  });
});

describe('migration entry points', () => {
  let info: jest.SpyInstance;

  beforeEach(() => {
    info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  afterEach(() => {
    info.mockRestore();
  });

  it('runs the recompute without a cache client when caching is disabled', async () => {
    const previous = process.env.CACHE_ENABLED;
    process.env.CACHE_ENABLED = 'false';
    const { db, stored } = buildFakeDb([fakePlant(BROCCOLI)]);
    const { Redis } = jest.requireMock<{ Redis: jest.Mock }>('ioredis');

    try {
      await up(db);
    } finally {
      restoreEnv('CACHE_ENABLED', previous);
    }

    expect(storedPlant(stored, BROCCOLI.id)?.slug).toBe(
      'brassica-oleracea-var-italica'
    );
    expect(Redis).not.toHaveBeenCalled();
  });

  it('does not restore the legacy slugs on rollback and says why', async () => {
    const { db, writes } = buildFakeDb([
      fakePlant({ ...BROCCOLI, slug: 'brassica-oleracea-var-italica' })
    ]);

    await down(db);

    expect(writes).toHaveLength(0);
    expect(info).toHaveBeenCalledWith(expect.stringContaining('slug'));
  });
});
