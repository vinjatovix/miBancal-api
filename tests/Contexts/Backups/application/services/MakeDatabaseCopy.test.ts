import {
  type CopiedCollection,
  type CopyContent,
  type CopyToStore,
  type DatabaseSnapshot,
  MakeDatabaseCopy
} from '../../../../../src/Contexts/Backups/application/index.js';
import {
  CopyNotStoredException,
  CopyRunFailedException,
  EmptyDatabaseException,
  InvalidCopyPackageException,
  RecordCounts
} from '../../../../../src/Contexts/Backups/domain/index.js';
import {
  everythingLogged,
  fakeLogger
} from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { bsonDocument, recordCounts } from '../../__fixtures__/copies.js';

const STARTED = new Date('2026-12-25T03:15:00.000Z');
const ENDED = new Date('2026-12-25T03:15:02.340Z');
const NAME = 'agro-20261225T031500Z-1f2e3d4c.tar.gz.age';
const PACKED = Buffer.from('packed');
const ENCRYPTED = Buffer.from('encrypted');

const copiedCollection = (
  name: string,
  documents: Record<string, unknown>[],
  metadata = JSON.stringify({ indexes: [{ name: '_id_' }] })
): CopiedCollection => ({
  name,
  metadata,
  documents: documents.map((fields, index) => ({
    bytes: bsonDocument(index),
    fields: () => fields
  }))
});

const COLLECTIONS: CopiedCollection[] = [
  copiedCollection('beds', [{}, { deleted: false }, { deleted: true }]),
  copiedCollection('locations', [
    { status: 'active' },
    { status: 'deleted' },
    {}
  ]),
  copiedCollection('plant_instances', [{ status: 'removed' }]),
  copiedCollection('plants', [{}, {}, {}, {}]),
  copiedCollection(
    'users',
    [{ email: 'grower@example.com' }, {}],
    JSON.stringify({ indexes: [{ name: '_id_' }, { name: 'unique_email' }] })
  )
];

const buildHarness = (collections: CopiedCollection[] = COLLECTIONS) => {
  const steps: string[] = [];
  const step =
    <Arguments extends unknown[], Result>(name: string, result: Result) =>
    (..._arguments: Arguments): Promise<Result> => {
      steps.push(name);
      return Promise.resolve(result);
    };
  const read = jest.fn(
    step<[AbortSignal], DatabaseSnapshot>('read', {
      database: 'agro',
      serverVersion: '8.0.40',
      collections
    })
  );
  const pack = jest.fn(step<[CopyContent], Uint8Array>('pack', PACKED));
  const encrypt = jest.fn(step<[Uint8Array], Uint8Array>('encrypt', ENCRYPTED));
  const store = jest.fn(
    step<[CopyToStore, AbortSignal], void>('store', undefined)
  );
  const storage = {
    store,
    listNames: jest.fn((_signal: AbortSignal) => Promise.resolve<string[]>([])),
    readCounts: jest.fn((_name: string, _signal: AbortSignal) =>
      Promise.resolve(RecordCounts.fromPrimitives(recordCounts()))
    ),
    download: jest.fn()
  };
  const logger = fakeLogger();
  logger.info.mockImplementation((message) => {
    steps.push(message);
  });
  const now = jest
    .fn<Date, []>()
    .mockImplementationOnce(() => {
      steps.push('now');
      return STARTED;
    })
    .mockReturnValue(ENDED);
  const service = new MakeDatabaseCopy({
    snapshotReader: { read },
    copyPackage: { pack, open: jest.fn() },
    copyEncrypter: { encrypt },
    copyStorage: storage,
    logger,
    now,
    randomPart: () => '1f2e3d4c',
    appVersion: '2.1.0',
    safeError: (error) => new TypeError(`safe: ${String(error)}`)
  });
  const controller = new AbortController();

  return {
    steps,
    read,
    pack,
    encrypt,
    store,
    storage,
    logger,
    controller,
    run: (dryRun = false): Promise<void> =>
      service.execute({ dryRun, signal: controller.signal })
  };
};

const failureOf = async (run: Promise<void>): Promise<unknown> => {
  try {
    await run;
  } catch (error: unknown) {
    return error;
  }
  throw new TypeError('The run did not fail');
};

describe('MakeDatabaseCopy', () => {
  it('takes the time before the read, and says that a copy is stored only after the storage confirms it', async () => {
    const { steps, run } = buildHarness();

    await run();

    expect(steps).toEqual([
      'now',
      'read',
      'pack',
      'encrypt',
      'store',
      'Database backup stored',
      'Database backup had no earlier copy to compare'
    ]);
  });

  it('packs every collection with a manifest that describes them', async () => {
    const { read, pack, encrypt, controller, run } = buildHarness();

    await run();

    expect(read).toHaveBeenCalledWith(controller.signal);
    const content = pack.mock.calls[0]?.[0];
    expect(content?.manifest.toPrimitives()).toMatchObject({
      createdAt: STARTED.toISOString(),
      database: 'agro',
      serverVersion: '8.0.40',
      appVersion: '2.1.0'
    });
    expect(
      content?.manifest.collections.map(({ name, documents, indexes }) => ({
        name,
        documents,
        indexes
      }))
    ).toEqual([
      { name: 'beds', documents: 3, indexes: 1 },
      { name: 'locations', documents: 3, indexes: 1 },
      { name: 'plant_instances', documents: 1, indexes: 1 },
      { name: 'plants', documents: 4, indexes: 1 },
      { name: 'users', documents: 2, indexes: 2 }
    ]);
    expect(
      content?.collections.map(({ name, documents }) => [
        name,
        documents.length
      ])
    ).toEqual([
      ['beds', 3],
      ['locations', 3],
      ['plant_instances', 1],
      ['plants', 4],
      ['users', 2]
    ]);
    expect(encrypt).toHaveBeenCalledWith(PACKED);
  });

  it('stores the encrypted content with the records that are not deleted', async () => {
    const { store, controller, run } = buildHarness();

    await run();

    const [copy, signal] = store.mock.calls[0] ?? [];
    expect(copy?.name).toBe(NAME);
    expect(copy?.content).toBe(ENCRYPTED);
    expect(copy?.counts.toPrimitives()).toEqual({
      accounts: 2,
      locations: 2,
      beds: 2,
      plants: 1
    });
    expect(signal).toBe(controller.signal);
  });

  it('logs the result without personal data', async () => {
    const { logger, run } = buildHarness();

    await run();

    expect(logger.info).toHaveBeenCalledWith('Database backup stored', {
      copyName: NAME,
      sizeBytes: ENCRYPTED.length,
      collections: 5,
      documents: 13,
      durationSeconds: 2.3
    });
    expect(everythingLogged(logger)).not.toContain('grower@example.com');
  });

  it('ends a dry run after the encryption, without using the storage', async () => {
    const { steps, storage, logger, run } = buildHarness();

    await run(true);

    expect(steps).toEqual([
      'now',
      'read',
      'pack',
      'encrypt',
      'Database backup dry run ended'
    ]);
    expect(logger.info).toHaveBeenCalledWith('Database backup dry run ended', {
      sizeBytes: ENCRYPTED.length,
      collections: 5,
      documents: 13,
      durationSeconds: 2.3
    });
    for (const operation of Object.values(storage)) {
      expect(operation).not.toHaveBeenCalled();
    }
  });

  it.each(['users', 'plants'])(
    'refuses a database with nothing in %s',
    async (empty) => {
      const { store, pack, run } = buildHarness(
        COLLECTIONS.map((collection) =>
          collection.name === empty ? copiedCollection(empty, []) : collection
        )
      );

      const failure = await failureOf(run());

      expect(failure).toMatchObject({ stage: 'check' });
      expect((failure as CopyRunFailedException).cause).toBeInstanceOf(
        EmptyDatabaseException
      );
      expect(pack).not.toHaveBeenCalled();
      expect(store).not.toHaveBeenCalled();
    }
  );

  it.each(['not json', '{}'])(
    'stores nothing when the indexes of a collection are not known: %s',
    async (metadata) => {
      const { store, run } = buildHarness([
        ...COLLECTIONS,
        copiedCollection('zones', [], metadata)
      ]);

      const failure = await failureOf(run());

      expect(failure).toMatchObject({ stage: 'check' });
      expect((failure as CopyRunFailedException).cause).toBeInstanceOf(
        InvalidCopyPackageException
      );
      expect(store).not.toHaveBeenCalled();
    }
  );

  it.each(['read', 'pack', 'encrypt', 'store'] as const)(
    'names the stage when the %s fails, and says nothing about a stored copy',
    async (stage) => {
      const harness = buildHarness();
      const cause = new CopyNotStoredException('test');
      harness[stage].mockRejectedValue(cause);

      const failure = await failureOf(harness.run());

      expect(failure).toBeInstanceOf(CopyRunFailedException);
      expect(failure).toMatchObject({ stage, cause });
      expect(harness.logger.info).not.toHaveBeenCalled();
    }
  );

  it.each(['read', 'pack', 'encrypt', 'store'] as const)(
    'ends with the reason of the abort when the %s never ends',
    async (stage) => {
      const harness = buildHarness();
      const reason = new TypeError('too long');
      harness[stage].mockImplementation((): Promise<never> => {
        setImmediate(() => harness.controller.abort(reason));
        return new Promise(() => undefined);
      });

      const failure = await failureOf(harness.run());

      expect(failure).toMatchObject({ stage, cause: reason });
    }
  );

  it('does not read when it is already aborted', async () => {
    const { read, controller, run } = buildHarness();
    const reason = new TypeError('stopped');
    controller.abort(reason);

    const failure = await failureOf(run());

    expect(failure).toMatchObject({ stage: 'read', cause: reason });
    expect(read).not.toHaveBeenCalled();
  });

  describe('comparison with the previous copy', () => {
    const OLDER = 'agro-20261223T031500Z-ffffffff.tar.gz.age';
    const PREVIOUS = 'agro-20261224T031500Z-00000000.tar.gz.age';

    const buildWithPrevious = (
      counts: Partial<Record<'accounts' | 'beds', number>> = {}
    ) => {
      const harness = buildHarness();
      harness.storage.listNames.mockResolvedValue([PREVIOUS, OLDER, 'other']);
      harness.storage.readCounts.mockResolvedValue(
        RecordCounts.fromPrimitives({
          accounts: 2,
          locations: 2,
          beds: 2,
          plants: 1,
          ...counts
        })
      );
      return harness;
    };

    it('reads the counts of the most recent copy before the upload', async () => {
      const { storage, store, run } = buildWithPrevious();

      await run();

      expect(storage.readCounts).toHaveBeenCalledTimes(1);
      expect(storage.readCounts.mock.calls[0]?.[0]).toBe(PREVIOUS);
      expect(storage.readCounts.mock.invocationCallOrder[0]).toBeLessThan(
        store.mock.invocationCallOrder[0] ?? 0
      );
    });

    it('warns once for each kind that lost records, after the copy is stored', async () => {
      const { logger, store, run } = buildWithPrevious({
        accounts: 3,
        beds: 10
      });

      await run();

      expect(store).toHaveBeenCalledTimes(1);
      expect(logger.warn.mock.calls).toEqual([
        [
          'Database backup lost records',
          undefined,
          {
            copyName: NAME,
            recordKind: 'accounts',
            previousCount: 3,
            currentCount: 2
          }
        ],
        [
          'Database backup lost records',
          undefined,
          {
            copyName: NAME,
            recordKind: 'beds',
            previousCount: 10,
            currentCount: 2
          }
        ]
      ]);
      expect(logger.warn.mock.invocationCallOrder[0]).toBeGreaterThan(
        logger.info.mock.invocationCallOrder[0] ?? Infinity
      );
    });

    it('says nothing when no kind lost records', async () => {
      const { logger, run } = buildWithPrevious();

      await run();

      expect(logger.info).toHaveBeenCalledTimes(1);
      expect(logger.warn).not.toHaveBeenCalled();
      expect(logger.error).not.toHaveBeenCalled();
    });

    it('says that a first copy had none to compare with', async () => {
      const { logger, storage, run } = buildHarness();

      await run();

      expect(logger.info).toHaveBeenLastCalledWith(
        'Database backup had no earlier copy to compare',
        { copyName: NAME }
      );
      expect(storage.readCounts).not.toHaveBeenCalled();
    });

    it.each(['listNames', 'readCounts'] as const)(
      'stores the copy and reports a safe error when %s fails',
      async (operation) => {
        const { logger, storage, store, run } = buildWithPrevious();
        storage[operation].mockRejectedValue(new TypeError('no answer'));

        await run();

        expect(store).toHaveBeenCalledTimes(1);
        expect(logger.error.mock.calls).toEqual([
          [
            'Database backup could not be compared',
            new TypeError('safe: TypeError: no answer'),
            { copyName: NAME }
          ]
        ]);
      }
    );

    describe('when the storage does not answer', () => {
      beforeEach(() => {
        jest.useFakeTimers();
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      it.each(['listNames', 'readCounts'] as const)(
        'waits 30 seconds for %s and stores the copy',
        async (operation) => {
          const { logger, storage, store, run } = buildWithPrevious();
          storage[operation].mockReturnValue(
            new Promise<never>(() => undefined)
          );

          const running = run();
          await jest.advanceTimersByTimeAsync(29_999);
          expect(store).not.toHaveBeenCalled();
          await jest.advanceTimersByTimeAsync(1);
          await running;

          expect(store).toHaveBeenCalledTimes(1);
          expect(logger.error).toHaveBeenCalledWith(
            'Database backup could not be compared',
            expect.any(Error),
            { copyName: NAME }
          );
          const signal = storage[operation].mock.lastCall?.at(-1);
          expect(signal).toMatchObject({ aborted: true });
        }
      );

      it('counts a slow list in the same 30 seconds', async () => {
        const { storage, store, run } = buildWithPrevious();
        storage.listNames.mockImplementation(
          () =>
            new Promise((resolve) => {
              setTimeout(() => resolve([PREVIOUS]), 20_000);
            })
        );
        storage.readCounts.mockReturnValue(new Promise(() => undefined));

        const running = run();
        await jest.advanceTimersByTimeAsync(29_999);
        expect(storage.readCounts).toHaveBeenCalledTimes(1);
        expect(store).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1);
        await running;

        expect(store).toHaveBeenCalledTimes(1);
      });
    });

    it('fails, and stores nothing, when the run is stopped meanwhile', async () => {
      const { controller, storage, store, run } = buildWithPrevious();
      const reason = new TypeError('stopped');
      storage.listNames.mockImplementation((): Promise<never> => {
        setImmediate(() => controller.abort(reason));
        return new Promise(() => undefined);
      });

      const failure = await failureOf(run());

      expect(failure).toMatchObject({ stage: 'store', cause: reason });
      expect(store).not.toHaveBeenCalled();
    });
  });
});
