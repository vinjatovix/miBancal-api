const COLLECTION = 'plant_instances';

// Serves the crop history's "transplanted out of these beds" branch. Most
// crops are never transplanted, so only those with a history enter the index.
const INDEX = {
  name: 'plant_instances_user_transplant_source_idx',
  key: { userId: 1, 'transplants.fromBedId': 1 },
  partialFilterExpression: { transplants: { $exists: true } }
};

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

const failure = (action, error) =>
  new Error(
    `Could not ${action} index ${INDEX.name} on ${COLLECTION}: ${error?.message ?? error}`,
    { cause: error }
  );

const listIndexes = async (collection) => {
  try {
    return await collection.indexes();
  } catch (error) {
    if (error?.code === NAMESPACE_NOT_FOUND) return [];
    throw error;
  }
};

// Field order matters in a compound index, so keys are compared in order.
const sameEntries = (actual, expected) =>
  JSON.stringify(Object.entries(actual ?? {})) ===
  JSON.stringify(Object.entries(expected));

const matchesDefinition = (existing) =>
  sameEntries(existing.key, INDEX.key) &&
  sameEntries(existing.partialFilterExpression, INDEX.partialFilterExpression);

export const up = async (db) => {
  const collection = db.collection(COLLECTION);
  const existing = (await listIndexes(collection)).find(
    (index) => index.name === INDEX.name
  );

  if (existing !== undefined && matchesDefinition(existing)) return;

  try {
    if (existing !== undefined) await collection.dropIndex(INDEX.name);
    await collection.createIndex(INDEX.key, {
      name: INDEX.name,
      partialFilterExpression: INDEX.partialFilterExpression
    });
  } catch (error) {
    throw failure('create', error);
  }
};

export const down = async (db) => {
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
