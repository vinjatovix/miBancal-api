const LOCATIONS = 'locations';
const INDEX_NAME = 'locations_soft_deleted_deletedAt';
const INDEX_KEY = { deletedAt: 1 };
const INDEX_OPTIONS = {
  name: INDEX_NAME,
  partialFilterExpression: { status: 'deleted' }
};

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

export const up = async (db) => {
  try {
    await db.collection(LOCATIONS).createIndex(INDEX_KEY, INDEX_OPTIONS);
  } catch (error) {
    throw new Error(
      `Cannot create index ${INDEX_NAME} on ${LOCATIONS}: ${error?.message}`,
      { cause: error }
    );
  }
};

export const down = async (db) => {
  try {
    await db.collection(LOCATIONS).dropIndex(INDEX_NAME);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw error;
    }
  }
};
