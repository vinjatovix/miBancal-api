jest.mock('../../../src/shared/infrastructure/config/loadEnvFile.js', () => ({
  loadEnvFile: jest.fn()
}));

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import {
  isRestoredDatabase,
  loadAccountsConfig,
  loadDeleteRestoredConfig,
  loadProductionLoadConfig,
  loadRestoreConfig,
  type RecoveryConfig
} from '../../../src/apps/recovery/config/recoveryConfig.js';
import { loadEnvFile } from '../../../src/shared/infrastructure/config/loadEnvFile.js';

const LOCAL_URI = 'mongodb://root:sekret@localhost:27017/?authSource=admin';
const PRODUCTION_URI = 'mongodb+srv://owner:sekret@new.example/agro';
const STORAGE = {
  endpoint: 'https://account.eu.r2.example',
  bucket: 'copies',
  accessKeyId: 'key-id',
  secretAccessKey: 'key-secret'
};

describe('recoveryConfig', () => {
  const originalEnv = process.env;
  let folder: string;
  let keyFile: string;

  beforeAll(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'recovery-'));
    keyFile = path.join(folder, 'key.txt');
    writeFileSync(keyFile, 'content of the key file');
  });

  beforeEach(() => {
    process.env = {
      BACKUP_LOCAL_MONGO_URI: LOCAL_URI,
      RECOVERY_MONGO_URI: PRODUCTION_URI,
      BACKUP_AGE_IDENTITY_FILE: keyFile,
      BACKUP_S3_ENDPOINT: STORAGE.endpoint,
      BACKUP_S3_BUCKET: STORAGE.bucket,
      BACKUP_S3_ACCESS_KEY_ID: STORAGE.accessKeyId,
      BACKUP_S3_SECRET_ACCESS_KEY: STORAGE.secretAccessKey
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  const failureOf = (load: () => RecoveryConfig): string => {
    try {
      load();
    } catch (error: unknown) {
      return error instanceof Error ? `${error.message}${error.stack}` : '';
    }
    throw new TypeError('The configuration was accepted');
  };

  it('restores into its own local database', () => {
    expect(loadRestoreConfig()).toEqual({
      target: {
        mongoUri: LOCAL_URI,
        host: 'localhost:27017',
        database: 'agro_restore',
        isLocal: true
      },
      copySource: {
        storage: STORAGE,
        identityFile: 'content of the key file'
      }
    });
  });

  it.each([
    ['BACKUP_LOCAL_MONGO_URI', LOCAL_URI, loadRestoreConfig],
    ['BACKUP_LOCAL_MONGO_URI', LOCAL_URI, loadDeleteRestoredConfig],
    ['RECOVERY_MONGO_URI', PRODUCTION_URI, loadProductionLoadConfig],
    ['RECOVERY_MONGO_URI', PRODUCTION_URI, loadAccountsConfig]
  ])('takes %s from the file of variables', (variable, value, load) => {
    delete process.env[variable];
    jest.mocked(loadEnvFile).mockImplementationOnce(() => {
      process.env[variable] = value;
    });

    expect(load().target.mongoUri).toBe(value);
  });

  it('never takes the name of the local database from the URI', () => {
    process.env.BACKUP_LOCAL_MONGO_URI = 'mongodb://localhost:27017/agro';

    expect(loadRestoreConfig('old1').target.database).toBe('agro_restore_old1');
  });

  it.each(['', 'Old', 'old_1', 'old-1', 'a'.repeat(21), '../agro'])(
    'refuses the label "%s"',
    (label) => {
      expect(failureOf(() => loadRestoreConfig(label))).toContain('--as');
    }
  );

  it.each([
    'mongodb://127.0.0.1:27017',
    'mongodb://[::1]:27017',
    'mongodb://localhost',
    'mongodb://localhost:27017/?replicaSet=rs0'
  ])('accepts %s as local', (uri) => {
    process.env.BACKUP_LOCAL_MONGO_URI = uri;

    expect(loadDeleteRestoredConfig().target.isLocal).toBe(true);
  });

  it.each([
    'mongodb://root:sekret@db.example:27017',
    'mongodb+srv://root:sekret@localhost',
    'mongodb://root:sekret@localhost:27017,db.example:27017',
    'mongodb://root:sekret@localhost.example:27017',
    'mongodb://root:sekret@127.0.0.10:27017',
    'mongodb://localhost:27017@db.example/agro',
    'mongodb://root:sekret@db.example/localhost',
    'mongodb://root:sekret@localhost:27017,127.0.0.1:27018/?replicaSet=rs0'
  ])('refuses %s, which is not one local server, without showing it', (uri) => {
    process.env.BACKUP_LOCAL_MONGO_URI = uri;

    for (const load of [loadRestoreConfig, loadDeleteRestoredConfig]) {
      const failure = failureOf(() => load());
      expect(failure).toContain('BACKUP_LOCAL_MONGO_URI');
      expect(failure).not.toMatch(/root:|sekret|db\.example/);
    }
  });

  it('gives the server and the database of the replacement', () => {
    const target = {
      mongoUri: PRODUCTION_URI,
      host: 'new.example',
      database: 'agro',
      isLocal: false
    };

    expect(loadProductionLoadConfig()).toMatchObject({
      target,
      copySource: { storage: STORAGE }
    });
    expect(loadAccountsConfig()).toEqual({ target });
  });

  it('refuses a replacement without the name of its database, without showing the URI', () => {
    process.env.RECOVERY_MONGO_URI = 'mongodb+srv://owner:sekret@new.example/';

    for (const load of [loadProductionLoadConfig, loadAccountsConfig]) {
      const failure = failureOf(load);
      expect(failure).toMatch(/RECOVERY_MONGO_URI.*name of the database/);
      expect(failure).not.toMatch(/owner|sekret/);
    }
  });

  it('asks each command only for its own variables', () => {
    process.env = { BACKUP_LOCAL_MONGO_URI: LOCAL_URI };
    expect(() => loadDeleteRestoredConfig()).not.toThrow();
    expect(failureOf(loadAccountsConfig)).toContain('RECOVERY_MONGO_URI');

    process.env = { RECOVERY_MONGO_URI: PRODUCTION_URI };
    expect(() => loadAccountsConfig()).not.toThrow();
    expect(failureOf(loadProductionLoadConfig)).toContain('BACKUP_S3_ENDPOINT');
    expect(failureOf(() => loadRestoreConfig())).toContain(
      'BACKUP_LOCAL_MONGO_URI'
    );
  });

  it('names the variable of a key file that cannot be read', () => {
    process.env.BACKUP_AGE_IDENTITY_FILE = path.join(folder, 'missing.txt');

    expect(failureOf(() => loadRestoreConfig())).toContain(
      'BACKUP_AGE_IDENTITY_FILE'
    );
  });

  it.each([
    ['agro_restore', true],
    ['agro_restore_old1', true],
    ['agro_restored', false],
    ['agro_restore_', false],
    ['agro_restore_Old', false],
    ['my_agro_restore', false],
    ['agro', false]
  ])('says whether %s holds restored data: %s', (name, expected) => {
    expect(isRestoredDatabase(name)).toBe(expected);
  });
});
