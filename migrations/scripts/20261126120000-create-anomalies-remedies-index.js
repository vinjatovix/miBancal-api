const ANOMALIES = 'anomalies';
const INDEX_NAME = 'anomalies_remedies_input';
const INDEX_KEY = { 'remedies.input': 1 };
const INDEX_OPTIONS = { name: INDEX_NAME };

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

export const up = async (db) => {
  try {
    await db.collection(ANOMALIES).createIndex(INDEX_KEY, INDEX_OPTIONS);
  } catch (error) {
    throw new Error(
      `Cannot create index ${INDEX_NAME} on ${ANOMALIES}: ${error?.message}`,
      { cause: error }
    );
  }
};

export const down = async (db) => {
  try {
    await db.collection(ANOMALIES).dropIndex(INDEX_NAME);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw error;
    }
  }
};
