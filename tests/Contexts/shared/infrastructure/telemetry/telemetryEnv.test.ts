import {
  batchLogProcessorLimits,
  batchSpanProcessorLimits,
  deploymentEnvironment,
  isDeployedEnvironmentRefused,
  isLogExportEnabled,
  isMetricExportEnabled,
  isTraceExportEnabled,
  metricReaderLimits,
  replicaInstanceId
} from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildDeployedTelemetryEnv,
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

  it('should export under development when an endpoint is set', () => {
    const env = buildExportingTelemetryEnv({ NODE_ENV: 'development' });

    expect(isLogExportEnabled(env)).toBe(true);
  });

  it('should export from a deployed process tagged with a deployed environment', () => {
    expect(isLogExportEnabled(buildDeployedTelemetryEnv('prod'))).toBe(true);
  });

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

describe('isMetricExportEnabled', () => {
  it('should never export under test, even with an endpoint', () => {
    const env = buildExportingTelemetryEnv({ NODE_ENV: 'test' });

    expect(isMetricExportEnabled(env)).toBe(false);
  });

  it('should not export when the SDK is disabled, regardless of case', () => {
    const env = buildExportingTelemetryEnv({ OTEL_SDK_DISABLED: ' True ' });

    expect(isMetricExportEnabled(env)).toBe(false);
  });

  it('should not export without any endpoint', () => {
    expect(isMetricExportEnabled(buildTelemetryEnv())).toBe(false);
  });

  it('should not export when both endpoints are blank', () => {
    const env = buildTelemetryEnv({
      OTEL_EXPORTER_OTLP_ENDPOINT: ' ',
      OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: ''
    });

    expect(isMetricExportEnabled(env)).toBe(false);
  });

  it('should export with only the base endpoint', () => {
    expect(isMetricExportEnabled(buildExportingTelemetryEnv())).toBe(true);
  });

  it('should export metrics but not logs with only the metrics endpoint', () => {
    const env = buildTelemetryEnv({
      OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: `${LOCAL_OTLP_ENDPOINT}/v1/metrics`
    });

    expect(isMetricExportEnabled(env)).toBe(true);
    expect(isLogExportEnabled(env)).toBe(false);
  });

  it('should not export metrics with only the logs endpoint', () => {
    const env = buildTelemetryEnv({
      OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: `${LOCAL_OTLP_ENDPOINT}/v1/logs`
    });

    expect(isMetricExportEnabled(env)).toBe(false);
  });
});

describe('metricReaderLimits', () => {
  it('should leave the interval and timeout to the SDK defaults when none is set', () => {
    expect(metricReaderLimits(buildTelemetryEnv())).toEqual({});
  });

  it('should read the export interval and timeout', () => {
    const env = buildTelemetryEnv({
      OTEL_METRIC_EXPORT_INTERVAL: '15000',
      OTEL_METRIC_EXPORT_TIMEOUT: '10000'
    });

    expect(metricReaderLimits(env)).toEqual({
      exportIntervalMillis: 15000,
      exportTimeoutMillis: 10000
    });
  });

  it.each(['0', '-5', 'often', ''])(
    'should ignore an interval or timeout that is not a positive number (%p)',
    (value) => {
      const env = buildTelemetryEnv({
        OTEL_METRIC_EXPORT_INTERVAL: value,
        OTEL_METRIC_EXPORT_TIMEOUT: value
      });

      expect(metricReaderLimits(env)).toEqual({});
    }
  );

  it('should cut a timeout longer than the configured interval down to it', () => {
    const env = buildTelemetryEnv({
      OTEL_METRIC_EXPORT_INTERVAL: '15000',
      OTEL_METRIC_EXPORT_TIMEOUT: '30000'
    });

    expect(metricReaderLimits(env)).toEqual({
      exportIntervalMillis: 15000,
      exportTimeoutMillis: 15000
    });
  });

  it('should cut a timeout longer than the default interval down to it', () => {
    const env = buildTelemetryEnv({ OTEL_METRIC_EXPORT_TIMEOUT: '90000' });

    expect(metricReaderLimits(env)).toEqual({ exportTimeoutMillis: 60000 });
  });

  it('should keep a timeout shorter than the default interval', () => {
    const env = buildTelemetryEnv({ OTEL_METRIC_EXPORT_TIMEOUT: '10000' });

    expect(metricReaderLimits(env)).toEqual({ exportTimeoutMillis: 10000 });
  });
});

describe('isTraceExportEnabled', () => {
  it.each([
    'OTEL_EXPORTER_OTLP_ENDPOINT',
    'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT'
  ])('should export when %s is set', (variable) => {
    const env = buildTelemetryEnv({ [variable]: LOCAL_OTLP_ENDPOINT });

    expect(isTraceExportEnabled(env)).toBe(true);
  });

  it('should not export without any endpoint', () => {
    expect(isTraceExportEnabled(buildTelemetryEnv())).toBe(false);
  });

  it.each([{ NODE_ENV: 'test' }, { OTEL_SDK_DISABLED: 'true' }])(
    'should not export with %p, even with an endpoint',
    (overrides) => {
      const env = buildExportingTelemetryEnv(overrides);

      expect(isTraceExportEnabled(env)).toBe(false);
    }
  );
});

describe('batchSpanProcessorLimits', () => {
  it('should leave every limit to the SDK defaults when none is set', () => {
    expect(batchSpanProcessorLimits(buildTelemetryEnv())).toEqual({});
  });

  it('should read the queue, batch, delay and timeout limits of spans only', () => {
    const env = buildTelemetryEnv({
      OTEL_BSP_MAX_QUEUE_SIZE: '4096',
      OTEL_BSP_MAX_EXPORT_BATCH_SIZE: '256',
      OTEL_BSP_SCHEDULE_DELAY: '500',
      OTEL_BSP_EXPORT_TIMEOUT: '3000',
      OTEL_BLRP_MAX_QUEUE_SIZE: '8'
    });

    expect(batchSpanProcessorLimits(env)).toEqual({
      maxQueueSize: 4096,
      maxExportBatchSize: 256,
      scheduledDelayMillis: 500,
      exportTimeoutMillis: 3000
    });
  });
});

describe('deploymentEnvironment', () => {
  it('should default to local when no resource attribute is set', () => {
    expect(deploymentEnvironment(buildTelemetryEnv())).toBe('local');
  });

  it('should default to local when the resource attributes name no environment', () => {
    const env = buildTelemetryEnv({
      OTEL_RESOURCE_ATTRIBUTES: 'service.version=1.2.3'
    });

    expect(deploymentEnvironment(env)).toBe('local');
  });

  it('should read the environment among other attributes and surrounding spaces', () => {
    const env = buildTelemetryEnv({
      OTEL_RESOURCE_ATTRIBUTES:
        'service.version=1.2.3 , deployment.environment.name = prod ,team=agro'
    });

    expect(deploymentEnvironment(env)).toBe('prod');
  });

  it('should decode a percent-encoded environment', () => {
    const env = buildTelemetryEnv({
      OTEL_RESOURCE_ATTRIBUTES: 'deployment.environment.name=dev%2Dblue'
    });

    expect(deploymentEnvironment(env)).toBe('dev-blue');
  });

  it('should keep a malformed percent-encoded environment as written', () => {
    const env = buildTelemetryEnv({
      OTEL_RESOURCE_ATTRIBUTES: 'deployment.environment.name=dev%E0'
    });

    expect(deploymentEnvironment(env)).toBe('dev%E0');
  });

  it('should default to local when the environment is empty', () => {
    const env = buildTelemetryEnv({
      OTEL_RESOURCE_ATTRIBUTES: 'deployment.environment.name= '
    });

    expect(deploymentEnvironment(env)).toBe('local');
  });
});

describe('the gate for deployed processes', () => {
  const exportSwitches = [
    isLogExportEnabled,
    isMetricExportEnabled,
    isTraceExportEnabled
  ];

  it.each([
    ['without an environment', undefined],
    ['tagged local', 'local'],
    ['tagged with an unknown environment', 'staging']
  ])('should refuse every export from a deployed process %s', (_case, name) => {
    const env = buildDeployedTelemetryEnv(name);

    expect(exportSwitches.map((enabled) => enabled(env))).toEqual([
      false,
      false,
      false
    ]);
    expect(isDeployedEnvironmentRefused(env)).toBe(true);
  });

  it.each(['dev', 'prod'])(
    'should export every signal from a deployed process tagged %s',
    (name) => {
      const env = buildDeployedTelemetryEnv(name);

      expect(exportSwitches.map((enabled) => enabled(env))).toEqual([
        true,
        true,
        true
      ]);
      expect(isDeployedEnvironmentRefused(env)).toBe(false);
    }
  );

  it('should export under local from a process that is not deployed', () => {
    const env = buildExportingTelemetryEnv({ NODE_ENV: 'development' });

    expect(isLogExportEnabled(env)).toBe(true);
    expect(isDeployedEnvironmentRefused(env)).toBe(false);
  });

  it('should refuse nothing from a deployed process without an endpoint', () => {
    const env = buildTelemetryEnv({ NODE_ENV: 'production' });

    expect(isDeployedEnvironmentRefused(env)).toBe(false);
  });

  it('should stay off under test, whatever the environment', () => {
    const env = buildExportingTelemetryEnv({
      NODE_ENV: 'test',
      OTEL_RESOURCE_ATTRIBUTES: 'deployment.environment.name=prod'
    });

    expect(exportSwitches.map((enabled) => enabled(env))).toEqual([
      false,
      false,
      false
    ]);
    expect(isDeployedEnvironmentRefused(env)).toBe(false);
  });
});

describe('replicaInstanceId', () => {
  it('should return the replica id the host sets', () => {
    const env = buildTelemetryEnv({ RAILWAY_REPLICA_ID: 'replica-7' });

    expect(replicaInstanceId(env)).toBe('replica-7');
  });

  it.each([
    ['unset', undefined],
    ['empty', ' ']
  ])('should return nothing when the replica id is %s', (_case, value) => {
    const env = buildTelemetryEnv({ RAILWAY_REPLICA_ID: value });

    expect(replicaInstanceId(env)).toBeUndefined();
  });
});
