import { stopTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import { installCrashGuards } from './crashGuards.js';
import { WeatherWorkerApp } from './WeatherWorkerApp.js';

const logger = buildLogger('weatherWorker');
const app = new WeatherWorkerApp({ logger });

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info(`Received ${signal}; shutting down the weather worker`);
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

installCrashGuards();

try {
  await app.start();
} catch (err) {
  console.error('Error starting the weather worker:', err);
  process.exit(1);
}
