import { inspect } from 'node:util';

import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import type { MongoConfig } from '../../../../../src/shared/infrastructure/persistence/mongo/interfaces/index.js';
import { MongoClientFactory } from '../../../../../src/shared/infrastructure/persistence/mongo/MongoClientFactory.js';
import { seeded } from '../../../../Contexts/shared/plugins/masking/__fixtures__/seededValues.js';

const createIndex = jest.fn();
const collection = jest.fn(() => ({ createIndex }));
const db = jest.fn(() => ({ collection }));
const connect = jest.fn(() => Promise.resolve());
const close = jest.fn(() => Promise.resolve());

jest.mock('mongodb', () => ({
  MongoClient: jest.fn(() => ({ connect, close, db }))
}));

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

  it('should mask personal data in the final connection failure', async () => {
    jest.useFakeTimers();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const written = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const failure = new TypeError(`auth failed for ${seeded.email}`);
    connect.mockRejectedValue(failure);

    const refused = expect(
      MongoClientFactory.createClient('failing-ctx', buildConfig())
    ).rejects.toBe(failure);
    await jest.runAllTimersAsync();
    await refused;

    expect((written.mock.calls[0]?.[1] as Error).message).toBe(
      `auth failed for ${REDACTED}`
    );
    expect(inspect(written.mock.calls)).not.toContain(seeded.email);
  });
});
