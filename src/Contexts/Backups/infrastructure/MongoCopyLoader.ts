import { isDeepStrictEqual } from 'node:util';

import { deserialize, EJSON } from 'bson';
import { type Db, type Document, MongoError } from 'mongodb';

import type {
  CopyLoader,
  LoadedCollection,
  PackagedCollection
} from '../application/index.js';
import {
  CopyLoadFailedException,
  TargetNotEmptyException
} from '../domain/index.js';

const DEFAULT_INDEX = '_id_';
// MongoDB keeps it after the last view is dropped. Each view is also listed by
// its own name.
const LIST_OF_VIEWS = 'system.views';
const BATCH_SIZE = 1_000;

// Without these options a stored `1.0` would return as an integer.
const EXACT_TYPES = {
  promoteValues: false,
  promoteLongs: false,
  promoteBuffers: false,
  bsonRegExp: true
} as const;

type IndexDescription = Document & { name: string; key: Document };

type CollectionMetadata = {
  options: Document;
  indexes: readonly IndexDescription[];
};

export type MongoCopyLoaderDependencies = { db: Db };

const metadataOf = ({ metadata }: PackagedCollection): CollectionMetadata =>
  EJSON.parse(metadata, { relaxed: false }) as CollectionMetadata;

/** The order of the fields matters in the key of an index, and only there. */
const comparable = ({ key, ...options }: IndexDescription): unknown => ({
  key: EJSON.stringify(key, { relaxed: false }),
  options: JSON.parse(EJSON.stringify(options, { relaxed: false })) as unknown
});

const byName = (
  indexes: readonly IndexDescription[]
): Record<string, unknown> =>
  Object.fromEntries(indexes.map((index) => [index.name, comparable(index)]));

/** Its text can hold a stored value, so only the code is kept. */
const describe = (error: unknown): string => {
  if (!(error instanceof MongoError)) return 'unexpected error';

  return `MongoDB error ${error.code ?? error.name}`;
};

export class MongoCopyLoader implements CopyLoader {
  private readonly db: Db;

  constructor({ db }: MongoCopyLoaderDependencies) {
    this.db = db;
  }

  async assertTargetIsEmpty(): Promise<void> {
    const collections = await this.db
      .listCollections({}, { nameOnly: true })
      .toArray();
    if (collections.some(({ name }) => name !== LIST_OF_VIEWS)) {
      throw new TargetNotEmptyException();
    }
  }

  /**
   * The indexes come after every count is checked: a TTL index would delete
   * expired documents during the check.
   */
  async load(
    collections: readonly PackagedCollection[]
  ): Promise<LoadedCollection[]> {
    const documents = new Map<string, number>();
    for (const collection of collections) {
      const { name } = collection;
      documents.set(
        name,
        await this.during(name, () => this.loadDocuments(collection))
      );
    }

    const loaded: LoadedCollection[] = [];
    for (const collection of collections) {
      const { name } = collection;
      const indexes = await this.during(name, () =>
        this.loadIndexes(collection)
      );
      loaded.push({ name, documents: documents.get(name) ?? 0, indexes });
    }

    return loaded;
  }

  private async loadDocuments(collection: PackagedCollection): Promise<number> {
    const { name, documents } = collection;
    const { options } = metadataOf(collection);
    await this.db.command({ create: name, ...options });

    const target = this.db.collection(name);
    for (let start = 0; start < documents.length; start += BATCH_SIZE) {
      await target.insertMany(
        documents
          .slice(start, start + BATCH_SIZE)
          .map((bytes) => deserialize(bytes, EXACT_TYPES)),
        { writeConcern: { w: 'majority' } }
      );
    }

    const found = await target.countDocuments();
    if (found !== documents.length) {
      throw new CopyLoadFailedException(
        name,
        `it has ${found} documents instead of ${documents.length}`
      );
    }

    return found;
  }

  private async loadIndexes(collection: PackagedCollection): Promise<number> {
    const { name } = collection;
    const { indexes } = metadataOf(collection);
    const added = indexes.filter((index) => index.name !== DEFAULT_INDEX);
    if (added.length > 0) {
      await this.db.command({ createIndexes: name, indexes: added });
    }

    const listed: unknown[] = await this.db
      .collection(name)
      .listIndexes({ raw: true })
      .toArray();
    const found = listed.map(
      (index) =>
        deserialize(index as Uint8Array, EXACT_TYPES) as IndexDescription
    );
    if (!isDeepStrictEqual(byName(found), byName(indexes))) {
      throw new CopyLoadFailedException(
        name,
        'its indexes are different from those of the copy'
      );
    }

    return found.length;
  }

  private async during<T>(
    collection: string,
    work: () => Promise<T>
  ): Promise<T> {
    try {
      return await work();
    } catch (error: unknown) {
      if (error instanceof CopyLoadFailedException) throw error;
      throw new CopyLoadFailedException(collection, describe(error));
    }
  }
}
