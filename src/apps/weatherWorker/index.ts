import {
  reportMissingInstrumentation,
  stopTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import { createFatalErrorExit, installCrashGuards } from '../shared/index.js';
import { WeatherWorkerApp } from './WeatherWorkerApp.js';

reportMissingInstrumentation(process.env);

const logger = buildLogger('weatherWorker');
const exitOnFatalError = createFatalErrorExit({ logger });
const app = new WeatherWorkerApp({ logger });

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info('Shutting down the weather worker', { signal });
  try {
    await app.stop();
    await stopTelemetry();
    process.exit(0);
  } catch (err) {
    logger.error('Error during weather worker shutdown', err);
    await stopTelemetry();
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

installCrashGuards(exitOnFatalError);

try {
  await app.start();
} catch (err) {
  await exitOnFatalError('Error starting the weather worker', err);
}
