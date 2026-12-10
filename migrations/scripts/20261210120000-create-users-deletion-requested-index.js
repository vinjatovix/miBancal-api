// Serves the account erasure, which looks for the accounts whose owner asked
// for the deletion before a cutoff, oldest first. Partial: only accounts
// waiting to be erased hold `deletionRequestedAt`, so the index stays tiny.
// No data is moved. `up` can run more than once: `createIndex` with the same
// definition is a no-op.

const COLLECTION_NAME = 'users';
const INDEX_NAME = 'users_deletionRequestedAt';
const INDEX_KEY = { deletionRequestedAt: 1 };
const INDEX_OPTIONS = {
  name: INDEX_NAME,
  partialFilterExpression: { deletionRequestedAt: { $exists: true } }
};

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

export const up = async (db) => {
  try {
    await db.collection(COLLECTION_NAME).createIndex(INDEX_KEY, INDEX_OPTIONS);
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
