import { readFileSync } from 'node:fs';

import type { S3CopyStorageOptions } from '../../../Contexts/Backups/infrastructure/index.js';
import { loadEnvFile } from '../../../shared/infrastructure/config/loadEnvFile.js';
import {
  copyStorageOptions,
  invalidVariable,
  localMongoUriHost,
  mongoUriTarget,
  type MongoUriTarget,
  requiredVariable
} from '../../shared/index.js';

const RESTORED_DATABASE = 'agro_restore';
const RESTORED_DATABASES = /^agro_restore(?:_[a-z\d]{1,20})?$/;

export type RecoveryTarget = MongoUriTarget & {
  mongoUri: string;
  /** Never talks to another server than the one of the URI. */
  isLocal: boolean;
};

export type CopySource = {
  storage: S3CopyStorageOptions;
  identityFile: string;
};

export type RecoveryConfig = {
  target: RecoveryTarget;
  copySource?: CopySource;
};

const identityFile = (): string => {
  const variable = 'BACKUP_AGE_IDENTITY_FILE';
  const path = requiredVariable(variable);
  try {
    return readFileSync(path, 'utf8');
  } catch {
    throw invalidVariable(
      variable,
      'must be the full path of a key file that can be read'
    );
  }
};

const copySource = (): CopySource => ({
  storage: copyStorageOptions(),
  identityFile: identityFile()
});

const localTarget = (database: string): RecoveryTarget => {
  const variable = 'BACKUP_LOCAL_MONGO_URI';
  const mongoUri = requiredVariable(variable);

  return {
    mongoUri,
    host: localMongoUriHost(variable, mongoUri),
    database,
    isLocal: true
  };
};

const productionTarget = (): RecoveryTarget => {
  const variable = 'RECOVERY_MONGO_URI';
  const mongoUri = requiredVariable(variable);

  return { mongoUri, ...mongoUriTarget(variable, mongoUri), isLocal: false };
};

export const isRestoredDatabase = (name: string): boolean =>
  RESTORED_DATABASES.test(name);

export const loadRestoreConfig = (label?: string): RecoveryConfig => {
  loadEnvFile();
  const database =
    label === undefined ? RESTORED_DATABASE : `${RESTORED_DATABASE}_${label}`;
  if (!isRestoredDatabase(database)) {
    throw invalidVariable('--as', 'takes 1 to 20 lowercase letters or digits');
  }

  return { target: localTarget(database), copySource: copySource() };
};

export const loadDeleteRestoredConfig = (): RecoveryConfig => {
  loadEnvFile();

  return { target: localTarget(RESTORED_DATABASE) };
};

export const loadProductionLoadConfig = (): RecoveryConfig => {
  loadEnvFile();

  return { target: productionTarget(), copySource: copySource() };
};

export const loadAccountsConfig = (): RecoveryConfig => {
  loadEnvFile();

  return { target: productionTarget() };
};
