import { AgroBackApp } from './apps/agroApi/AgroBackApp.js';
import { getEnvs } from './apps/agroApi/config/plugins/envs.plugin.js';
import {
  createFatalErrorExit,
  installCrashGuards
} from './apps/shared/index.js';
import {
  reportMissingInstrumentation,
  stopTelemetry
} from './Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from './Contexts/shared/plugins/logger.plugin.js';

reportMissingInstrumentation(process.env);

const logger = buildLogger('agroAPI');
const exitOnFatalError = createFatalErrorExit({ logger });

async function startServer() {
  try {
    const envs = getEnvs();
    const config = {
      host: envs.HOST,
      port: String(envs.PORT),
      sourceRoot: import.meta.dirname
    };

    await new AgroBackApp(config).start(logger);
  } catch (err) {
    await exitOnFatalError('Error starting the application', err);
  }
}

let shuttingDown = false;

// Only flushes pending telemetry: the API still stops at once, as it did
// before it handled these signals.
async function flushTelemetryAndExit(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  await stopTelemetry();
  process.exit(0);
}

process.on('SIGTERM', () => void flushTelemetryAndExit());
process.on('SIGINT', () => void flushTelemetryAndExit());

installCrashGuards(exitOnFatalError);

await startServer();
