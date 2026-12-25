import {
  reportMissingInstrumentation,
  stopTelemetry
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import {
  createFatalErrorExit,
  installCrashGuards,
  launchOneShotRun
} from '../shared/index.js';
import { WeatherWorkerApp } from './WeatherWorkerApp.js';

reportMissingInstrumentation(process.env);

const logger = buildLogger('weatherWorker');

installCrashGuards(createFatalErrorExit({ logger }));

void launchOneShotRun({
  createApp: () => new WeatherWorkerApp({ logger }),
  logger,
  invalidStartMessage:
    'Weather one-shot run could not start: invalid configuration',
  onSignal: (signal, handler) => {
    process.on(signal, handler);
  },
  exit: (code) => {
    void stopTelemetry().finally(() => process.exit(code));
  }
});
