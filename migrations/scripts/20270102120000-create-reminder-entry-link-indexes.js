// Deleting a log entry looks for the reminders that it closed, by the entry
// that the system noted in them or by those that their completion recorded.
// Most reminders hold neither, so both indexes are partial.
const COLLECTION = 'reminders';

const INDEXES = [
  {
    key: { userId: 1, 'resolvedByEntry.id': 1 },
    options: {
      name: 'reminders_userId_resolvedByEntry',
      partialFilterExpression: { 'resolvedByEntry.id': { $exists: true } }
    }
  },
  {
    key: { userId: 1, recordedEntryIds: 1 },
    options: {
      name: 'reminders_userId_recordedEntryIds',
      partialFilterExpression: { recordedEntryIds: { $exists: true } }
    }
  }
];

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

const failure = (action, { options }, error) =>
  new Error(
    `Could not ${action} index ${options.name} on ${COLLECTION}: ${error?.message ?? error}`,
    { cause: error }
  );

export const up = async (db) => {
  for (const index of INDEXES) {
    try {
      await db.collection(COLLECTION).createIndex(index.key, index.options);
    } catch (error) {
      throw failure('create', index, error);
    }
  }
};

export const down = async (db) => {
  for (const index of INDEXES) {
    try {
      await db.collection(COLLECTION).dropIndex(index.options.name);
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
