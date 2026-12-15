import { loadEnvFile } from '../../../../shared/infrastructure/config/loadEnvFile.js';
import { isExportConfigured } from './telemetryEnv.js';
import { writeTelemetryNotice } from './writeTelemetryNotice.js';

// A global symbol, not module state: `tsx` and `dist` paths can load two
// copies of this module, and each would see only its own flag.
const INSTRUMENTATION_LOADED = Symbol.for(
  'agro.telemetry.instrumentationLoaded'
);

export const markInstrumentationLoaded = (): void => {
  Reflect.set(globalThis, INSTRUMENTATION_LOADED, true);
};

const isInstrumentationLoaded = (): boolean =>
  Reflect.get(globalThis, INSTRUMENTATION_LOADED) === true;

export const reportMissingInstrumentation = (
  env: NodeJS.ProcessEnv,
  loadEnv: () => void = loadEnvFile
): void => {
  loadEnv();
  if (!isExportConfigured(env) || isInstrumentationLoaded()) return;

  writeTelemetryNotice(
    'error',
    'Telemetry export is off: the start command did not load the instrumentation'
  );
};
