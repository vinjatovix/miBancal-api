jest.mock('../../../src/shared/infrastructure/config/loadEnvFile.js', () => ({
  loadEnvFile: jest.fn()
}));

import {
  dryRunFrom,
  loadDatabaseBackupConfig
} from '../../../src/apps/databaseBackup/config/databaseBackupConfig.js';
import { loadEnvFile } from '../../../src/shared/infrastructure/config/loadEnvFile.js';
import { ageKeyPair } from '../../Contexts/Backups/__fixtures__/ageKeyPair.js';

const MONGO_URI = 'mongodb://reader:p%40ss@db.example:27017/agro';

describe('databaseBackupConfig', () => {
  const originalEnv = process.env;
  let recipient: string;
  let privateKey: string;

  beforeAll(async () => {
    ({ recipient, identity: privateKey } = await ageKeyPair());
  });

  beforeEach(() => {
    process.env = {
      BACKUP_MONGO_URI: MONGO_URI,
      BACKUP_AGE_RECIPIENT: recipient,
      BACKUP_S3_ENDPOINT: 'https://account.eu.r2.example',
      BACKUP_S3_BUCKET: 'copies',
      BACKUP_S3_ACCESS_KEY_ID: 'key-id',
      BACKUP_S3_SECRET_ACCESS_KEY: 'key-secret'
    };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  const failureWith = (changes: NodeJS.ProcessEnv): string => {
    Object.assign(process.env, changes);
    try {
      loadDatabaseBackupConfig();
    } catch (error: unknown) {
      return error instanceof Error ? `${error.message}${error.stack}` : '';
    }
    throw new TypeError('The configuration was accepted');
  };

  it('reads its variables, with 15 minutes as the longest run', () => {
    expect(loadDatabaseBackupConfig()).toEqual({
      mongoUri: MONGO_URI,
      target: { host: 'db.example:27017', database: 'agro' },
      ageRecipient: recipient,
      storage: {
        endpoint: 'https://account.eu.r2.example',
        bucket: 'copies',
        accessKeyId: 'key-id',
        secretAccessKey: 'key-secret'
      },
      runMaxDurationMs: 900_000
    });
  });

  it('takes a variable from the file of variables', () => {
    delete process.env.BACKUP_S3_BUCKET;
    jest.mocked(loadEnvFile).mockImplementationOnce(() => {
      process.env.BACKUP_S3_BUCKET = 'from-file';
    });

    expect(loadDatabaseBackupConfig().storage.bucket).toBe('from-file');
  });

  it('does not take the database of the application when its own is missing', () => {
    delete process.env.BACKUP_MONGO_URI;

    expect(
      failureWith({ MONGO_URL: 'db.example', MONGO_DB: 'agro' })
    ).toContain('BACKUP_MONGO_URI');
  });

  it.each([
    'BACKUP_MONGO_URI',
    'BACKUP_AGE_RECIPIENT',
    'BACKUP_S3_ENDPOINT',
    'BACKUP_S3_BUCKET',
    'BACKUP_S3_ACCESS_KEY_ID',
    'BACKUP_S3_SECRET_ACCESS_KEY'
  ])('names %s when it is empty', (variable) => {
    expect(failureWith({ [variable]: ' ' })).toContain(variable);
  });

  it.each([
    ['BACKUP_MONGO_URI', 'mongodb://reader:sek/ret@db.example/agro'],
    ['BACKUP_MONGO_URI', 'mongodb://reader:sekret@db.example/'],
    ['BACKUP_AGE_RECIPIENT', 'age1pq1sekret'],
    ['BACKUP_S3_ENDPOINT', 'http://sekret.example'],
    ['BACKUP_S3_ENDPOINT', 'sekret'],
    ['BACKUP_RUN_MAX_DURATION_MS', '59999'],
    ['BACKUP_RUN_MAX_DURATION_MS', '82800001'],
    ['BACKUP_RUN_MAX_DURATION_MS', '60000.5'],
    ['BACKUP_RUN_MAX_DURATION_MS', '15 min']
  ])('names %s and not its value when it is "%s"', (variable, value) => {
    const failure = failureWith({ [variable]: value });

    expect(failure).toContain(variable);
    expect(failure).not.toContain(value);
    expect(failure).not.toMatch(/reader|sekret/);
  });

  it('refuses the private key where the public one belongs, without showing it', () => {
    const failure = failureWith({ BACKUP_AGE_RECIPIENT: privateKey });

    expect(failure).toMatch(/BACKUP_AGE_RECIPIENT.*private key/);
    expect(failure).not.toContain(privateKey);
  });

  it.each(['60000', '82800000'])('accepts a run of at most %s ms', (value) => {
    process.env.BACKUP_RUN_MAX_DURATION_MS = value;

    expect(loadDatabaseBackupConfig().runMaxDurationMs).toBe(Number(value));
  });
});

describe('arguments of the backup process', () => {
  it.each([
    [[], false],
    [['--dry-run'], true]
  ])('with %j, a dry run is %s', (args, expected) => {
    expect(dryRunFrom(args)).toBe(expected);
  });

  it.each([[['--dryrun']], [['--dry-run', 'other']], [['--dry-run=false']]])(
    'refuses %j',
    (args) => {
      expect(() => dryRunFrom(args)).toThrow(/--dry-run/);
    }
  );
});
