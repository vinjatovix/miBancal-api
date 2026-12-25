import {
  asClass,
  asFunction,
  asValue,
  type AwilixContainer,
  createContainer,
  InjectionMode
} from 'awilix';
import type { Db, MongoClient } from 'mongodb';

// Not the barrel of the services: it loads the configuration of the API, and
// these commands do not have it.
import { CancelAccountPasswords } from '../../Contexts/Auth/application/services/CancelAccountPasswords.js';
import { MarkAccountsForDeletion } from '../../Contexts/Auth/application/services/MarkAccountsForDeletion.js';
import type { AuthRepository } from '../../Contexts/Auth/domain/repositories/interfaces/AuthRepository.js';
import { MongoAuthRepository } from '../../Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import type {
  CopyDecrypter,
  CopyLoader,
  CopyPackage
} from '../../Contexts/Backups/application/index.js';
import { LoadDatabaseCopy } from '../../Contexts/Backups/application/services/LoadDatabaseCopy.js';
import { OpenDatabaseCopy } from '../../Contexts/Backups/application/services/OpenDatabaseCopy.js';
import { AgeCopyDecrypter } from '../../Contexts/Backups/infrastructure/AgeCopyDecrypter.js';
import {
  S3CopyStorage,
  TarCopyPackage
} from '../../Contexts/Backups/infrastructure/index.js';
import { MongoCopyLoader } from '../../Contexts/Backups/infrastructure/MongoCopyLoader.js';
import { createError } from '../../shared/errors/index.js';
import type {
  CopySource,
  RecoveryConfig,
  RecoveryTarget
} from './config/recoveryConfig.js';
import type { Terminal } from './terminal.js';

export type RecoveryContainerCradle = {
  DBClient: MongoClient;
  db: Db;
  terminal: Terminal;
  target: RecoveryTarget;
  copySource: CopySource;
  clock: () => Date;
  copyStorage: S3CopyStorage;
  copyDecrypter: CopyDecrypter;
  copyPackage: CopyPackage;
  copyLoader: CopyLoader;
  openDatabaseCopy: OpenDatabaseCopy;
  loadDatabaseCopy: LoadDatabaseCopy;
  authRepository: AuthRepository;
  markAccountsForDeletion: MarkAccountsForDeletion;
  cancelAccountPasswords: CancelAccountPasswords;
};

export type RecoveryContainer = AwilixContainer<RecoveryContainerCradle>;

export type CreateRecoveryContainerDeps = {
  client: MongoClient;
  config: RecoveryConfig;
  terminal: Terminal;
};

export function createRecoveryContainer({
  client,
  config,
  terminal
}: CreateRecoveryContainerDeps): RecoveryContainer {
  const container = createContainer<RecoveryContainerCradle>({
    injectionMode: InjectionMode.PROXY,
    strict: true
  });

  container.register({
    DBClient: asValue(client),
    db: asValue(client.db(config.target.database)),
    terminal: asValue(terminal),
    target: asValue(config.target),
    copySource: asFunction((): CopySource => {
      if (config.copySource === undefined) {
        throw createError.internal('This command does not read the copies');
      }

      return config.copySource;
    }).singleton(),
    clock: asValue(() => new Date()),
    copyStorage: asFunction(
      ({ copySource }: RecoveryContainerCradle) =>
        new S3CopyStorage(copySource.storage)
    )
      .singleton()
      .disposer((storage) => storage.close()),
    copyDecrypter: asFunction(
      ({ copySource }: RecoveryContainerCradle) =>
        new AgeCopyDecrypter({ identityFile: copySource.identityFile })
    ).singleton(),
    copyPackage: asClass(TarCopyPackage).singleton(),
    copyLoader: asClass(MongoCopyLoader).singleton(),
    openDatabaseCopy: asClass(OpenDatabaseCopy).singleton(),
    loadDatabaseCopy: asClass(LoadDatabaseCopy).singleton(),
    authRepository: asClass(MongoAuthRepository).singleton(),
    markAccountsForDeletion: asClass(MarkAccountsForDeletion).singleton(),
    cancelAccountPasswords: asClass(CancelAccountPasswords).singleton()
  });

  return container;
}
