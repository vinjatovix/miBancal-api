import { AgroBackApp } from './apps/agroApi/AgroBackApp.js';
import { getEnvs } from './apps/agroApi/config/plugins/envs.plugin.js';
import { stopTelemetry } from './Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from './Contexts/shared/plugins/logger.plugin.js';

async function startServer() {
  try {
    const envs = getEnvs();
    const logger = buildLogger('agroAPI');
    const config = {
      host: envs.HOST,
      port: String(envs.PORT),
      sourceRoot: import.meta.dirname
    };

    await new AgroBackApp(config).start(logger);
  } catch (err) {
    console.error('Error starting the application:', err);
    process.exit(1);
  }
}

void startServer();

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

process.on('uncaughtException', (err: Error) => {
  console.error(`Uncaught Exception: ${err.message}, ${err.stack}`);
  process.exit(1);
});

process.on(
  'unhandledRejection',
  (reason: unknown, promise: Promise<unknown>) => {
    if (reason instanceof Error) {
      console.error(
        `Unhandled Rejection: ${reason.name} - ${reason.message}, ${reason.stack} ${JSON.stringify(promise)}`
      );
    } else {
      console.error(`Unhandled Rejection:  ${JSON.stringify(reason)}`);
    }
    process.exit(1);
  }
);
