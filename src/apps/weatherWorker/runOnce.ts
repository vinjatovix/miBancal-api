import { stopTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import { installCrashGuards } from './crashGuards.js';
import { launchOneShotRun } from './oneShotLauncher.js';
import { WeatherWorkerApp } from './WeatherWorkerApp.js';

installCrashGuards();

const logger = buildLogger('weatherWorker');

void launchOneShotRun({
  createApp: () => new WeatherWorkerApp({ logger }),
  logger,
  onSignal: (signal, handler) => {
    process.on(signal, handler);
  },
  exit: (code) => {
    void stopTelemetry().finally(() => process.exit(code));
  }
});
