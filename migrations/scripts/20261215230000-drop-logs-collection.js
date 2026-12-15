// Application logs left the database: they go to Grafana Cloud over OTLP and
// to the console. The collection only held old entries, so it is dropped.
// Dropped entries cannot be restored: `down` brings back an empty collection
// with the TTL index it had, never its documents.

const COLLECTION_NAME = 'logs';
const INDEX_NAME = 'timestamp_1';
const INDEX_KEY = { timestamp: -1 };
const RETENTION_SECONDS = 90 * 24 * 60 * 60;

const NAMESPACE_NOT_FOUND = 26;

export const up = async (db) => {
  try {
    await db.collection(COLLECTION_NAME).drop();
  } catch (error) {
    if (error?.code !== NAMESPACE_NOT_FOUND) throw error;
  }
};

// Creating the index also creates the missing collection.
export const down = async (db) => {
  await db.collection(COLLECTION_NAME).createIndex(INDEX_KEY, {
    name: INDEX_NAME,
    expireAfterSeconds: RETENTION_SECONDS
  });
};
