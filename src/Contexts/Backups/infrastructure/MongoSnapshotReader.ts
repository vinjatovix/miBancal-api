import { deserialize, EJSON } from 'bson';
import {
  type ClientSession,
  type CollectionInfo,
  type Db,
  type Document,
  type Filter,
  type MongoClient,
  MongoError,
  type TransactionOptions
} from 'mongodb';

import type {
  CopiedCollection,
  CopiedDocument,
  DatabaseSnapshot,
  SnapshotReader
} from '../application/index.js';
import {
  UnstableSnapshotException,
  UnsupportedCollectionException
} from '../domain/index.js';

const MAX_ATTEMPTS = 3;
const TRANSIENT_TRANSACTION_ERROR = 'TransientTransactionError';
const INTERNAL_COLLECTION_PREFIX = 'system.';
const OUTBOX_COLLECTION = 'outbox';
// `processedAt` is never stored as null, so null matches only its absence.
const PENDING_EVENTS: Filter<Document> = { processedAt: null };
// A restored session would let in someone put out after the copy.
const SESSIONS_COLLECTION = 'user_sessions';
// The server limits each answer by its size, so this asks for full ones.
const BATCH_SIZE = 100_000;

const TRANSACTION_OPTIONS: TransactionOptions = {
  readConcern: { level: 'snapshot' },
  writeConcern: { w: 'majority' },
  readPreference: 'primary'
};

export type MongoSnapshotReaderDependencies = {
  DBClient: MongoClient;
  db: Db;
};

/** The metadata file of each collection, in the order of their names. */
type Catalog = ReadonlyMap<string, string>;

const isTransient = (error: unknown): boolean =>
  error instanceof MongoError &&
  error.hasErrorLabel(TRANSIENT_TRANSACTION_ERROR);

const isSameCatalog = (before: Catalog, after: Catalog): boolean =>
  JSON.stringify([...before]) === JSON.stringify([...after]);

const toCopiedDocument = (bytes: Uint8Array): CopiedDocument => ({
  bytes,
  fields: () => deserialize(bytes)
});

/**
 * Keeps the type of each number. The same option on the command would also wrap
 * the codes of the errors, and the driver could not recognise them.
 */
const decodeExactly = <T = Document>(raw: unknown): T =>
  deserialize(raw as Uint8Array, { promoteValues: false }) as T;

export class MongoSnapshotReader implements SnapshotReader {
  private readonly client: MongoClient;
  private readonly db: Db;

  constructor({ DBClient, db }: MongoSnapshotReaderDependencies) {
    this.client = DBClient;
    this.db = db;
  }

  async read(signal: AbortSignal): Promise<DatabaseSnapshot> {
    signal.throwIfAborted();
    const { version } = await this.db.command({ buildInfo: 1 }, { signal });

    return {
      database: this.db.databaseName,
      serverVersion: String(version),
      collections: await this.readCollections(signal)
    };
  }

  private async readCollections(
    signal: AbortSignal
  ): Promise<CopiedCollection[]> {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      try {
        const collections = await this.attempt(signal);
        if (collections !== undefined) return collections;
      } catch (error: unknown) {
        if (!isTransient(error) || attempt === MAX_ATTEMPTS) throw error;
      }
    }
    throw new UnstableSnapshotException(MAX_ATTEMPTS);
  }

  /**
   * A collection created after the snapshot reads as empty, without an error,
   * and the catalog cannot be read inside the transaction. So it is read before
   * and after, and a difference discards the attempt.
   */
  private async attempt(
    signal: AbortSignal
  ): Promise<CopiedCollection[] | undefined> {
    const before = await this.readCatalog(signal);
    const collections = await this.readInOneTransaction(before, signal);
    const after = await this.readCatalog(signal);

    return isSameCatalog(before, after) ? collections : undefined;
  }

  private async readInOneTransaction(
    catalog: Catalog,
    signal: AbortSignal
  ): Promise<CopiedCollection[]> {
    const session = this.client.startSession();
    try {
      session.startTransaction(TRANSACTION_OPTIONS);
      const collections: CopiedCollection[] = [];
      for (const [name, metadata] of catalog) {
        const documents = await this.readDocuments(name, session, signal);
        collections.push({ name, metadata, documents });
      }
      // Only the commit guarantees that a majority of the servers holds what
      // was read.
      await session.commitTransaction();

      return collections;
    } finally {
      await session.endSession();
    }
  }

  private async readDocuments(
    name: string,
    session: ClientSession,
    signal: AbortSignal
  ): Promise<CopiedDocument[]> {
    signal.throwIfAborted();
    if (name === SESSIONS_COLLECTION) return [];

    const documents = await this.db
      .collection(name)
      .find(name === OUTBOX_COLLECTION ? PENDING_EVENTS : {}, {
        session,
        signal,
        raw: true,
        batchSize: BATCH_SIZE
      })
      .toArray();

    return (documents as unknown as Uint8Array[]).map(toCopiedDocument);
  }

  private async readCatalog(signal: AbortSignal): Promise<Catalog> {
    const collections = await this.db
      .listCollections({}, { raw: true, signal })
      .toArray();
    const copied = collections
      .map((collection) => decodeExactly<CollectionInfo>(collection))
      .filter(({ name }) => !name.startsWith(INTERNAL_COLLECTION_PREFIX))
      .toSorted((a, b) => (a.name < b.name ? -1 : 1));

    const catalog = new Map<string, string>();
    for (const collection of copied) {
      catalog.set(collection.name, await this.readMetadata(collection, signal));
    }

    return catalog;
  }

  private async readMetadata(
    { name, type, options, info }: CollectionInfo,
    signal: AbortSignal
  ): Promise<string> {
    if (type !== 'collection') {
      throw new UnsupportedCollectionException(name, type ?? 'unknown');
    }
    signal.throwIfAborted();
    const indexes: unknown[] = await this.db
      .collection(name)
      .listIndexes({ raw: true })
      .toArray();
    const uuid = info?.uuid;

    return EJSON.stringify(
      {
        options: options ?? {},
        indexes: indexes.map((index) => decodeExactly(index)),
        ...(uuid !== undefined && { uuid: uuid.toString('hex') }),
        collectionName: name,
        type
      },
      { relaxed: false }
    );
  }
}
