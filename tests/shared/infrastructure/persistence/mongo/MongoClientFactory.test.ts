import { inspect } from 'node:util';

import type { Mock } from 'vitest';

import type { MongoConfig } from '../../../../../src/shared/infrastructure/persistence/mongo/interfaces/index.js';
import { MongoClientFactory } from '../../../../../src/shared/infrastructure/persistence/mongo/MongoClientFactory.js';
import { recordedLogger } from '../../../../Contexts/Auth/application/__fixtures__/recordedLogger.js';
import { seeded } from '../../../../Contexts/shared/plugins/masking/__fixtures__/seededValues.js';

vi.mock(
  '../../../../../src/Contexts/shared/plugins/logger.plugin.js',
  async () =>
    (
      await import('../../../../Contexts/Auth/application/__fixtures__/recordedLogger.js')
    ).loggerPluginMock()
);

const createIndex = vi.fn();
const collection = vi.fn(() => ({ createIndex }));
const db = vi.fn(() => ({ collection }));
const connect = vi.fn(() => Promise.resolve());
const close = vi.fn(() => Promise.resolve());

vi.mock('mongodb', () => ({
  MongoClient: vi.fn(function MongoClient() {
    return { connect, close, db };
  })
}));

const RETRY_INTERVAL_MS = 5000;
const MAX_ATTEMPTS = 3;

const { MongoClient: mockMongoClient } =
  (await import('mongodb')) as unknown as { MongoClient: Mock };

const buildConfig = (): MongoConfig => ({
  connection: 'mongodb',
  url: 'localhost:27017',
  db: 'agro_test',
  username: '',
  password: '',
  appName: '',
  replicaSet: '',
  connectionString: 'mongodb://localhost:27017'
});

describe('MongoClientFactory', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    connect.mockImplementation(() => Promise.resolve());
  });

  afterAll(async () => {
    await MongoClientFactory.closeClient('indexes-ctx');
    await MongoClientFactory.closeClient('cached-ctx');
  });

  it('should only connect, never touching indexes', async () => {
    await MongoClientFactory.createClient('indexes-ctx', buildConfig());

    expect(connect).toHaveBeenCalledTimes(1);
    expect(db).not.toHaveBeenCalled();
    expect(collection).not.toHaveBeenCalled();
    expect(createIndex).not.toHaveBeenCalled();
  });

  it('should reuse the cached client of a context without reconnecting', async () => {
    const first = await MongoClientFactory.createClient(
      'cached-ctx',
      buildConfig()
    );
    connect.mockClear();

    const second = await MongoClientFactory.createClient(
      'cached-ctx',
      buildConfig()
    );

    expect(second).toBe(first);
    expect(connect).not.toHaveBeenCalled();
    expect(mockMongoClient).toHaveBeenCalledTimes(1);
  });

  it('should leave the credentials out of the missing connection string error', async () => {
    const config = {
      ...buildConfig(),
      password: seeded.secret,
      connectionString: ''
    };

    const refused: unknown = await MongoClientFactory.createClient(
      'unconfigured-ctx',
      config
    ).catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(Error);
    expect(inspect(refused)).not.toContain(seeded.secret);
  });

  it.each([
    ['the test environment', { NODE_ENV: 'test', VITEST: undefined }],
    ['the test runner', { NODE_ENV: 'production', VITEST: 'true' }]
  ])('should refuse a hosted database under %s', async (_case, environment) => {
    Object.entries(environment).forEach(([name, value]) =>
      vi.stubEnv(name, value)
    );

    await expect(
      MongoClientFactory.createClient('hosted-ctx', {
        ...buildConfig(),
        connectionString: 'mongodb+srv://cluster0.mongodb.net/agro'
      })
    ).rejects.toThrow(/test environment/);
    expect(connect).not.toHaveBeenCalled();
  });

  it('should log the connection through the logger', async () => {
    const consoleSpies = ['info', 'warn', 'error'].map((method) =>
      vi.spyOn(console, method as 'info')
    );

    await MongoClientFactory.createClient('logged-ctx', buildConfig());

    expect(recordedLogger.info).toHaveBeenCalledWith(
      'MongoDB client connected'
    );
    consoleSpies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
    await MongoClientFactory.closeClient('logged-ctx');
  });

  describe('when every connection attempt fails', () => {
    const failure = new TypeError(`auth failed for ${seeded.email}`);

    const failEveryAttempt = async (): Promise<void> => {
      vi.useFakeTimers();
      connect.mockRejectedValue(failure);
      const refused = expect(
        MongoClientFactory.createClient('failing-ctx', buildConfig())
      ).rejects.toBe(failure);
      await vi.runAllTimersAsync();
      await refused;
    };

    it('should warn once per retry with the error and the attempt', async () => {
      await failEveryAttempt();

      expect(recordedLogger.warn.mock.calls).toEqual(
        [1, 2].map((attempt) => [
          'MongoDB connection failed, retrying',
          failure,
          {
            attempt,
            maxAttempts: MAX_ATTEMPTS,
            retryInMs: RETRY_INTERVAL_MS
          }
        ])
      );
    });

    it('should log one error after the last attempt', async () => {
      await failEveryAttempt();

      expect(recordedLogger.error.mock.calls).toEqual([
        [
          'MongoDB connection failed after all attempts',
          failure,
          { maxAttempts: MAX_ATTEMPTS }
        ]
      ]);
    });

    it('should write nothing to the console', async () => {
      const consoleSpies = ['info', 'warn', 'error', 'log'].map((method) =>
        vi.spyOn(console, method as 'info')
      );

      await failEveryAttempt();

      consoleSpies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
      expect(inspect(consoleSpies.map((spy) => spy.mock.calls))).not.toContain(
        seeded.email
      );
    });
  });
});
