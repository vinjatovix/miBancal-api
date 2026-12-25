import os from 'node:os';

import { MongoClient } from 'mongodb';

import {
  limitTo,
  untilAborted
} from '../../Contexts/Backups/application/index.js';
import {
  CopyRunFailedException,
  type CopyRunStage
} from '../../Contexts/Backups/domain/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/logger.plugin.js';
import { createError } from '../../shared/errors/index.js';
import {
  type OneShotOutcome,
  type OneShotRunnable,
  withoutSecrets
} from '../shared/index.js';
import {
  type DatabaseBackupConfig,
  databaseBackupSecrets
} from './config/databaseBackupConfig.js';
import {
  createDatabaseBackupContainer,
  type CreateDatabaseBackupContainerDeps,
  type DatabaseBackupContainer
} from './container.js';

const APP_NAME = 'agro-database-backup';
const CLOSE_TIMEOUT_MS = 5_000;
const MS_PER_SECOND = 1000;

export type DatabaseBackupAppDependencies = {
  logger: AppLogger;
  databaseBackupConfig: DatabaseBackupConfig;
  dryRun: boolean;
  createClient?: (uri: string) => MongoClient;
  buildContainer?: (
    deps: CreateDatabaseBackupContainerDeps
  ) => DatabaseBackupContainer;
};

type OpenResources = {
  client?: MongoClient;
  container?: DatabaseBackupContainer;
};

// Not `DBClientFactory`: its retries do not listen to the limit of the run, and
// it logs the errors of the driver as they are.
const createMongoClient = (uri: string): MongoClient =>
  new MongoClient(uri, { appName: APP_NAME, runtimeAdapters: { os } });

export class DatabaseBackupApp implements OneShotRunnable {
  private readonly logger: AppLogger;
  private readonly config: DatabaseBackupConfig;
  private readonly dryRun: boolean;
  private readonly createClient: (uri: string) => MongoClient;
  private readonly buildContainer: (
    deps: CreateDatabaseBackupContainerDeps
  ) => DatabaseBackupContainer;
  private readonly secrets: readonly string[];
  private readonly stopping = new AbortController();
  private readonly resources: OpenResources = {};

  constructor({
    logger,
    databaseBackupConfig,
    dryRun,
    createClient,
    buildContainer
  }: DatabaseBackupAppDependencies) {
    this.logger = logger;
    this.config = databaseBackupConfig;
    this.dryRun = dryRun;
    this.createClient = createClient ?? createMongoClient;
    this.buildContainer = buildContainer ?? createDatabaseBackupContainer;
    this.secrets = databaseBackupSecrets(databaseBackupConfig);
  }

  async runOnce(): Promise<OneShotOutcome> {
    const { target, runMaxDurationMs } = this.config;
    const startedAt = Date.now();
    this.logger.info('Database backup started', {
      dryRun: this.dryRun,
      ...target
    });
    const limit = setTimeout(
      () => this.stop(`it reached its limit of ${runMaxDurationMs} ms`),
      runMaxDurationMs
    );

    try {
      await this.makeCopy();
      return 'succeeded';
    } catch (error: unknown) {
      this.logFailure(error, startedAt);
      return 'failed';
    } finally {
      clearTimeout(limit);
      await this.closeWithinLimit();
    }
  }

  interrupt(reason: string): void {
    this.stop(`it received ${reason}`);
  }

  private stop(reason: string): void {
    this.stopping.abort(createError.internal(`The run was stopped: ${reason}`));
  }

  private async makeCopy(): Promise<void> {
    const { signal } = this.stopping;
    const client = this.createClient(this.config.mongoUri);
    this.resources.client = client;
    await untilAborted(signal, () => client.connect());

    const container = this.buildContainer({
      client,
      logger: this.logger,
      databaseBackupConfig: this.config
    });
    this.resources.container = container;
    await container
      .resolve('makeDatabaseCopy')
      .execute({ dryRun: this.dryRun, signal });
  }

  private logFailure(error: unknown, startedAt: number): void {
    const isCopyFailure = error instanceof CopyRunFailedException;
    const stage: CopyRunStage | 'connect' = isCopyFailure
      ? error.stage
      : 'connect';

    this.logger.error(
      'Database backup failed',
      withoutSecrets(isCopyFailure ? error.cause : error, this.secrets),
      {
        stage,
        durationSeconds: Number(
          ((Date.now() - startedAt) / MS_PER_SECOND).toFixed(1)
        )
      }
    );
  }

  private async closeWithinLimit(): Promise<void> {
    const { client, container } = this.resources;
    try {
      await limitTo(
        CLOSE_TIMEOUT_MS,
        new AbortController().signal,
        async () => {
          await container?.dispose();
          await client?.close();
        }
      );
    } catch (error: unknown) {
      this.logger.warn(
        'Database backup could not close its connections',
        withoutSecrets(error, this.secrets)
      );
    }
  }
}
