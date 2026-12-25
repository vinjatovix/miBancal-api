// Kafka deletes whole segments, so it can keep a message for about 14 days, and
// a dead-lettered copy replayed by hand can last about 14 more. Claims lasted 14
// days, which left no margin. 35 days cover both copies. The index is dropped
// and created again because `collMod` needs `dbAdmin`, and the API user that
// runs the migrations is `readWrite`. Without the index claims do not expire, so
// an interrupted run loses no claim.

const COLLECTION_NAME = 'processed_events';
const INDEX_NAME = 'processed_events_processedAt_ttl';
const INDEX_KEY = { processedAt: 1 };
const EXTENDED_TTL_SECONDS = 35 * 24 * 60 * 60;
const PREVIOUS_TTL_SECONDS = 14 * 24 * 60 * 60;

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

const reconcile = async (db, expireAfterSeconds) => {
  const collection = db.collection(COLLECTION_NAME);
  const existing = (await listIndexes(collection)).find(
    (index) => index.name === INDEX_NAME
  );
  if (existing?.expireAfterSeconds === expireAfterSeconds) return;

  if (existing !== undefined) await dropIndexIfExists(collection);

  // Creating the index also creates a missing collection.
  await collection.createIndex(INDEX_KEY, {
    name: INDEX_NAME,
    expireAfterSeconds
  });
};

export const up = async (db) => reconcile(db, EXTENDED_TTL_SECONDS);

export const down = async (db) => reconcile(db, PREVIOUS_TTL_SECONDS);
