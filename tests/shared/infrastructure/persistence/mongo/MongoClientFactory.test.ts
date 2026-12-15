import { inspect } from 'node:util';

import type { MongoConfig } from '../../../../../src/shared/infrastructure/persistence/mongo/interfaces/index.js';
import { MongoClientFactory } from '../../../../../src/shared/infrastructure/persistence/mongo/MongoClientFactory.js';
import type * as RecordedLogger from '../../../../Contexts/Auth/application/__fixtures__/recordedLogger.js';
import { recordedLogger } from '../../../../Contexts/Auth/application/__fixtures__/recordedLogger.js';
import { seeded } from '../../../../Contexts/shared/plugins/masking/__fixtures__/seededValues.js';

jest.mock('../../../../../src/Contexts/shared/plugins/logger.plugin.js', () =>
  jest
    .requireActual<typeof RecordedLogger>(
      '../../../../Contexts/Auth/application/__fixtures__/recordedLogger.js'
    )
    .loggerPluginMock()
);

const createIndex = jest.fn();
const collection = jest.fn(() => ({ createIndex }));
const db = jest.fn(() => ({ collection }));
const connect = jest.fn(() => Promise.resolve());
const close = jest.fn(() => Promise.resolve());

jest.mock('mongodb', () => ({
  MongoClient: jest.fn(() => ({ connect, close, db }))
}));

const RETRY_INTERVAL_MS = 5000;
const MAX_ATTEMPTS = 3;

const { MongoClient: mockMongoClient } = jest.requireMock<{
  MongoClient: jest.Mock;
}>('mongodb');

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
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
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

  it('should log the connection through the logger', async () => {
    const consoleSpies = ['info', 'warn', 'error'].map((method) =>
      jest.spyOn(console, method as 'info')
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
      jest.useFakeTimers();
      connect.mockRejectedValue(failure);
      const refused = expect(
        MongoClientFactory.createClient('failing-ctx', buildConfig())
      ).rejects.toBe(failure);
      await jest.runAllTimersAsync();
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
        jest.spyOn(console, method as 'info')
      );

      await failEveryAttempt();

      consoleSpies.forEach((spy) => expect(spy).not.toHaveBeenCalled());
      expect(inspect(consoleSpies.map((spy) => spy.mock.calls))).not.toContain(
        seeded.email
      );
    });
  });
});
