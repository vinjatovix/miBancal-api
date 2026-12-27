import { deserialize, Double, EJSON, Long } from 'bson';
import type { Collection, Db, MongoClient } from 'mongodb';

import type {
  CopiedCollection,
  DatabaseSnapshot
} from '../../../../src/Contexts/Backups/application/index.js';
import {
  UnstableSnapshotException,
  UnsupportedCollectionException
} from '../../../../src/Contexts/Backups/domain/index.js';
import { MongoSnapshotReader } from '../../../../src/Contexts/Backups/infrastructure/MongoSnapshotReader.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import {
  mongoServerError,
  transientTransactionError
} from '../../../shared/infrastructure/persistence/mongo/mongoDriverErrors.js';
import { dropEverything } from '../__fixtures__/dropEverything.js';

type Text = { _id: string } & Record<string, unknown>;

/** Runs before each read of a collection, inside the open transaction. */
type BeforeRead = (collection: string) => Promise<void>;

let context: DbTestContext;

// MongoDB holds a change of a collection that an open transaction has read, so
// the changes during a read are made on one that is read last.
const UNREAD = 'zones';

const unlimited = (): AbortSignal => new AbortController().signal;

const texts = (name: string): Collection<Text> =>
  context.db.collection<Text>(name);

const readerWith = (beforeRead?: BeforeRead): MongoSnapshotReader => {
  if (beforeRead === undefined) {
    return new MongoSnapshotReader({
      DBClient: context.client,
      db: context.db
    });
  }

  const db = Object.create(context.db) as Db;
  jest.spyOn(db, 'collection').mockImplementation((name: string) => {
    const collection = context.db.collection(name);
    const find = collection.find.bind(collection);
    jest
      .spyOn(collection, 'find')
      .mockImplementation((...args: Parameters<typeof find>) => {
        const cursor = find(...args);
        const toArray = cursor.toArray.bind(cursor);
        jest.spyOn(cursor, 'toArray').mockImplementation(async () => {
          await beforeRead(name);
          return toArray();
        });
        return cursor;
      });
    return collection;
  });

  return new MongoSnapshotReader({ DBClient: context.client, db });
};

const collectionIn = (
  { collections }: DatabaseSnapshot,
  name: string
): CopiedCollection => {
  const found = collections.find((collection) => collection.name === name);
  if (found === undefined) throw new TypeError(`${name} was not copied`);
  return found;
};

const idsIn = (snapshot: DatabaseSnapshot, name: string): unknown[] =>
  collectionIn(snapshot, name).documents.map(({ fields }) => fields()._id);

beforeAll(async () => {
  context = await createDbTestContext();
});

beforeEach(async () => {
  await dropEverything(context.db);
  await texts('beds').insertMany([{ _id: 'bed-1' }, { _id: 'bed-2' }]);
  await texts('users').insertOne({ _id: 'user-1' });
});

afterEach(() => {
  jest.restoreAllMocks();
});

afterAll(async () => {
  try {
    await dropEverything(context.db);
  } finally {
    await context.close();
  }
});

describe('MongoSnapshotReader', () => {
  describe('content', () => {
    it('names the database and the version of its server', async () => {
      const snapshot = await readerWith().read(unlimited());

      expect(snapshot.database).toBe(context.db.databaseName);
      expect(snapshot.serverVersion).toMatch(/^\d+\.\d+\.\d+/);
    });

    it('gives every collection, also an empty one and the internal records of the application', async () => {
      await context.db.createCollection('empty');
      await texts('changelog').insertOne({ _id: 'migration' });
      await texts('outbox_progress').insertOne({ _id: 'singleton' });

      const snapshot = await readerWith().read(unlimited());

      expect(
        snapshot.collections.map(({ name, documents }) => [
          name,
          documents.length
        ])
      ).toEqual([
        ['beds', 2],
        ['changelog', 1],
        ['empty', 0],
        ['outbox_progress', 1],
        ['users', 1]
      ]);
    });

    it('gives the stored bytes of a document', async () => {
      const document = {
        _id: 'typed',
        double: new Double(1),
        long: Long.fromNumber(1),
        date: new Date('2026-12-25T03:15:00.000Z')
      };
      await texts('typed').insertOne(document);

      const snapshot = await readerWith().read(unlimited());

      const [copied] = collectionIn(snapshot, 'typed').documents;
      expect(
        EJSON.stringify(
          deserialize(copied?.bytes ?? new Uint8Array(), {
            promoteValues: false,
            promoteLongs: false
          }),
          { relaxed: false }
        )
      ).toBe(EJSON.stringify(document, { relaxed: false }));
      expect(copied?.fields()).toMatchObject({ _id: 'typed', double: 1 });
    });

    it('gives more documents than one answer of the database holds', async () => {
      const payload = 'x'.repeat(1_000_000);
      const ids = Array.from({ length: 20 }, (_, index) =>
        String(index).padStart(2, '0')
      );
      await texts('large').insertMany(ids.map((_id) => ({ _id, payload })));

      const snapshot = await readerWith().read(unlimited());

      expect(idsIn(snapshot, 'large')).toEqual(ids);
    });

    it('gives the options and the indexes as a dump does', async () => {
      await context.db.createCollection('indexed', {
        collation: { locale: 'es' }
      });
      await texts('indexed').createIndexes([
        { key: { createdAt: 1 }, name: 'expiry', expireAfterSeconds: 60 }
      ]);

      const snapshot = await readerWith().read(unlimited());

      const metadata: unknown = JSON.parse(
        collectionIn(snapshot, 'indexed').metadata
      );
      expect(metadata).toMatchObject({
        collectionName: 'indexed',
        type: 'collection',
        uuid: expect.stringMatching(/^[\da-f]{32}$/) as string,
        options: { collation: { locale: 'es' } },
        indexes: [
          { name: '_id_', key: { _id: { $numberInt: '1' } } },
          {
            name: 'expiry',
            key: { createdAt: { $numberInt: '1' } },
            expireAfterSeconds: { $numberInt: '60' }
          }
        ]
      });
    });

    it('gives only the events that wait to be sent', async () => {
      await texts('outbox').insertMany([
        { _id: 'pending' },
        { _id: 'delivered', processedAt: new Date() }
      ]);

      const snapshot = await readerWith().read(unlimited());

      expect(idsIn(snapshot, 'outbox')).toEqual(['pending']);
    });

    it('gives the sessions collection with its indexes and without its documents', async () => {
      await texts('user_sessions').insertOne({ _id: 'open' });
      await texts('user_sessions').createIndexes([
        { key: { expiresAt: 1 }, name: 'expiry', expireAfterSeconds: 0 }
      ]);

      const snapshot = await readerWith().read(unlimited());

      expect(idsIn(snapshot, 'user_sessions')).toEqual([]);
      expect(
        JSON.parse(collectionIn(snapshot, 'user_sessions').metadata)
      ).toMatchObject({ indexes: [{ name: '_id_' }, { name: 'expiry' }] });
    });

    it('refuses a view', async () => {
      await context.db.createCollection('some_beds', {
        viewOn: 'beds',
        pipeline: []
      });

      await expect(readerWith().read(unlimited())).rejects.toThrow(
        UnsupportedCollectionException
      );
    });

    it('refuses a time series', async () => {
      await context.db.createCollection('measurements', {
        timeseries: { timeField: 'at' }
      });

      await expect(readerWith().read(unlimited())).rejects.toThrow(
        UnsupportedCollectionException
      );
    });
  });

  describe('one single moment', () => {
    const storeChangeWithEvent = async (client: MongoClient): Promise<void> => {
      await client.withSession((session) =>
        session.withTransaction(async () => {
          await texts('beds').insertOne({ _id: 'late' }, { session });
          await texts('outbox').insertOne({ _id: 'late' }, { session });
        })
      );
    };

    it('leaves out a change and its event when both are stored during the read', async () => {
      await texts('outbox').insertOne({ _id: 'early' });
      const reader = readerWith(async (collection) => {
        if (collection === 'outbox') await storeChangeWithEvent(context.client);
      });

      const snapshot = await reader.read(unlimited());

      expect(idsIn(snapshot, 'beds')).toEqual(['bed-1', 'bed-2']);
      expect(idsIn(snapshot, 'outbox')).toEqual(['early']);
      await expect(texts('outbox').countDocuments()).resolves.toBe(2);
    });

    const failOnce = (failure: Error): BeforeRead => {
      let hasFailed = false;
      return (collection) => {
        if (collection !== 'users' || hasFailed) return Promise.resolve();
        hasFailed = true;
        return Promise.reject(failure);
      };
    };

    it('starts again, with nothing read before, after a transient error', async () => {
      const snapshot = await readerWith(
        failOnce(transientTransactionError())
      ).read(unlimited());

      expect(snapshot.collections.map(({ name }) => name)).toEqual([
        'beds',
        'users'
      ]);
      expect(idsIn(snapshot, 'beds')).toEqual(['bed-1', 'bed-2']);
    });

    it('asks for one moment that a majority of the servers holds', async () => {
      const startSession = context.client.startSession.bind(context.client);
      const transactions: unknown[] = [];
      jest.spyOn(context.client, 'startSession').mockImplementation(() => {
        const session = startSession();
        const start = session.startTransaction.bind(session);
        jest
          .spyOn(session, 'startTransaction')
          .mockImplementation((options) => {
            transactions.push(options);
            start(options);
          });
        return session;
      });

      await readerWith().read(unlimited());

      expect(transactions).toEqual([
        {
          readConcern: { level: 'snapshot' },
          writeConcern: { w: 'majority' },
          readPreference: 'primary'
        }
      ]);
    });

    it('gives nothing when the database does not confirm the read', async () => {
      const failure = mongoServerError();
      const startSession = context.client.startSession.bind(context.client);
      jest.spyOn(context.client, 'startSession').mockImplementation(() => {
        const session = startSession();
        jest.spyOn(session, 'commitTransaction').mockRejectedValue(failure);
        return session;
      });

      await expect(readerWith().read(unlimited())).rejects.toBe(failure);
    });

    it('ends with any other error', async () => {
      const failure = mongoServerError();

      await expect(
        readerWith(failOnce(failure)).read(unlimited())
      ).rejects.toBe(failure);
    });

    it('gives up after three transient errors', async () => {
      const failure = transientTransactionError();
      let reads = 0;
      const reader = readerWith((collection) => {
        if (collection !== 'users') return Promise.resolve();
        reads += 1;
        return Promise.reject(failure);
      });

      await expect(reader.read(unlimited())).rejects.toBe(failure);
      expect(reads).toBe(3);
    });

    it.each<[string, () => Promise<unknown>]>([
      ['a collection is created', () => context.db.createCollection('new')],
      ['an index is created', () => texts(UNREAD).createIndex({ name: 1 })],
      [
        'a collection is created again',
        async () => {
          await context.db.dropCollection(UNREAD);
          await context.db.createCollection(UNREAD);
        }
      ]
    ])('starts again when %s during the read', async (_case, change) => {
      await context.db.createCollection(UNREAD);
      let reads = 0;
      const reader = readerWith(async (collection) => {
        if (collection !== 'users') return;
        reads += 1;
        if (reads === 1) await change();
      });

      const snapshot = await reader.read(unlimited());

      expect(reads).toBe(2);
      const names = (await context.db.listCollections().toArray())
        .map(({ name }) => name)
        .filter((name) => !name.startsWith('system.'))
        .toSorted((a, b) => a.localeCompare(b));
      expect(snapshot.collections.map(({ name }) => name)).toEqual(names);
    });

    it('gives up when the collections change during every attempt', async () => {
      let created = 0;
      const reader = readerWith(async (collection) => {
        if (collection !== 'users') return;
        created += 1;
        await context.db.createCollection(`new-${created}`);
      });

      await expect(reader.read(unlimited())).rejects.toThrow(
        UnstableSnapshotException
      );
      expect(created).toBe(3);
    });
  });

  describe('interruption', () => {
    it('does not start when it is already aborted', async () => {
      const reason = new TypeError('stop');

      await expect(readerWith().read(AbortSignal.abort(reason))).rejects.toBe(
        reason
      );
    });

    it('ends when it is aborted during the read', async () => {
      const controller = new AbortController();
      const read: string[] = [];
      const reader = readerWith((collection) => {
        read.push(collection);
        controller.abort(new TypeError('stop'));
        return Promise.resolve();
      });

      await expect(reader.read(controller.signal)).rejects.toThrow('stop');
      expect(read).toEqual(['beds']);
    });
  });
});
