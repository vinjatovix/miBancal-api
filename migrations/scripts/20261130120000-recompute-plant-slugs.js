// Recomputes every plant slug that drifted from the slug rule (older rules
// kept dots, `×`, apostrophes or a written `x`, and one plant held another
// species' slug), so the read view and the write response agree again.
// Migrations must not import application code, so this file carries its own
// copies of the slug rule (shared/domain/utils/slugify) and of the plant
// catalog cache keys (application/cache/catalogCacheKeys); its tests keep both
// equal to the application's.
import { Redis } from 'ioredis';

const PLANTS = 'plants';
const SYSTEM_USER = 'system';
const TEMPORARY_SLUG_PREFIX = 'recompute-';
const PLANT_CACHE_NAMESPACE = 'agro:v1:plants';
const CACHE_BOUND_MS = 2000;
const PLANT_CACHE_NOT_CLEARED =
  'plant cache not cleared; it may serve legacy slugs until it expires';

export const slugify = (text) =>
  text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

export const plantCacheKeys = {
  id: (uuid) => `${PLANT_CACHE_NAMESPACE}:id:${uuid}`,
  slug: (slug) => `${PLANT_CACHE_NAMESPACE}:slug:${slug}`,
  generation: `${PLANT_CACHE_NAMESPACE}:gen`
};

const toPlantId = (_id) =>
  typeof _id?.toUUID === 'function' ? _id.toUUID().toString() : String(_id);

const readPlants = (collection) =>
  collection
    .find({}, { projection: { _id: 1, slug: 1, 'identity.scientificName': 1 } })
    .toArray();

const describePlant = (document) => {
  const scientificName = document.identity?.scientificName;

  return {
    _id: document._id,
    id: toPlantId(document._id),
    scientificName,
    currentSlug: document.slug,
    targetSlug: scientificName ? slugify(scientificName) : undefined
  };
};

const hasScientificName = (plant) => plant.targetSlug !== undefined;

const isDrifted = (plant) =>
  hasScientificName(plant) && plant.currentSlug !== plant.targetSlug;

const finalSlug = (plant) => plant.targetSlug ?? plant.currentSlug;

const findCollisions = (plants) => {
  const holders = new Map();
  for (const plant of plants.filter((p) => finalSlug(p) !== undefined)) {
    const slug = finalSlug(plant);
    holders.set(slug, [...(holders.get(slug) ?? []), plant]);
  }

  return [...holders]
    .filter(([, held]) => held.length > 1)
    .map(([slug, held]) => ({ slug, plants: held }));
};

const findBlockers = (drifted) => {
  const targets = new Set(drifted.map((plant) => plant.targetSlug));

  return drifted.filter((plant) => targets.has(plant.currentSlug));
};

const planRecompute = (documents) => {
  const plants = documents.map(describePlant);
  const drifted = plants.filter(isDrifted);

  return {
    drifted,
    unchanged: plants.filter(hasScientificName).length - drifted.length,
    withoutScientificName: plants
      .filter((plant) => !hasScientificName(plant))
      .map((plant) => plant.id),
    collisions: findCollisions(plants),
    blockers: findBlockers(drifted)
  };
};

const describeHolder = (plant) =>
  `${plant.id} (scientific name: ${plant.scientificName ?? 'none'}, stored slug: ${plant.currentSlug ?? 'none'})`;

const describeCollision = ({ slug, plants }) =>
  `"${slug}" for ${plants.map(describeHolder).join(', ')}`;

const assertNoCollisions = (collisions) => {
  if (collisions.length === 0) return;
  throw new Error(
    `Cannot recompute plant slugs, several plants would share a slug: ${collisions
      .map(describeCollision)
      .join('; ')}`
  );
};

const temporarySlug = (plant) => `${TEMPORARY_SLUG_PREFIX}${plant.id}`;

const slugGuard = (slug) => (slug === undefined ? { $exists: false } : slug);

const releaseOperation = (plant) => ({
  updateOne: {
    filter: { _id: plant._id, slug: plant.currentSlug },
    update: { $set: { slug: temporarySlug(plant) } }
  }
});

const assignOperation = (plant, slugBeforeAssign, now) => ({
  updateOne: {
    filter: { _id: plant._id, slug: slugGuard(slugBeforeAssign) },
    update: {
      $set: {
        slug: plant.targetSlug,
        'metadata.updatedAt': now,
        'metadata.updatedBy': SYSTEM_USER
      },
      $inc: { version: 1 }
    }
  }
});

const bulkUpdate = async (collection, operations) => {
  if (operations.length === 0) return 0;
  const result = await collection.bulkWrite(operations, { ordered: true });

  return result?.matchedCount ?? 0;
};

const findNotMatched = async (collection, drifted) => {
  const storedSlugs = new Map(
    (await readPlants(collection)).map((document) => [
      toPlantId(document._id),
      document.slug
    ])
  );

  return drifted
    .filter((plant) => storedSlugs.get(plant.id) !== plant.targetSlug)
    .map((plant) => plant.id);
};

const writeTargetSlugs = async (collection, { drifted, blockers }) => {
  const released = new Set(blockers.map((plant) => plant.id));
  const slugBeforeAssign = (plant) =>
    released.has(plant.id) ? temporarySlug(plant) : plant.currentSlug;
  const now = new Date();

  const matched =
    (await bulkUpdate(collection, blockers.map(releaseOperation))) +
    (await bulkUpdate(
      collection,
      drifted.map((plant) =>
        assignOperation(plant, slugBeforeAssign(plant), now)
      )
    ));

  return matched === blockers.length + drifted.length
    ? []
    : findNotMatched(collection, drifted);
};

const cacheKeysOf = (plant) => [
  plantCacheKeys.id(plant.id),
  ...(plant.currentSlug === undefined
    ? []
    : [plantCacheKeys.slug(plant.currentSlug)]),
  plantCacheKeys.slug(plant.targetSlug)
];

const clearPlantCache = async (cache, recomputed, log) => {
  try {
    await Promise.all(
      recomputed.flatMap(cacheKeysOf).map((key) => cache.del(key))
    );
    await cache.incr(plantCacheKeys.generation);

    return true;
  } catch (error) {
    log.warn(PLANT_CACHE_NOT_CLEARED, error);

    return false;
  }
};

const closeQuietly = async (cache) => {
  try {
    await cache?.close();
  } catch {
    // Closing is best effort: the slugs are already written.
  }
};

const report = (summary, log) => {
  log.info(
    `Plant slugs recomputed: ${summary.recomputed}, unchanged: ${summary.unchanged}, ` +
      `not matched: ${summary.notMatched.length}, without scientific name: ${summary.withoutScientificName.length}, ` +
      `plant cache cleared: ${summary.cacheCleared}`
  );
  if (summary.withoutScientificName.length > 0) {
    log.info(
      `Plants without scientific name keep their slug: ${summary.withoutScientificName.join(', ')}`
    );
  }
  if (summary.notMatched.length > 0) {
    log.info(
      `Plants changed during the recompute, left as they are: ${summary.notMatched.join(', ')}`
    );
  }
};

export const recomputePlantSlugs = async (db, { cache, log }) => {
  try {
    const collection = db.collection(PLANTS);
    const plan = planRecompute(await readPlants(collection));
    assertNoCollisions(plan.collisions);

    const notMatched =
      plan.drifted.length === 0 ? [] : await writeTargetSlugs(collection, plan);
    const recomputed = plan.drifted.filter(
      (plant) => !notMatched.includes(plant.id)
    );
    const cacheCleared =
      cache !== undefined && recomputed.length > 0
        ? await clearPlantCache(cache, recomputed, log)
        : false;

    const summary = {
      recomputed: recomputed.length,
      unchanged: plan.unchanged,
      withoutScientificName: plan.withoutScientificName,
      notMatched,
      cacheCleared
    };
    report(summary, log);

    return summary;
  } finally {
    await closeQuietly(cache);
  }
};

const isCacheConfigured = (env) =>
  env.CACHE_ENABLED !== 'false' && Boolean(env.REDIS_URL);

const createRedisClient = (url) =>
  new Redis(url, {
    // Railway's private network is IPv6-only; family 0 resolves either stack.
    family: 0,
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    retryStrategy: () => null,
    connectTimeout: CACHE_BOUND_MS,
    commandTimeout: CACHE_BOUND_MS
  });

const asPlantCache = (client) => ({
  del: (key) => client.del(key),
  incr: (key) => client.incr(key),
  close: async () => {
    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
  }
});

export const openPlantCache = async (
  env,
  log,
  createClient = createRedisClient
) => {
  if (!isCacheConfigured(env)) return undefined;

  const client = createClient(env.REDIS_URL);
  // Failures surface through the rejected commands; the listener only keeps
  // ioredis from printing them as unhandled error events.
  client.on('error', () => undefined);
  try {
    await client.connect();

    return asPlantCache(client);
  } catch (error) {
    log.warn(PLANT_CACHE_NOT_CLEARED, error);
    client.disconnect();

    return undefined;
  }
};

export const up = async (db) => {
  await recomputePlantSlugs(db, {
    cache: await openPlantCache(process.env, console),
    log: console
  });
};

export const down = async () => {
  console.info(
    'Plant slugs are not restored: the legacy slugs break the slug derivation rule and the read-view parity'
  );
};
