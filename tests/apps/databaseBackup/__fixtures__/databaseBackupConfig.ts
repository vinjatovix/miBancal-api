import type { DatabaseBackupConfig } from '../../../../src/apps/databaseBackup/config/databaseBackupConfig.js';

export const databaseBackupConfig = (
  overrides: Partial<DatabaseBackupConfig> = {}
): DatabaseBackupConfig => ({
  mongoUri: 'mongodb://backup-user:p%40ss-word@db.example:27017/agro',
  target: { host: 'db.example:27017', database: 'agro' },
  ageRecipient: 'age1pq1test',
  storage: {
    endpoint: 'https://storage.example',
    bucket: 'copies',
    accessKeyId: 'test-key-id',
    secretAccessKey: 'test-key-secret'
  },
  runMaxDurationMs: 900_000,
  ...overrides
});
