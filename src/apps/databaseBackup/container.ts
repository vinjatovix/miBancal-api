import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  asClass,
  asFunction,
  asValue,
  type AwilixContainer,
  createContainer,
  InjectionMode
} from 'awilix';
import type { Db, MongoClient } from 'mongodb';

import {
  type CopyEncrypter,
  type CopyPackage,
  MakeDatabaseCopy,
  type SnapshotReader
} from '../../Contexts/Backups/application/index.js';
import {
  AgeCopyEncrypter,
  MongoSnapshotReader,
  S3CopyStorage,
  TarCopyPackage
} from '../../Contexts/Backups/infrastructure/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/logger.plugin.js';
import { withoutSecrets } from '../shared/index.js';
import {
  type DatabaseBackupConfig,
  databaseBackupSecrets
} from './config/databaseBackupConfig.js';

const RANDOM_PART_BYTES = 4;

export type DatabaseBackupContainerCradle = {
  db: Db;
  DBClient: MongoClient;
  logger: AppLogger;
  databaseBackupConfig: DatabaseBackupConfig;
  now: () => Date;
  randomPart: () => string;
  appVersion: string;
  safeError: (error: unknown) => Error;
  snapshotReader: SnapshotReader;
  copyPackage: CopyPackage;
  copyEncrypter: CopyEncrypter;
  copyStorage: S3CopyStorage;
  makeDatabaseCopy: MakeDatabaseCopy;
};

export type DatabaseBackupContainer =
  AwilixContainer<DatabaseBackupContainerCradle>;

export type CreateDatabaseBackupContainerDeps = {
  client: MongoClient;
  logger: AppLogger;
  databaseBackupConfig: DatabaseBackupConfig;
};

// Plain `node` does not set `npm_package_version`.
const readAppVersion = (): string => {
  const { version } = JSON.parse(
    readFileSync(resolve(process.cwd(), 'package.json'), 'utf-8')
  ) as { version: string };

  return version;
};

export function createDatabaseBackupContainer({
  client,
  logger,
  databaseBackupConfig
}: CreateDatabaseBackupContainerDeps): DatabaseBackupContainer {
  const container = createContainer<DatabaseBackupContainerCradle>({
    injectionMode: InjectionMode.PROXY,
    strict: true
  });

  container.register({
    db: asValue(client.db()),
    DBClient: asValue(client),
    logger: asValue(logger),
    databaseBackupConfig: asValue(databaseBackupConfig),
    now: asValue(() => new Date()),
    randomPart: asValue(() => randomBytes(RANDOM_PART_BYTES).toString('hex')),
    appVersion: asFunction(readAppVersion).singleton(),
    safeError: asFunction(
      ({ databaseBackupConfig: config }: DatabaseBackupContainerCradle) => {
        const secrets = databaseBackupSecrets(config);
        return (error: unknown): Error => withoutSecrets(error, secrets);
      }
    ).singleton(),
    snapshotReader: asClass(MongoSnapshotReader).singleton(),
    copyPackage: asClass(TarCopyPackage).singleton(),
    copyEncrypter: asFunction(
      ({ databaseBackupConfig: config }: DatabaseBackupContainerCradle) =>
        new AgeCopyEncrypter({ recipient: config.ageRecipient })
    ).singleton(),
    copyStorage: asFunction(
      ({ databaseBackupConfig: config }: DatabaseBackupContainerCradle) =>
        new S3CopyStorage(config.storage)
    )
      .singleton()
      .disposer((storage) => storage.close()),
    makeDatabaseCopy: asClass(MakeDatabaseCopy).singleton()
  });

  return container;
}
