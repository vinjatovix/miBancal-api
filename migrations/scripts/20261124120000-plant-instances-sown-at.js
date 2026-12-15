const COLLECTION_NAME = 'plant_instances';

const PLANTED_INDEX_NAME = 'plant_instances_user_planted_idx';
const SOWN_INDEX_NAME = 'plant_instances_user_sown_idx';

const SOWN_INDEXES = [
  {
    key: { userId: 1, instanceStatus: 1, sownAt: -1, _id: -1 },
    name: SOWN_INDEX_NAME
  },
  {
    key: { userId: 1, bedId: 1, instanceStatus: 1, sownAt: -1, _id: -1 },
    name: 'plant_instances_user_bed_idx'
  },
  {
    key: { userId: 1, plantId: 1, instanceStatus: 1, sownAt: -1, _id: -1 },
    name: 'plant_instances_user_plant_idx'
  },
  {
    key: { bedId: 1, userId: 1, instanceStatus: 1, sownAt: 1, _id: 1 },
    name: 'plant_instances_bed_active_idx'
  }
];

const PLANTED_INDEXES = [
  {
    key: { userId: 1, instanceStatus: 1, plantedAt: -1, _id: -1 },
    name: PLANTED_INDEX_NAME
  },
  {
    key: { userId: 1, bedId: 1, instanceStatus: 1, plantedAt: -1, _id: -1 },
    name: 'plant_instances_user_bed_idx'
  },
  {
    key: { userId: 1, plantId: 1, instanceStatus: 1, plantedAt: -1, _id: -1 },
    name: 'plant_instances_user_plant_idx'
  },
  {
    key: { bedId: 1, userId: 1, instanceStatus: 1, plantedAt: 1, _id: 1 },
    name: 'plant_instances_bed_active_idx'
  }
];

// `$ifNull` keeps a `sownAt` written by a partial earlier run; the UTC day of
// the old instant is the sowing day the gardener saw.
const TO_SOWING_DAY = [
  {
    $set: {
      sownAt: {
        $ifNull: [
          '$sownAt',
          {
            $dateToString: {
              format: '%Y-%m-%d',
              date: { $toDate: '$plantedAt' },
              timezone: 'UTC'
            }
          }
        ]
      }
    }
  },
  { $unset: 'plantedAt' }
];

// The old schema has no transplant day, and the time of day is lost.
const TO_PLANTING_INSTANT = [
  { $set: { plantedAt: { $concat: ['$sownAt', 'T00:00:00.000Z'] } } },
  { $unset: ['sownAt', 'transplantedAt'] }
];

const NAMESPACE_NOT_FOUND = 26;

const listIndexes = async (collection) => {
  try {
    return await collection.indexes();
  } catch (error) {
    if (error?.code === NAMESPACE_NOT_FOUND) return [];
    throw error;
  }
};

// Field order matters in a compound index, so keys are compared in order.
const sameKey = (actual, expected) =>
  JSON.stringify(Object.entries(actual)) ===
  JSON.stringify(Object.entries(expected));

const reconcileIndex = async (collection, existing, key, name) => {
  if (existing !== undefined && sameKey(existing.key, key)) {
    return;
  }
  if (existing !== undefined) {
    await collection.dropIndex(name);
  }
  await collection.createIndex(key, { name });
};

const reconcileIndexes = async (collection, targetIndexes, obsoleteName) => {
  const existingIndexes = await listIndexes(collection);
  const existingByName = new Map(existingIndexes.map((idx) => [idx.name, idx]));

  if (existingByName.has(obsoleteName)) {
    await collection.dropIndex(obsoleteName);
  }

  await Promise.all(
    targetIndexes.map(({ key, name }) =>
      reconcileIndex(collection, existingByName.get(name), key, name)
    )
  );
};

export const up = async (db) => {
  const collection = db.collection(COLLECTION_NAME);

  await collection.updateMany({ plantedAt: { $exists: true } }, TO_SOWING_DAY);
  await reconcileIndexes(collection, SOWN_INDEXES, PLANTED_INDEX_NAME);
};

export const down = async (db) => {
  const collection = db.collection(COLLECTION_NAME);

  await collection.updateMany(
    { sownAt: { $exists: true } },
    TO_PLANTING_INSTANT
  );
  await reconcileIndexes(collection, PLANTED_INDEXES, SOWN_INDEX_NAME);
};
