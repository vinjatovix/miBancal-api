const COLLECTION = 'reminders';

// Only crop reminders enter the index; `scheduledDate, _id` let the planner
// serve the listing sort from the index.
const SET_INDEX = {
  name: 'reminders_userId_plantInstanceIds_status_scheduledDate',
  key: { userId: 1, plantInstanceIds: 1, status: 1, scheduledDate: 1, _id: 1 },
  partialFilterExpression: { plantInstanceIds: { $exists: true } }
};

const SINGLE_CROP_INDEX = {
  name: 'reminders_userId_plantInstanceId_status_scheduledDate',
  key: { userId: 1, plantInstanceId: 1, status: 1, scheduledDate: 1, _id: 1 },
  partialFilterExpression: { plantInstanceId: { $exists: true } }
};

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

const failure = (action, index, error) =>
  new Error(
    `Could not ${action} index ${index.name} on ${COLLECTION}: ${error?.message ?? error}`,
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

const matchesDefinition = (existing, index) =>
  sameEntries(existing.key, index.key) &&
  sameEntries(existing.partialFilterExpression, index.partialFilterExpression);

const ensureIndex = async (collection, index) => {
  const existing = (await listIndexes(collection)).find(
    (candidate) => candidate.name === index.name
  );

  if (existing !== undefined && matchesDefinition(existing, index)) return;

  try {
    if (existing !== undefined) await collection.dropIndex(index.name);
    await collection.createIndex(index.key, {
      name: index.name,
      partialFilterExpression: index.partialFilterExpression
    });
  } catch (error) {
    throw failure('create', index, error);
  }
};

const dropIndex = async (collection, index) => {
  try {
    await collection.dropIndex(index.name);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw failure('drop', index, error);
    }
  }
};

export const up = async (db) => {
  const collection = db.collection(COLLECTION);

  await ensureIndex(collection, SET_INDEX);
  await dropIndex(collection, SINGLE_CROP_INDEX);
};

export const down = async (db) => {
  const collection = db.collection(COLLECTION);

  await ensureIndex(collection, SINGLE_CROP_INDEX);
  await dropIndex(collection, SET_INDEX);
};
