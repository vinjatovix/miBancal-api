// Seed lots are listed by owner, newest first, with or without a plant
// filter; both indexes lead with `userId`, which also serves the account
// erasure. Only indexes are touched on `down`: the lots stay stored.
const COLLECTION = 'seed_lots';

const INDEXES = [
  {
    name: 'seed_lots_user_created_idx',
    key: { userId: 1, status: 1, 'metadata.createdAt': -1, _id: -1 }
  },
  {
    name: 'seed_lots_user_plant_idx',
    key: {
      userId: 1,
      status: 1,
      plantId: 1,
      'metadata.createdAt': -1,
      _id: -1
    }
  }
];

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;
const NAMESPACE_EXISTS = 48;

const failure = (action, index, error) =>
  new Error(
    `Could not ${action} index ${index.name} on ${COLLECTION}: ${error?.message ?? error}`,
    { cause: error }
  );

const createCollectionIfMissing = async (db) => {
  if (typeof db.createCollection !== 'function') return;

  try {
    await db.createCollection(COLLECTION);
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

// Field order matters in a compound index, so keys are compared in order.
const sameKey = (actual, expected) =>
  JSON.stringify(Object.entries(actual)) ===
  JSON.stringify(Object.entries(expected));

const reconcileIndex = async (collection, existing, index) => {
  if (existing !== undefined && sameKey(existing.key, index.key)) return;

  try {
    if (existing !== undefined) await collection.dropIndex(index.name);
    await collection.createIndex(index.key, { name: index.name });
  } catch (error) {
    throw failure('create', index, error);
  }
};

const dropIndexIfExists = async (collection, index) => {
  try {
    await collection.dropIndex(index.name);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw failure('drop', index, error);
    }
  }
};

export const up = async (db) => {
  await createCollectionIfMissing(db);

  const collection = db.collection(COLLECTION);
  const existingByName = new Map(
    (await listIndexes(collection)).map((index) => [index.name, index])
  );

  await Promise.all(
    INDEXES.map((index) =>
      reconcileIndex(collection, existingByName.get(index.name), index)
    )
  );
};

export const down = async (db) => {
  const collection = db.collection(COLLECTION);

  await Promise.all(
    INDEXES.map((index) => dropIndexIfExists(collection, index))
  );
};
