import type { CopyToStore } from '../../../../src/Contexts/Backups/application/index.js';
import {
  CopyNotStoredException,
  InvalidRecordCountsException,
  RecordCounts
} from '../../../../src/Contexts/Backups/domain/index.js';
import { S3CopyStorage } from '../../../../src/Contexts/Backups/infrastructure/S3CopyStorage.js';
import { recordCounts } from '../__fixtures__/copies.js';
import {
  type S3StubServer,
  startS3StubServer
} from '../__fixtures__/s3StubServer.js';

const NAME = 'agro-20261225T031500Z-1f2e3d4c.tar.gz.age';
const CONTENT = Buffer.from('encrypted copy');
const CONTENT_MD5 = 'afL0kQNxqujRXfNJIdxSaQ==';

const copy = (overrides: Partial<CopyToStore> = {}): CopyToStore => ({
  name: NAME,
  content: CONTENT,
  counts: RecordCounts.fromPrimitives(recordCounts({ beds: 7 })),
  ...overrides
});

const unlimited = (): AbortSignal => new AbortController().signal;

describe('S3CopyStorage', () => {
  let server: S3StubServer;
  let storage: S3CopyStorage;

  beforeEach(async () => {
    server = await startS3StubServer();
    storage = new S3CopyStorage({
      endpoint: server.endpoint,
      bucket: 'copies',
      accessKeyId: 'test-key-id',
      secretAccessKey: 'test-secret'
    });
  });

  afterEach(async () => {
    storage.close();
    await server.close();
  });

  const putRequests = () =>
    server.requests.filter(({ operation }) => operation === 'put');

  describe('storing a copy', () => {
    it('stores the content with its counts', async () => {
      await storage.store(copy(), unlimited());

      expect([...server.objects.keys()]).toEqual([NAME]);
      expect(server.objects.get(NAME)).toEqual({
        body: CONTENT,
        metadata: {
          accounts: '100',
          locations: '100',
          beds: '7',
          plants: '100'
        }
      });
    });

    it('never replaces an object, and protects the transfer with one checksum that R2 supports', async () => {
      await storage.store(copy(), unlimited());

      const headers = putRequests()[0]?.headers ?? {};
      expect(headers['if-none-match']).toBe('*');
      expect(headers['content-md5']).toBe(CONTENT_MD5);
      expect(
        Object.keys(headers).filter((name) => name.includes('checksum'))
      ).toEqual([]);
    });

    it('fails with the reason of the storage when it refuses the upload', async () => {
      server.uploadFault = 'refuse';

      await expect(storage.store(copy(), unlimited())).rejects.toMatchObject({
        name: 'AccessDenied'
      });

      expect(server.objects.size).toBe(0);
    });

    it('fails when the connection is cut during every upload', async () => {
      server.uploadFault = 'cut';

      await expect(storage.store(copy(), unlimited())).rejects.toThrow(
        /socket hang up/
      );

      expect(server.objects.size).toBe(0);
    });

    it('fails when the storage holds another size', async () => {
      server.uploadFault = 'shorten';

      await expect(storage.store(copy(), unlimited())).rejects.toThrow(
        CopyNotStoredException
      );
    });

    it('accepts a copy that was stored although its first answer was lost', async () => {
      server.uploadFault = 'losesFirstAnswer';

      await storage.store(copy(), unlimited());

      expect(putRequests().length).toBeGreaterThan(1);
      expect(server.objects.get(NAME)?.body).toEqual(CONTENT);
    });

    it('fails when another content already has the name', async () => {
      server.objects.set(NAME, { body: Buffer.from('other'), metadata: {} });

      await expect(storage.store(copy(), unlimited())).rejects.toThrow(
        CopyNotStoredException
      );
    });

    it.each(['put', 'head'] as const)(
      'ends with the abort when the %s gets no answer',
      async (operation) => {
        server.silent.add(operation);

        await expect(
          storage.store(copy(), AbortSignal.timeout(100))
        ).rejects.toThrow();
      }
    );

    it('stores nothing when it is aborted during a slow upload', async () => {
      server.delayMs = 300;

      await expect(
        storage.store(copy(), AbortSignal.timeout(50))
      ).rejects.toThrow();
      await new Promise((resolve) => {
        setTimeout(resolve, 2 * server.delayMs);
      });

      expect(server.objects.size).toBe(0);
    });
  });

  describe('listing', () => {
    it('gives the names of every page', async () => {
      server.pageSize = 2;
      const names = ['a', 'b', 'c', 'd', 'e'];
      for (const name of names) {
        server.objects.set(name, { body: CONTENT, metadata: {} });
      }

      await expect(storage.listNames(unlimited())).resolves.toEqual(names);
    });

    it('gives nothing for an empty bucket', async () => {
      await expect(storage.listNames(unlimited())).resolves.toEqual([]);
    });

    it('ends with the abort when there is no answer', async () => {
      server.silent.add('list');

      await expect(
        storage.listNames(AbortSignal.timeout(100))
      ).rejects.toThrow();
    });
  });

  describe('reading the counts', () => {
    it('gives those of a stored copy', async () => {
      const stored = copy();
      await storage.store(stored, unlimited());

      const counts = await storage.readCounts(NAME, unlimited());

      expect(counts.toPrimitives()).toEqual(stored.counts.toPrimitives());
    });

    it('fails when the object has none', async () => {
      server.objects.set(NAME, { body: CONTENT, metadata: {} });

      await expect(storage.readCounts(NAME, unlimited())).rejects.toThrow(
        InvalidRecordCountsException
      );
    });

    it('ends with the abort when there is no answer', async () => {
      server.silent.add('head');

      await expect(
        storage.readCounts(NAME, AbortSignal.timeout(100))
      ).rejects.toThrow();
    });
  });

  describe('downloading', () => {
    it('gives the stored content', async () => {
      await storage.store(copy(), unlimited());

      const content = await storage.download(NAME);

      expect(Buffer.from(content)).toEqual(CONTENT);
    });

    it('fails for a name that is not stored', async () => {
      await expect(storage.download(NAME)).rejects.toThrow();
    });
  });
});
