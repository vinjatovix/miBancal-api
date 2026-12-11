import { stopTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import { ConsumerWorkerApp } from './ConsumerWorkerApp.js';

const logger = buildLogger('consumerWorker');
const app = new ConsumerWorkerApp({ logger });

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info(`Received ${signal}; shutting down the consumer worker`);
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

process.on('uncaughtException', (err: Error) => {
  console.error(`Uncaught Exception: ${err.message}, ${err.stack}`);
  process.exit(1);
});

process.on('unhandledRejection', (reason: unknown) => {
  if (reason instanceof Error) {
    console.error(
      `Unhandled Rejection: ${reason.name} - ${reason.message}, ${reason.stack}`
    );
  } else {
    console.error(`Unhandled Rejection: ${JSON.stringify(reason)}`);
  }
  process.exit(1);
});

async function startWorker(): Promise<void> {
  try {
    await app.start();
  } catch (err) {
    console.error('Error starting the consumer worker:', err);
    process.exit(1);
  }
}

void startWorker();
