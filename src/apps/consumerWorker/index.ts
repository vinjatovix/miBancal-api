import {
  reportMissingInstrumentation,
  stopTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import { createFatalErrorExit, installCrashGuards } from '../shared/index.js';
import { ConsumerWorkerApp } from './ConsumerWorkerApp.js';

reportMissingInstrumentation(process.env);

const logger = buildLogger('consumerWorker');
const exitOnFatalError = createFatalErrorExit({ logger });
const app = new ConsumerWorkerApp({ logger });

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info('Shutting down the consumer worker', { signal });
  try {
    await app.stop();
    await stopTelemetry();
    process.exit(0);
  } catch (err) {
    logger.error('Error during consumer worker shutdown', err);
    await stopTelemetry();
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

installCrashGuards(exitOnFatalError);

async function startWorker(): Promise<void> {
  try {
    await app.start();
  } catch (err) {
    await exitOnFatalError('Error starting the consumer worker', err);
  }
}

await startWorker();
