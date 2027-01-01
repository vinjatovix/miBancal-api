// A gardener follows one crop through the entries that name it, also through
// those of a set of crops. Partial, because only a set stores the field.
const COLLECTION = 'cultivation_log_entries';
const NAME = 'cultivation_log_entries_userId_plantInstanceIds_date';
const KEY = { userId: 1, plantInstanceIds: 1, date: 1, recordedAt: 1, _id: 1 };
const OPTIONS = {
  name: NAME,
  partialFilterExpression: { plantInstanceIds: { $exists: true } }
};

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;
const INDEX_OPTIONS_CONFLICT = 85;
const INDEX_KEY_SPECS_CONFLICT = 86;

const failure = (action, error) =>
  new Error(
    `Could not ${action} index ${NAME} on ${COLLECTION}: ${error?.message ?? error}`,
    { cause: error }
  );

const dropIndex = async (db) => {
  try {
    await db.collection(COLLECTION).dropIndex(NAME);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw failure('drop', error);
    }
  }
};

const createIndex = (db) => db.collection(COLLECTION).createIndex(KEY, OPTIONS);

const holdsAnotherIndex = (error) =>
  error?.code === INDEX_OPTIONS_CONFLICT ||
  error?.code === INDEX_KEY_SPECS_CONFLICT;

export const up = async (db) => {
  try {
    await createIndex(db);
  } catch (error) {
    if (!holdsAnotherIndex(error)) throw failure('create', error);

    await dropIndex(db);
    try {
      await createIndex(db);
    } catch (retryError) {
      throw failure('create', retryError);
    }
  }
};

export const down = dropIndex;
