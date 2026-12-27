import type { Collection } from 'mongodb';

import { up as createUserSessions } from '../../../migrations/scripts/20261225120000-create-user-sessions-collection.js';
import { LoadDatabaseCopy } from '../../../src/Contexts/Backups/application/services/LoadDatabaseCopy.js';
import { MakeDatabaseCopy } from '../../../src/Contexts/Backups/application/services/MakeDatabaseCopy.js';
import { OpenDatabaseCopy } from '../../../src/Contexts/Backups/application/services/OpenDatabaseCopy.js';
import { CopyNotDecryptedException } from '../../../src/Contexts/Backups/domain/index.js';
import { AgeCopyDecrypter } from '../../../src/Contexts/Backups/infrastructure/AgeCopyDecrypter.js';
import {
  AgeCopyEncrypter,
  MongoSnapshotReader,
  S3CopyStorage,
  TarCopyPackage
} from '../../../src/Contexts/Backups/infrastructure/index.js';
import { MongoCopyLoader } from '../../../src/Contexts/Backups/infrastructure/MongoCopyLoader.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { AccountSessions } from '../Auth/application/__fixtures__/accountSessions.js';
import { fakeLogger } from '../shared/infrastructure/mailer/fakeLogger.js';
import { ageKeyPair, type AgeKeyPair } from './__fixtures__/ageKeyPair.js';
import { dropEverything } from './__fixtures__/dropEverything.js';
import {
  type S3StubServer,
  startS3StubServer,
  type StoredObject
} from './__fixtures__/s3StubServer.js';

type Text = { _id: string } & Record<string, unknown>;

type StoredCollection = {
  name: string;
  documents: string[];
  indexes: string[];
};

let context: DbTestContext;
let stub: S3StubServer;
let storage: S3CopyStorage;
let keyPair: AgeKeyPair;

const texts = (name: string): Collection<Text> =>
  context.db.collection<Text>(name);

const seed = async (): Promise<void> => {
  await texts('users').insertMany([
    { _id: 'user-1', email: 'grower@example.com', at: new Date(0) },
    { _id: 'user-2', email: 'other@example.com', nested: { list: [1, 2.5] } }
  ]);
  await texts('users').createIndexes([
    { key: { email: 1 }, name: 'unique_email', unique: true }
  ]);
  await texts('plants').insertOne({ _id: 'plant-1', name: 'tomato' });
  await texts('plants').createIndexes([
    {
      key: { name: 1 },
      name: 'name_es',
      collation: { locale: 'es', strength: 1 }
    }
  ]);
  await texts('outbox').insertMany([
    { _id: 'pending' },
    { _id: 'delivered', processedAt: new Date() }
  ]);
  await texts('outbox').createIndexes([
    { key: { processedAt: 1 }, name: 'expiry', expireAfterSeconds: 7_776_000 }
  ]);
  await context.db.createCollection('empty');
};

const storedCollection = async (name: string): Promise<StoredCollection> => {
  const toHex = (raw: unknown): string =>
    Buffer.from(raw as Uint8Array).toString('hex');
  const documents: unknown[] = await context.db
    .collection(name)
    .find({}, { raw: true, sort: { _id: 1 } })
    .toArray();
  const indexes: unknown[] = await context.db
    .collection(name)
    .listIndexes({ raw: true })
    .toArray();

  return {
    name,
    documents: documents.map(toHex),
    indexes: indexes.map(toHex).toSorted((a, b) => a.localeCompare(b))
  };
};

const storedDatabase = async (): Promise<StoredCollection[]> => {
  const collections = await context.db.listCollections().toArray();
  const names = collections
    .map(({ name }) => name)
    .filter((name) => !name.startsWith('system.'))
    .toSorted((a, b) => a.localeCompare(b));

  return Promise.all(names.map(storedCollection));
};

const makeCopy = async (): Promise<void> => {
  await new MakeDatabaseCopy({
    snapshotReader: new MongoSnapshotReader({
      DBClient: context.client,
      db: context.db
    }),
    copyPackage: new TarCopyPackage(),
    copyEncrypter: new AgeCopyEncrypter({ recipient: keyPair.recipient }),
    copyStorage: storage,
    logger: fakeLogger(),
    now: () => new Date(),
    randomPart: () => '1f2e3d4c',
    appVersion: '2.1.0',
    safeError: (error) => error as Error
  }).execute({ dryRun: false, signal: new AbortController().signal });
};

const loadCopy = async (identityFile = keyPair.identity): Promise<void> => {
  await new LoadDatabaseCopy({
    openDatabaseCopy: new OpenDatabaseCopy({
      copyStorage: storage,
      copyDecrypter: new AgeCopyDecrypter({ identityFile }),
      copyPackage: new TarCopyPackage()
    }),
    copyLoader: new MongoCopyLoader({ db: context.db })
  }).execute();
};

const theOnlyObject = (): StoredObject => {
  const [object] = [...stub.objects.values()];
  if (object === undefined) throw new TypeError('No copy was stored');

  return object;
};

beforeAll(async () => {
  context = await createDbTestContext();
  stub = await startS3StubServer();
  storage = new S3CopyStorage({
    endpoint: stub.endpoint,
    bucket: 'copies',
    accessKeyId: 'key-id',
    secretAccessKey: 'key-secret'
  });
  keyPair = await ageKeyPair();
});

beforeEach(async () => {
  stub.objects.clear();
  await dropEverything(context.db);
  await seed();
});

afterAll(async () => {
  try {
    await dropEverything(context.db);
  } finally {
    storage.close();
    await stub.close();
    await context.close();
  }
});

describe('a copy of the database, from its creation to its load', () => {
  it('gives back the same documents, byte by byte, and the same indexes', async () => {
    await texts('outbox').deleteOne({ _id: 'delivered' });
    const before = await storedDatabase();

    await makeCopy();
    await dropEverything(context.db);
    await loadCopy();

    await expect(storedDatabase()).resolves.toEqual(before);
  });

  it('holds the events that wait to be sent and none of the delivered ones', async () => {
    await makeCopy();
    await dropEverything(context.db);
    await loadCopy();

    const events = await texts('outbox').find().toArray();
    expect(events.map(({ _id }) => _id)).toEqual(['pending']);
  });

  it('restores no session, so that nobody put out after the copy comes back', async () => {
    await createUserSessions(context.db);
    const accounts = new AccountSessions(context.db);
    const user = await accounts.storeAccount();
    const [closedLater, open] = [
      await accounts.signIn(user),
      await accounts.signIn(user)
    ];

    await makeCopy();
    await accounts.signOut(closedLater);
    await dropEverything(context.db);
    await loadCopy();

    const { documents, indexes } = await storedCollection('user_sessions');
    expect(documents).toEqual([]);
    expect(indexes).toHaveLength(3);
    await expect(accounts.isServed(closedLater)).resolves.toBe(false);
    await expect(accounts.isServed(open)).resolves.toBe(false);
    await expect(accounts.isServed(await accounts.signIn(user))).resolves.toBe(
      true
    );
  });

  it('stores nothing that can be read without the key', async () => {
    await makeCopy();

    expect(theOnlyObject().body.toString('latin1')).not.toMatch(
      /grower|example|tomato/
    );
  });

  describe('when the copy cannot be opened', () => {
    beforeEach(async () => {
      await makeCopy();
      await dropEverything(context.db);
    });

    it('writes nothing with another key', async () => {
      const other = await ageKeyPair();

      await expect(loadCopy(other.identity)).rejects.toBeInstanceOf(
        CopyNotDecryptedException
      );
      await expect(storedDatabase()).resolves.toEqual([]);
    });

    it('writes nothing from a cut file', async () => {
      const object = theOnlyObject();
      object.body = object.body.subarray(0, -10);

      await expect(loadCopy()).rejects.toBeInstanceOf(
        CopyNotDecryptedException
      );
      await expect(storedDatabase()).resolves.toEqual([]);
    });

    it('writes nothing from a file with a changed byte', async () => {
      const { body } = theOnlyObject();
      const middle = body.length - 100;
      body[middle] = (body[middle] ?? 0) ^ 1;

      await expect(loadCopy()).rejects.toBeInstanceOf(
        CopyNotDecryptedException
      );
      await expect(storedDatabase()).resolves.toEqual([]);
    });
  });
});
