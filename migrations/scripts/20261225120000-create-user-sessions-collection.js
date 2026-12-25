// `user_sessions` holds one record per sign-in, and the token names it.
// Only indexes are touched on `down`: the documents stay stored.
const COLLECTIONS = [
  {
    name: 'user_sessions',
    indexes: [
      {
        name: 'user_sessions_expiresAt_ttl',
        key: { expiresAt: 1 },
        options: { expireAfterSeconds: 0 }
      },
      {
        name: 'user_sessions_userId',
        key: { userId: 1 },
        options: {}
      }
    ]
  }
];

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;
const NAMESPACE_EXISTS = 48;

const failure = (action, collectionName, index, error) =>
  new Error(
    `Could not ${action} index ${index.name} on ${collectionName}: ${error?.message ?? error}`,
    { cause: error }
  );

const createCollectionIfMissing = async (db, name) => {
  try {
    await db.createCollection(name);
  } catch (error) {
    if (error?.code !== NAMESPACE_EXISTS) throw error;
  }
};

// Field order matters in a compound index, so keys are compared in order.
const signatureOf = (key, options) =>
  JSON.stringify([
    Object.entries(key),
    options.unique === true,
    options.partialFilterExpression ?? null,
    options.expireAfterSeconds ?? null
  ]);

const reconcileIndex = async (collection, collectionName, existing, index) => {
  if (
    existing !== undefined &&
    signatureOf(existing.key, existing) ===
      signatureOf(index.key, index.options)
  ) {
    return;
  }

  try {
    if (existing !== undefined) await collection.dropIndex(index.name);
    await collection.createIndex(index.key, {
      name: index.name,
      ...index.options
    });
  } catch (error) {
    throw failure('create', collectionName, index, error);
  }
};

const dropIndexIfExists = async (collection, collectionName, index) => {
  try {
    await collection.dropIndex(index.name);
  } catch (error) {
    if (
      error?.code !== INDEX_NOT_FOUND &&
      error?.code !== NAMESPACE_NOT_FOUND
    ) {
      throw failure('drop', collectionName, index, error);
    }
  }
};

export const up = async (db) => {
  for (const { name, indexes } of COLLECTIONS) {
    await createCollectionIfMissing(db, name);

    const collection = db.collection(name);
    const existingByName = new Map(
      (await collection.indexes()).map((index) => [index.name, index])
    );

    for (const index of indexes) {
      await reconcileIndex(
        collection,
        name,
        existingByName.get(index.name),
        index
      );
    }
  }
};

export const down = async (db) => {
  for (const { name, indexes } of COLLECTIONS) {
    for (const index of indexes) {
      await dropIndexIfExists(db.collection(name), name, index);
    }
  }
};
