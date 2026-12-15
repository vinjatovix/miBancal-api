import {
  reportMissingInstrumentation,
  stopTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import { createFatalErrorExit, installCrashGuards } from '../shared/index.js';
import { launchOneShotRun } from './oneShotLauncher.js';
import { WeatherWorkerApp } from './WeatherWorkerApp.js';

reportMissingInstrumentation(process.env);

const logger = buildLogger('weatherWorker');

installCrashGuards(createFatalErrorExit({ logger }));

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
