// Every stored change event is removed 90 days after it was stored, delivered
// or not: some payloads name a user (the `deletedBy` of `bed.deleted`), so no
// event may outlive the retention that applies to logs. The tailer only reads
// recent pending events and watches inserts, so expiring old ones does not
// affect it. `outbox_processedAt_id` stays. No data is moved. `up` can run
// more than once: `createIndex` with the same definition is a no-op.

const COLLECTION_NAME = 'outbox';
const INDEX_NAME = 'outbox_createdAt_ttl';
const INDEX_KEY = { createdAt: 1 };
const RETENTION_SECONDS = 90 * 24 * 60 * 60;

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

export const up = async (db) => {
  try {
    await db.collection(COLLECTION_NAME).createIndex(INDEX_KEY, {
      name: INDEX_NAME,
      expireAfterSeconds: RETENTION_SECONDS
    });
  } catch (error) {
    throw new Error(
      `Cannot create index ${INDEX_NAME} on ${COLLECTION_NAME}: ${error?.message}`,
      { cause: error }
    );
  }
};

export const down = async (db) => {
  try {
    await db.collection(COLLECTION_NAME).dropIndex(INDEX_NAME);
  } catch (error) {
    if (error?.code !== INDEX_NOT_FOUND && error?.code !== NAMESPACE_NOT_FOUND)
      throw error;
  }
};
