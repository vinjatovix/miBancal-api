const PLANTS = 'plants';
const INDEX_NAME = 'plants_anomalies_idx';
const INDEX_KEY = { anomalies: 1 };
// Same collation as the plant repositories, or their queries cannot use it.
const INDEX_OPTIONS = {
  name: INDEX_NAME,
  collation: { locale: 'es', strength: 2 }
};

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

export const up = async (db) => {
  try {
    await db.collection(PLANTS).createIndex(INDEX_KEY, INDEX_OPTIONS);
  } catch (error) {
    throw new Error(
      `Cannot create index ${INDEX_NAME} on ${PLANTS}: ${error?.message}`,
      { cause: error }
    );
  }
};

export const down = async (db) => {
  try {
    await db.collection(PLANTS).dropIndex(INDEX_NAME);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw error;
    }
  }
};
