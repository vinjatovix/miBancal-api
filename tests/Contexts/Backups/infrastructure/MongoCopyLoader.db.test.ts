import {
  Binary,
  BSONRegExp,
  type Document,
  Double,
  Int32,
  Long,
  serialize,
  UUID
} from 'bson';
import type { Collection } from 'mongodb';

import type {
  CopiedCollection,
  PackagedCollection
} from '../../../../src/Contexts/Backups/application/index.js';
import {
  CopyLoadFailedException,
  TargetNotEmptyException
} from '../../../../src/Contexts/Backups/domain/index.js';
import { MongoCopyLoader } from '../../../../src/Contexts/Backups/infrastructure/MongoCopyLoader.js';
import { MongoSnapshotReader } from '../../../../src/Contexts/Backups/infrastructure/MongoSnapshotReader.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { packagedCollection } from '../__fixtures__/copies.js';
import { dropEverything } from '../__fixtures__/dropEverything.js';

type Text = { _id: string } & Record<string, unknown>;

const ID_INDEX = { v: 2, key: { _id: 1 }, name: '_id_' };
const METADATA = JSON.stringify({ options: {}, indexes: [ID_INDEX] });

let context: DbTestContext;

const texts = (name: string): Collection<Text> =>
  context.db.collection<Text>(name);

const loader = (): MongoCopyLoader => new MongoCopyLoader({ db: context.db });

const readAll = async (): Promise<readonly CopiedCollection[]> => {
  const { collections } = await new MongoSnapshotReader({
    DBClient: context.client,
    db: context.db
  }).read(new AbortController().signal);

  return collections;
};

const toPackaged = ({
  name,
  metadata,
  documents
}: CopiedCollection): PackagedCollection => ({
  name,
  metadata,
  documents: documents.map(({ bytes }) => bytes)
});

const storedHex = (collections: readonly CopiedCollection[]): unknown =>
  collections.map(({ name, documents }) => [
    name,
    documents.map(({ bytes }) => Buffer.from(bytes).toString('hex'))
  ]);

/** Without the identity of the collection, which is always a new one. */
const structureOf = (collections: readonly CopiedCollection[]): unknown =>
  collections.map(({ metadata }) => {
    const { uuid: _uuid, ...structure } = JSON.parse(metadata) as Document;
    return structure;
  });

/** Reads what is stored, empties the database and loads it again. */
const copyAndLoad = async () => {
  const before = await readAll();
  await dropEverything(context.db);
  const loaded = await loader().load(before.map(toPackaged));

  return { before, after: await readAll(), loaded };
};

beforeAll(async () => {
  context = await createDbTestContext();
});

beforeEach(async () => {
  await dropEverything(context.db);
});

afterAll(async () => {
  try {
    await dropEverything(context.db);
  } finally {
    await context.close();
  }
});

describe('MongoCopyLoader', () => {
  it('gives back every type of value byte by byte', async () => {
    await context.db.collection<{ _id: UUID } & Document>('typed').insertOne({
      _id: new UUID(),
      double: new Double(1),
      integer: new Int32(1),
      long: Long.fromNumber(1),
      date: new Date('2026-12-25T03:15:00.000Z'),
      binary: new Binary(Buffer.from('bytes')),
      pattern: new BSONRegExp('^a', 'i'),
      nested: { list: [new Double(2), { deep: 'text' }] },
      nothing: null
    });

    const { before, after } = await copyAndLoad();

    expect(storedHex(after)).toEqual(storedHex(before));
  });

  it('gives back the options and the indexes, and an empty collection', async () => {
    await context.db.createCollection('empty', {
      collation: { locale: 'es', strength: 1 }
    });
    await texts('users').insertOne({ _id: 'user-1', email: 'a@example.com' });
    await texts('users').createIndexes([
      { key: { email: 1 }, name: 'unique_email', unique: true },
      {
        key: { token: 1, at: -1 },
        name: 'partial_token',
        unique: true,
        partialFilterExpression: { token: { $exists: true } }
      },
      {
        key: { name: 1 },
        name: 'name_es',
        collation: { locale: 'es', strength: 1 }
      }
    ]);

    const { before, after, loaded } = await copyAndLoad();

    expect(structureOf(after)).toEqual(structureOf(before));
    expect(loaded).toEqual([
      { name: 'empty', documents: 0, indexes: 1 },
      { name: 'users', documents: 1, indexes: 4 }
    ]);
  });

  it('counts the documents that a TTL index is about to delete', async () => {
    await texts('expiring').insertMany([
      { _id: 'expired', at: new Date(0) },
      { _id: 'current', at: new Date() }
    ]);
    const before = await readAll();
    await texts('expiring').createIndexes([
      { key: { at: 1 }, name: 'expiry', expireAfterSeconds: 60 }
    ]);
    const [withIndex] = await readAll();
    await dropEverything(context.db);

    const loaded = await loader().load([
      {
        ...toPackaged(before[0] as CopiedCollection),
        metadata: withIndex?.metadata ?? ''
      }
    ]);

    expect(loaded).toEqual([{ name: 'expiring', documents: 2, indexes: 2 }]);
  });

  it('creates no index until the documents of every collection are loaded', async () => {
    const withExpiry = JSON.stringify({
      options: {},
      indexes: [
        ID_INDEX,
        { v: 2, key: { at: 1 }, name: 'expiry', expireAfterSeconds: 60 }
      ]
    });

    await expect(
      loader().load([
        packagedCollection({
          name: 'expiring',
          documents: [serialize({ _id: 'expired', at: new Date(0) })],
          metadata: withExpiry
        }),
        packagedCollection({
          documents: [serialize({ _id: 1 }), serialize({ _id: 1 })],
          metadata: METADATA
        })
      ])
    ).rejects.toThrow(/users.*11000/);

    const indexes = await texts('expiring').listIndexes().toArray();
    expect(indexes.map(({ name }) => name as string)).toEqual(['_id_']);
  });

  it('fails when the database holds another number of documents than the copy', async () => {
    const users = texts('users');
    jest.spyOn(users, 'countDocuments').mockResolvedValue(1);
    const db = Object.create(context.db) as typeof context.db;
    jest.spyOn(db, 'collection').mockReturnValue(users as never);

    await expect(
      new MongoCopyLoader({ db }).load([
        packagedCollection({
          documents: [serialize({ _id: 1 }), serialize({ _id: 2 })],
          metadata: METADATA
        })
      ])
    ).rejects.toThrow(/users.*1 documents instead of 2/);
  });

  it('loads more documents than one insertion holds', async () => {
    const documents = Array.from({ length: 2_500 }, (_, index) =>
      serialize({ _id: index })
    );

    const loaded = await loader().load([
      packagedCollection({ name: 'many', documents, metadata: METADATA })
    ]);

    expect(loaded).toEqual([{ name: 'many', documents: 2_500, indexes: 1 }]);
    await expect(texts('many').countDocuments()).resolves.toBe(2_500);
  });

  it('accepts only a target without collections', async () => {
    await expect(loader().assertTargetIsEmpty()).resolves.toBeUndefined();

    await context.db.createCollection('anything');

    await expect(loader().assertTargetIsEmpty()).rejects.toBeInstanceOf(
      TargetNotEmptyException
    );
  });

  it('refuses a target that has only a view', async () => {
    await context.db.createCollection('some_beds', {
      viewOn: 'beds',
      pipeline: []
    });

    await expect(loader().assertTargetIsEmpty()).rejects.toBeInstanceOf(
      TargetNotEmptyException
    );
  });

  it('accepts a target whose last view was dropped', async () => {
    await context.db.createCollection('some_beds', {
      viewOn: 'beds',
      pipeline: []
    });
    await context.db.dropCollection('some_beds');

    await expect(loader().assertTargetIsEmpty()).resolves.toBeUndefined();
  });

  it('reports a refused document by its collection and code, and never by its value', async () => {
    const email = 'grower@example.com';
    const documents = [
      serialize({ _id: email, n: 1 }),
      serialize({ _id: email, n: 2 })
    ];

    const failure: unknown = await loader()
      .load([packagedCollection({ documents, metadata: METADATA })])
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(CopyLoadFailedException);
    const { message, stack, cause } = failure as Error;
    expect(message).toMatch(/users.*11000.*incomplete/);
    expect(`${message}${stack}`).not.toContain(email);
    expect(cause).toBeUndefined();
  });

  it('fails when an index cannot be created', async () => {
    const metadata = JSON.stringify({
      options: {},
      indexes: [
        ID_INDEX,
        { v: 2, key: { n: 1 }, name: 'unique_n', unique: true }
      ]
    });

    await expect(
      loader().load([
        packagedCollection({
          documents: [serialize({ _id: 1, n: 1 }), serialize({ _id: 2, n: 1 })],
          metadata
        })
      ])
    ).rejects.toThrow(/users.*11000/);
  });

  it('fails when the server gives other indexes than those of the copy', async () => {
    const metadata = JSON.stringify({
      options: {},
      indexes: [{ ...ID_INDEX, key: { _id: -1 } }]
    });

    await expect(
      loader().load([packagedCollection({ documents: [], metadata })])
    ).rejects.toThrow(/indexes/);
  });
});
