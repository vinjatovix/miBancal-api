import {
  batchLogProcessorLimits,
  isLogExportEnabled
} from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildExportingTelemetryEnv,
  buildTelemetryEnv,
  LOCAL_OTLP_ENDPOINT
} from './__fixtures__/telemetryEnvFixtures.js';

describe('isLogExportEnabled', () => {
  it('should never export under test, even with an endpoint', () => {
    const env = buildExportingTelemetryEnv({ NODE_ENV: 'test' });

    expect(isLogExportEnabled(env)).toBe(false);
  });

  it('should not export when the SDK is disabled, even with an endpoint', () => {
    const env = buildExportingTelemetryEnv({ OTEL_SDK_DISABLED: 'true' });

    expect(isLogExportEnabled(env)).toBe(false);
  });

  it('should read the disable switch regardless of case and spaces', () => {
    const env = buildExportingTelemetryEnv({ OTEL_SDK_DISABLED: ' TRUE ' });

    expect(isLogExportEnabled(env)).toBe(false);
  });

  it('should not export without any endpoint', () => {
    expect(isLogExportEnabled(buildTelemetryEnv())).toBe(false);
  });

  it('should not export when both endpoints are empty', () => {
    const env = buildTelemetryEnv({
      OTEL_EXPORTER_OTLP_ENDPOINT: '',
      OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: ' '
    });

    expect(isLogExportEnabled(env)).toBe(false);
  });

  it('should export with only the base endpoint', () => {
    expect(isLogExportEnabled(buildExportingTelemetryEnv())).toBe(true);
  });

  it('should export with only the logs endpoint', () => {
    const env = buildTelemetryEnv({
      OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: `${LOCAL_OTLP_ENDPOINT}/v1/logs`
    });

    expect(isLogExportEnabled(env)).toBe(true);
  });

  it.each(['production', 'development'])(
    'should export under %s when an endpoint is set',
    (nodeEnv) => {
      const env = buildExportingTelemetryEnv({ NODE_ENV: nodeEnv });

      expect(isLogExportEnabled(env)).toBe(true);
    }
  );

  it('should keep exporting when the disable switch is not true', () => {
    const env = buildExportingTelemetryEnv({ OTEL_SDK_DISABLED: 'false' });

    expect(isLogExportEnabled(env)).toBe(true);
  });
});

describe('batchLogProcessorLimits', () => {
  it('should leave every limit to the SDK defaults when none is set', () => {
    expect(batchLogProcessorLimits(buildTelemetryEnv())).toEqual({});
  });

  it('should read the queue, batch, delay and timeout limits', () => {
    const env = buildTelemetryEnv({
      OTEL_BLRP_MAX_QUEUE_SIZE: '4096',
      OTEL_BLRP_MAX_EXPORT_BATCH_SIZE: '256',
      OTEL_BLRP_SCHEDULE_DELAY: '500',
      OTEL_BLRP_EXPORT_TIMEOUT: '3000'
    });

    expect(batchLogProcessorLimits(env)).toEqual({
      maxQueueSize: 4096,
      maxExportBatchSize: 256,
      scheduledDelayMillis: 500,
      exportTimeoutMillis: 3000
    });
  });

  it.each(['0', '-5', 'many', ''])(
    'should ignore a limit that is not a positive number (%p)',
    (value) => {
      const env = buildTelemetryEnv({ OTEL_BLRP_MAX_QUEUE_SIZE: value });

      expect(batchLogProcessorLimits(env)).toEqual({});
    }
  );
});
