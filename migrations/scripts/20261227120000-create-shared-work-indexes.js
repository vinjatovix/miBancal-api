// The people who share a location read its work by the location that each entry
// stores, and the export and the erasure of an account find what a person did
// in the gardens of others by their username.
const LOG_ORDER = { date: 1, recordedAt: 1, _id: 1 };

const INDEXES = [
  {
    collection: 'cultivation_log_entries',
    key: { userId: 1, locationId: 1, ...LOG_ORDER },
    options: { name: 'cultivation_log_entries_userId_locationId_date' }
  },
  {
    collection: 'cultivation_log_entries',
    key: { userId: 1, originLocationId: 1, ...LOG_ORDER },
    options: {
      name: 'cultivation_log_entries_userId_originLocationId_date',
      partialFilterExpression: { originLocationId: { $exists: true } }
    }
  },
  {
    collection: 'cultivation_log_entries',
    key: { recordedBy: 1, userId: 1 },
    options: { name: 'cultivation_log_entries_recordedBy_userId' }
  },
  {
    collection: 'reminders',
    key: { 'metadata.createdBy': 1, userId: 1 },
    options: { name: 'reminders_metadata_createdBy_userId' }
  },
  {
    collection: 'reminders',
    key: { 'metadata.updatedBy': 1 },
    options: { name: 'reminders_metadata_updatedBy' }
  }
];

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

const failure = (action, { collection, options }, error) =>
  new Error(
    `Could not ${action} index ${options.name} on ${collection}: ${error?.message ?? error}`,
    { cause: error }
  );

export const up = async (db) => {
  for (const index of INDEXES) {
    try {
      await db
        .collection(index.collection)
        .createIndex(index.key, index.options);
    } catch (error) {
      throw failure('create', index, error);
    }
  }
};

export const down = async (db) => {
  for (const index of INDEXES) {
    try {
      await db.collection(index.collection).dropIndex(index.options.name);
    } catch (error) {
      if (
        error?.code !== INDEX_NOT_FOUND &&
        error?.code !== NAMESPACE_NOT_FOUND
      ) {
        throw failure('drop', index, error);
      }
    }
  }
};
