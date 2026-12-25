import {
  isPostQuantumRecipient,
  type S3CopyStorageOptions
} from '../../../Contexts/Backups/infrastructure/index.js';
import { createError } from '../../../shared/errors/index.js';
import { loadEnvFile } from '../../../shared/infrastructure/config/loadEnvFile.js';
import {
  copyStorageOptions,
  invalidVariable,
  mongoUriCredentials,
  mongoUriTarget,
  type MongoUriTarget,
  requiredVariable
} from '../../shared/index.js';

const DRY_RUN = '--dry-run';
const PRIVATE_KEY_PREFIX = 'AGE-SECRET-KEY-';
const DEFAULT_RUN_MAX_DURATION_MS = '900000';
const SHORTEST_RUN_LIMIT_MS = 60_000;
// Below 24 h, so that a hung run never blocks the next one.
const LONGEST_RUN_LIMIT_MS = 82_800_000;
const INTEGER = /^\d+$/;

export type DatabaseBackupConfig = {
  mongoUri: string;
  target: MongoUriTarget;
  ageRecipient: string;
  storage: S3CopyStorageOptions;
  runMaxDurationMs: number;
};

const ageRecipient = (): string => {
  const variable = 'BACKUP_AGE_RECIPIENT';
  const value = requiredVariable(variable);
  if (value.toUpperCase().startsWith(PRIVATE_KEY_PREFIX)) {
    throw invalidVariable(
      variable,
      'holds a private key: this process must only have the public one'
    );
  }
  if (!isPostQuantumRecipient(value)) {
    throw invalidVariable(variable, 'must be a complete public key, age1pq1…');
  }

  return value;
};

const runMaxDurationMs = (): number => {
  const variable = 'BACKUP_RUN_MAX_DURATION_MS';
  const value = process.env[variable]?.trim() || DEFAULT_RUN_MAX_DURATION_MS;
  const duration = INTEGER.test(value) ? Number(value) : 0;
  if (duration < SHORTEST_RUN_LIMIT_MS || duration > LONGEST_RUN_LIMIT_MS) {
    throw invalidVariable(
      variable,
      `must be an integer from ${SHORTEST_RUN_LIMIT_MS} to ${LONGEST_RUN_LIMIT_MS}`
    );
  }

  return duration;
};

export const loadDatabaseBackupConfig = (): DatabaseBackupConfig => {
  loadEnvFile();
  const mongoUri = requiredVariable('BACKUP_MONGO_URI');

  return {
    mongoUri,
    target: mongoUriTarget('BACKUP_MONGO_URI', mongoUri),
    ageRecipient: ageRecipient(),
    storage: copyStorageOptions(),
    runMaxDurationMs: runMaxDurationMs()
  };
};

/** What no log entry can hold. */
export const databaseBackupSecrets = ({
  mongoUri,
  storage
}: DatabaseBackupConfig): string[] => [
  ...mongoUriCredentials(mongoUri),
  storage.accessKeyId,
  storage.secretAccessKey
];

export const dryRunFrom = (args: readonly string[]): boolean => {
  if (args.length === 0) return false;
  if (args.length === 1 && args[0] === DRY_RUN) return true;

  throw createError.internal(`The only argument accepted is ${DRY_RUN}`);
};
