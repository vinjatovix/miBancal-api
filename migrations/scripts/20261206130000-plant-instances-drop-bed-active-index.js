const COLLECTION = 'plant_instances';

// Same keys as plant_instances_user_bed_idx in another order: every query
// matches both userId and bedId, and the planner walks an index backwards for
// the ascending bed reads, so this index only made the planner's choice flip.
const INDEX = {
  name: 'plant_instances_bed_active_idx',
  key: { bedId: 1, userId: 1, instanceStatus: 1, sownAt: 1, _id: 1 }
};

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

const failure = (action, error) =>
  new Error(
    `Could not ${action} index ${INDEX.name} on ${COLLECTION}: ${error?.message ?? error}`,
    { cause: error }
  );

export const up = async (db) => {
  try {
    await db.collection(COLLECTION).dropIndex(INDEX.name);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw failure('drop', error);
    }
  }
};

export const down = async (db) => {
  try {
    await db
      .collection(COLLECTION)
      .createIndex(INDEX.key, { name: INDEX.name });
  } catch (error) {
    throw failure('create', error);
  }
};
