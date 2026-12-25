import os from 'node:os';

import { MongoClient, MongoError } from 'mongodb';

import {
  DomainConflictException,
  DomainException,
  InvalidArgumentException
} from '../../Contexts/shared/domain/errors/index.js';
import { createError, HttpError } from '../../shared/errors/index.js';
import { mongoUriCredentials, withoutSecrets } from '../shared/index.js';
import {
  accountIds,
  assertNoArguments,
  loadArguments,
  restoreArguments
} from './commandArguments.js';
import {
  cancelPasswords,
  deleteRestored,
  loadCopy,
  markDeletions,
  restoreCopy
} from './commands/index.js';
import {
  loadAccountsConfig,
  loadDeleteRestoredConfig,
  loadProductionLoadConfig,
  loadRestoreConfig,
  type RecoveryConfig,
  type RecoveryTarget
} from './config/recoveryConfig.js';
import { assertCanConfirm } from './confirmTarget.js';
import {
  createRecoveryContainer,
  type RecoveryContainerCradle
} from './container.js';
import type { Terminal } from './terminal.js';

const APP_NAME = 'agro-recovery';

type PreparedCommand = {
  config: RecoveryConfig;
  /** Asks the owner to type the target, so it cannot run without a terminal. */
  needsTerminal: boolean;
  execute: (cradle: RecoveryContainerCradle) => Promise<number>;
};

/** Reads the arguments and the variables. It does not connect. */
type PrepareCommand = (args: readonly string[]) => PreparedCommand;

const COMMANDS: ReadonlyMap<string, PrepareCommand> = new Map<
  string,
  PrepareCommand
>([
  [
    'restore',
    (args) => {
      const { copyName, label } = restoreArguments(args);
      return {
        config: loadRestoreConfig(label),
        needsTerminal: false,
        execute: (cradle) => restoreCopy(cradle, copyName)
      };
    }
  ],
  [
    'delete-restored',
    (args) => {
      assertNoArguments(args);
      return {
        config: loadDeleteRestoredConfig(),
        needsTerminal: false,
        execute: deleteRestored
      };
    }
  ],
  [
    'load',
    (args) => {
      const copyName = loadArguments(args);
      return {
        config: loadProductionLoadConfig(),
        needsTerminal: true,
        execute: (cradle) => loadCopy(cradle, copyName)
      };
    }
  ],
  [
    'mark-deletions',
    (args) => {
      const userIds = accountIds(args);
      return {
        config: loadAccountsConfig(),
        needsTerminal: true,
        execute: (cradle) => markDeletions(cradle, userIds)
      };
    }
  ],
  [
    'cancel-passwords',
    (args) => {
      const userIds = accountIds(args);
      return {
        config: loadAccountsConfig(),
        needsTerminal: true,
        execute: (cradle) => cancelPasswords(cradle, userIds)
      };
    }
  ]
]);

export type RunRecoveryCommandDependencies = {
  terminal: Terminal;
  createClient?: (target: RecoveryTarget) => MongoClient;
};

const createMongoClient = ({
  mongoUri,
  isLocal
}: RecoveryTarget): MongoClient =>
  new MongoClient(mongoUri, {
    appName: APP_NAME,
    ignoreUndefined: true,
    // A replica set can name other servers, and the driver would follow them.
    ...(isLocal && { directConnection: true }),
    runtimeAdapters: { os }
  });

/** The repositories and the entities quote the stored value that they refuse. */
const quotesStoredValue = (error: unknown): error is DomainException =>
  error instanceof DomainConflictException ||
  error instanceof InvalidArgumentException;

/** The text of the driver can hold a stored value, such as an email. */
const describeFailure = (
  error: unknown,
  secrets: readonly string[]
): string => {
  if (quotesStoredValue(error)) {
    return `A stored record was refused: ${error.name}`;
  }
  if (error instanceof DomainException || error instanceof HttpError) {
    return error.message;
  }
  if (error instanceof MongoError) {
    return `MongoDB failed: ${error.name} ${error.code ?? ''}`.trim();
  }

  return withoutSecrets(error, secrets).message;
};

const secretsOf = ({ target, copySource }: RecoveryConfig): string[] => [
  ...mongoUriCredentials(target.mongoUri),
  ...(copySource === undefined
    ? []
    : [copySource.storage.accessKeyId, copySource.storage.secretAccessKey])
];

const executeConnected = async (
  { config, execute }: PreparedCommand,
  terminal: Terminal,
  createClient: (target: RecoveryTarget) => MongoClient
): Promise<number> => {
  const client = createClient(config.target);
  const container = createRecoveryContainer({ client, config, terminal });
  try {
    await client.connect();

    return await execute(container.cradle);
  } finally {
    await container.dispose();
    await client.close();
  }
};

/** Gives the exit code: 0 is done, 1 is failed or refused. */
export const runRecoveryCommand = async (
  [name = '', ...args]: readonly string[],
  { terminal, createClient = createMongoClient }: RunRecoveryCommandDependencies
): Promise<number> => {
  let secrets: string[] = [];
  try {
    const prepare = COMMANDS.get(name);
    if (prepare === undefined) {
      throw createError.internal(
        `The commands are: ${[...COMMANDS.keys()].join(', ')}`
      );
    }
    const command = prepare(args);
    if (command.needsTerminal) assertCanConfirm(terminal);
    secrets = secretsOf(command.config);

    return await executeConnected(command, terminal, createClient);
  } catch (error: unknown) {
    terminal.print(`FAILED: ${describeFailure(error, secrets)}`);
    return 1;
  }
};
