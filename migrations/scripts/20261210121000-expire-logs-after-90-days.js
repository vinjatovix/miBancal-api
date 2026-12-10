// Application logs stored in the database expire 90 days after they were
// written. Same name, key and TTL that winston-mongodb gives its own index
// (the API passes LOG_RETENTION_SECONDS to the transport), so whichever runs
// first, both converge on this index instead of fighting over it. An existing
// `timestamp_1` without this TTL is replaced. No data is moved.

const COLLECTION_NAME = 'logs';
const INDEX_NAME = 'timestamp_1';
const INDEX_KEY = { timestamp: -1 };
const RETENTION_SECONDS = 90 * 24 * 60 * 60;

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

const listIndexes = async (collection) => {
  try {
    return await collection.indexes();
  } catch (error) {
    if (error?.code === NAMESPACE_NOT_FOUND) return [];
    throw error;
  }
};

const dropIndexIfExists = async (collection) => {
  try {
    await collection.dropIndex(INDEX_NAME);
  } catch (error) {
    if (error?.code !== INDEX_NOT_FOUND && error?.code !== NAMESPACE_NOT_FOUND)
      throw error;
  }
};

const sameKey = (actual) =>
  JSON.stringify(Object.entries(actual)) ===
  JSON.stringify(Object.entries(INDEX_KEY));

const matches = (index, expireAfterSeconds) =>
  index !== undefined &&
  sameKey(index.key) &&
  index.expireAfterSeconds === expireAfterSeconds;

const reconcile = async (db, expireAfterSeconds) => {
  const collection = db.collection(COLLECTION_NAME);
  const existing = (await listIndexes(collection)).find(
    (index) => index.name === INDEX_NAME
  );
  if (matches(existing, expireAfterSeconds)) return;

  if (existing !== undefined) await dropIndexIfExists(collection);

  // Creating the index also creates a missing collection.
  await collection.createIndex(INDEX_KEY, {
    name: INDEX_NAME,
    ...(expireAfterSeconds !== undefined && { expireAfterSeconds })
  });
};

export const up = async (db) => reconcile(db, RETENTION_SECONDS);

export const down = async (db) => reconcile(db, undefined);
