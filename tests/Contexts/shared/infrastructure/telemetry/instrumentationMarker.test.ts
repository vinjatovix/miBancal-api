import {
  markInstrumentationLoaded,
  reportMissingInstrumentation
} from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildExportingTelemetryEnv,
  buildTelemetryEnv,
  LOCAL_OTLP_ENDPOINT
} from './__fixtures__/telemetryEnvFixtures.js';
import { captureTelemetryNotices } from './__fixtures__/telemetryNotices.js';

const INSTRUMENTATION_LOADED = Symbol.for(
  'agro.telemetry.instrumentationLoaded'
);
const MISSING_INSTRUMENTATION_NOTICE =
  'Telemetry export is off: the start command did not load the instrumentation';

const noEnvFile = (): void => undefined;

describe('instrumentation marker', () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, INSTRUMENTATION_LOADED);
    jest.restoreAllMocks();
  });

  it('should mark the process as instrumented on a global symbol', () => {
    markInstrumentationLoaded();

    expect(Reflect.get(globalThis, INSTRUMENTATION_LOADED)).toBe(true);
  });

  it('should write one error when an endpoint is set and the instrumentation did not load', () => {
    const captured = captureTelemetryNotices();

    reportMissingInstrumentation(buildExportingTelemetryEnv(), noEnvFile);

    expect(captured.notices()).toEqual([
      expect.objectContaining({
        level: 'error',
        service: 'telemetry',
        message: MISSING_INSTRUMENTATION_NOTICE
      })
    ]);
  });

  it('should write nothing once the instrumentation is loaded', () => {
    const captured = captureTelemetryNotices();
    markInstrumentationLoaded();

    reportMissingInstrumentation(buildExportingTelemetryEnv(), noEnvFile);

    expect(captured.lines()).toEqual([]);
  });

  it('should write nothing without an endpoint', () => {
    const captured = captureTelemetryNotices();

    reportMissingInstrumentation(buildTelemetryEnv(), noEnvFile);

    expect(captured.lines()).toEqual([]);
  });

  it('should write nothing under test', () => {
    const captured = captureTelemetryNotices();

    reportMissingInstrumentation(
      buildExportingTelemetryEnv({ NODE_ENV: 'test' }),
      noEnvFile
    );

    expect(captured.lines()).toEqual([]);
  });

  it('should read the endpoint after loading the env file', () => {
    const captured = captureTelemetryNotices();
    const env = buildTelemetryEnv();
    const loadEnv = jest.fn(() => {
      env.OTEL_EXPORTER_OTLP_ENDPOINT = LOCAL_OTLP_ENDPOINT;
    });

    reportMissingInstrumentation(env, loadEnv);

    expect(loadEnv).toHaveBeenCalledTimes(1);
    expect(captured.notices()).toHaveLength(1);
  });
});
