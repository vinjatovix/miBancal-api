// The account erasure finds what an erased person created or changed in the
// gardens of other people by their username.
const COLLECTIONS = ['locations', 'greenhouses', 'beds', 'plant_instances'];
const FIELDS = ['createdBy', 'updatedBy'];

const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

const INDEXES = COLLECTIONS.flatMap((collection) =>
  FIELDS.map((field) => ({
    collection,
    name: `${collection}_metadata_${field}`,
    key: { [`metadata.${field}`]: 1 }
  }))
);

const failure = (action, { collection, name }, error) =>
  new Error(
    `Could not ${action} index ${name} on ${collection}: ${error?.message ?? error}`,
    { cause: error }
  );

export const up = async (db) => {
  for (const index of INDEXES) {
    try {
      await db
        .collection(index.collection)
        .createIndex(index.key, { name: index.name });
    } catch (error) {
      throw failure('create', index, error);
    }
  }
};

export const down = async (db) => {
  for (const index of INDEXES) {
    try {
      await db.collection(index.collection).dropIndex(index.name);
    } catch (error) {
      if (
        error?.code !== INDEX_NOT_FOUND &&
        error?.code !== NAMESPACE_NOT_FOUND
      ) {
        throw failure('drop', index, error);
      }
    }
  }
};
