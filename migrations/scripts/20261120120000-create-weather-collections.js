const COLLECTIONS = [
  {
    name: 'weather_daily',
    indexes: [
      {
        key: { cell: 1, date: 1 },
        name: 'weather_daily_cell_date_unique',
        unique: true
      }
    ]
  },
  {
    name: 'weather_cells',
    indexes: [
      {
        key: { lastBackfillAt: 1 },
        name: 'weather_cells_lastBackfillAt'
      }
    ]
  }
];

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;
const NAMESPACE_EXISTS = 48;

const createCollectionIfMissing = async (db, name) => {
  try {
    await db.createCollection(name);
  } catch (error) {
    if (error?.code !== NAMESPACE_EXISTS) throw error;
  }
};

const listIndexes = async (collection) => {
  try {
    return await collection.indexes();
  } catch (error) {
    if (error?.code === NAMESPACE_NOT_FOUND) return [];
    throw error;
  }
};

const dropIndexIfExists = async (collection, name) => {
  try {
    await collection.dropIndex(name);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw error;
    }
  }
};

// Field order matters in a compound index, so keys are compared in order.
const sameKey = (actual, expected) =>
  JSON.stringify(Object.entries(actual)) ===
  JSON.stringify(Object.entries(expected));

const sameUnique = (actual, expected) => Boolean(actual) === Boolean(expected);

// Same name, older definition (key or uniqueness): rebuilt so `up` always
// converges to INDEXES. Each index is reconciled on its own.
const reconcileIndex = async (collection, existing, index) => {
  const unique = Boolean(index.unique);

  if (
    existing !== undefined &&
    sameKey(existing.key, index.key) &&
    sameUnique(existing.unique, unique)
  ) {
    return;
  }
  if (existing !== undefined) {
    await collection.dropIndex(index.name);
  }

  const options = { name: index.name };
  if (unique) options.unique = true;

  await collection.createIndex(index.key, options);
};

const reconcileCollection = async (db, { name, indexes }) => {
  if (typeof db.createCollection === 'function') {
    await createCollectionIfMissing(db, name);
  }

  const collection = db.collection(name);
  const existingIndexes = await listIndexes(collection);
  const existingByName = new Map(existingIndexes.map((idx) => [idx.name, idx]));

  await Promise.all(
    indexes.map((index) =>
      reconcileIndex(collection, existingByName.get(index.name), index)
    )
  );
};

const dropCollection = async (db, { name, indexes }) => {
  const collection = db.collection(name);

  await Promise.all(
    indexes.map((index) => dropIndexIfExists(collection, index.name))
  );

  if (typeof collection.drop === 'function') {
    try {
      await collection.drop();
    } catch (error) {
      if (error?.code !== NAMESPACE_NOT_FOUND) {
        throw error;
      }
    }
  }
};

export const up = async (db) => {
  await Promise.all(
    COLLECTIONS.map((collection) => reconcileCollection(db, collection))
  );
};

export const down = async (db) => {
  await Promise.all(
    COLLECTIONS.map((collection) => dropCollection(db, collection))
  );
};
