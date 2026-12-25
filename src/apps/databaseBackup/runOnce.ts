import {
  reportMissingInstrumentation,
  stopTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
// Not the plugins barrel: it loads the configuration of the API, and this
// service has none of its variables.
import { buildLogger } from '../../Contexts/shared/plugins/logger.plugin.js';
import {
  createFatalErrorExit,
  installCrashGuards,
  launchOneShotRun
} from '../shared/index.js';
import {
  dryRunFrom,
  loadDatabaseBackupConfig
} from './config/databaseBackupConfig.js';
import { DatabaseBackupApp } from './DatabaseBackupApp.js';

reportMissingInstrumentation(process.env);

const logger = buildLogger('databaseBackup');

installCrashGuards(createFatalErrorExit({ logger }));

void launchOneShotRun({
  createApp: () =>
    new DatabaseBackupApp({
      logger,
      dryRun: dryRunFrom(process.argv.slice(2)),
      databaseBackupConfig: loadDatabaseBackupConfig()
    }),
  logger,
  invalidStartMessage: 'Database backup could not start: invalid configuration',
  onSignal: (signal, handler) => {
    process.on(signal, handler);
  },
  // The alert of a missing copy looks for a log entry, so the process waits
  // until it is sent.
  exit: (code) => {
    void stopTelemetry().finally(() => process.exit(code));
  }
});
