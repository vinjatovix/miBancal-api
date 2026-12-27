import { reportMissingInstrumentation } from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { buildLogger } from '../../Contexts/shared/plugins/index.js';
import { createFatalErrorExit, installCrashGuards } from '../shared/index.js';
import { ConsumerWorkerApp } from './ConsumerWorkerApp.js';
import { launchConsumerWorker } from './consumerWorkerLauncher.js';

reportMissingInstrumentation(process.env);

const logger = buildLogger('consumerWorker');
const exitOnFatalError = createFatalErrorExit({ logger });

installCrashGuards(exitOnFatalError);

await launchConsumerWorker({
  createApp: (onDefinitiveStop) =>
    new ConsumerWorkerApp({ logger, onDefinitiveStop }),
  logger,
  onSignal: (signal, handler) => {
    process.on(signal, handler);
  },
  exitOnFatalError
});
