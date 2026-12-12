// Serves the germination ratio of a seed lot, which reads the owner's crops
// sown from it. Partial: crops with no lot never enter the index, so older
// crops cost nothing. No data is moved. `up` can run more than once:
// `createIndex` with the same definition is a no-op.

const COLLECTION_NAME = 'plant_instances';
const INDEX_NAME = 'plant_instances_user_seed_lot_idx';
const INDEX_KEY = { userId: 1, seedLotId: 1 };
const INDEX_OPTIONS = {
  name: INDEX_NAME,
  partialFilterExpression: { seedLotId: { $exists: true } }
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
