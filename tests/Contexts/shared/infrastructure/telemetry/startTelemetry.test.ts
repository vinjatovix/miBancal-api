import type { IncomingMessage } from 'node:http';
import { inspect } from 'node:util';

import { INVALID_SPAN_CONTEXT, trace } from '@opentelemetry/api';
import type { HttpInstrumentationConfig } from '@opentelemetry/instrumentation-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  AggregationTemporality,
  AggregationType,
  InstrumentType
} from '@opentelemetry/sdk-metrics';
import type { NodeSDKConfiguration } from '@opentelemetry/sdk-node';

import type * as Telemetry from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import type * as OutageNoticing from '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingLogExporter.js';
import type * as OutageNoticingMetrics from '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingMetricExporter.js';
import { REDACTED } from '../../../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import { seeded } from '../../plugins/masking/__fixtures__/seededValues.js';
import { EXPORT_FAILED } from './__fixtures__/fakeLogExporter.js';
import { buildEmptyResourceMetrics } from './__fixtures__/fakeMetricExporter.js';
import {
  buildFakeTelemetrySdk,
  type FakeTelemetrySdk
} from './__fixtures__/fakeTelemetrySdk.js';
import {
  buildReadableSpan,
  KEPT_SPAN_ATTRIBUTES
} from './__fixtures__/spanFixtures.js';
import {
  buildDeployedTelemetryEnv,
  buildExportingTelemetryEnv,
  buildTelemetryEnv,
  deploymentEnvironmentAttribute,
  LOCAL_OTLP_ENDPOINT
} from './__fixtures__/telemetryEnvFixtures.js';
import {
  captureNoticesByLevel,
  captureTelemetryNotices
} from './__fixtures__/telemetryNotices.js';

const TELEMETRY_MODULE =
  '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
const OUTAGE_NOTICING_MODULE =
  '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingLogExporter.js';
const OUTAGE_NOTICING_METRICS_MODULE =
  '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingMetricExporter.js';
const LOAD_ENV_MODULE =
  '../../../../../src/shared/infrastructure/config/loadEnvFile.js';
const SDK_NODE_MODULE = '@opentelemetry/sdk-node';
const SERVICE_NAME = 'service.name';
const ENVIRONMENT_NAME = 'deployment.environment.name';
const SERVICE_INSTANCE_ID = 'service.instance.id';
const ENVIRONMENT_REFUSED_NOTICE =
  'Telemetry export is off: a deployed process needs deployment.environment.name dev or prod';
const START_FAILED_NOTICE = 'Telemetry export could not start';

type LoadedTelemetry = {
  telemetry: typeof Telemetry;
  outageNoticing: typeof OutageNoticing;
  outageNoticingMetrics: typeof OutageNoticingMetrics;
};

const buildRequest = (url: string): IncomingMessage =>
  ({ url, method: 'GET' }) as IncomingMessage;

const buildNamedSpan = () => {
  const span = trace.wrapSpanContext(INVALID_SPAN_CONTEXT);

  return {
    span,
    updateName: jest.spyOn(span, 'updateName'),
    setAttribute: jest.spyOn(span, 'setAttribute')
  };
};

const loadTelemetry = (): LoadedTelemetry => {
  let loaded: LoadedTelemetry | undefined;
  jest.isolateModules(() => {
    jest.doMock(LOAD_ENV_MODULE, () => ({ loadEnvFile: jest.fn() }));
    loaded = {
      telemetry: jest.requireActual<typeof Telemetry>(TELEMETRY_MODULE),
      outageNoticing: jest.requireActual<typeof OutageNoticing>(
        OUTAGE_NOTICING_MODULE
      ),
      outageNoticingMetrics: jest.requireActual<typeof OutageNoticingMetrics>(
        OUTAGE_NOTICING_METRICS_MODULE
      )
    };
  });
  if (loaded === undefined) throw new TypeError('Telemetry did not load');
  return loaded;
};

const LOGS_ONLY = {
  serviceName: 'agro-api',
  metrics: false,
  tracing: false
} as const;
const WITH_METRICS = {
  serviceName: 'agro-api',
  metrics: true,
  tracing: false
} as const;
const WITH_TRACING = {
  serviceName: 'outbox-worker',
  metrics: true,
  tracing: {}
} as const;
const HTTP_TRACING = {
  serviceName: 'agro-api',
  metrics: true,
  tracing: {
    http: {
      ignoredPath: '/api/v1/health',
      routeOf: (request: IncomingMessage) =>
        request.url === '/unknown' ? 'unmatched' : '/api/v1/beds/:id'
    }
  }
};

describe('startTelemetry', () => {
  const originalEnv = process.env;
  let fake: FakeTelemetrySdk;

  beforeEach(() => {
    fake = buildFakeTelemetrySdk();
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  const onlyConfiguration = (): Partial<NodeSDKConfiguration> => {
    expect(fake.nodeSdkConfigurations).toHaveLength(1);
    const [configuration] = fake.nodeSdkConfigurations;
    if (configuration === undefined) throw new TypeError('No SDK was built');
    return configuration;
  };

  describe('when the export is off', () => {
    let warn: jest.Mock;

    beforeEach(() => {
      ({ warn } = captureNoticesByLevel());
    });

    it('should not load the SDK without an endpoint', async () => {
      process.env = buildTelemetryEnv();
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(fake.loadSdk).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    });

    it('should not load the SDK under test, even with an endpoint and metrics on', async () => {
      process.env = buildExportingTelemetryEnv({ NODE_ENV: 'test' });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(fake.loadSdk).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    });

    it('should not load the SDK when it is disabled, even with an endpoint and metrics on', async () => {
      process.env = buildExportingTelemetryEnv({ OTEL_SDK_DISABLED: 'true' });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(fake.loadSdk).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    });

    it('should not load the SDK when only metrics have an endpoint and the process exports none', async () => {
      process.env = buildTelemetryEnv({
        OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: `${LOCAL_OTLP_ENDPOINT}/v1/metrics`
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(
        { serviceName: 'weather-worker', metrics: false, tracing: false },
        fake.loadSdk
      );

      expect(fake.loadSdk).not.toHaveBeenCalled();
    });
  });

  describe('when the log export is on', () => {
    beforeEach(() => {
      process.env = buildExportingTelemetryEnv();
    });

    it('should start one SDK named after the process', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(
        { serviceName: 'outbox-worker', metrics: false, tracing: false },
        fake.loadSdk
      );

      expect(onlyConfiguration().resource?.attributes[SERVICE_NAME]).toBe(
        'outbox-worker'
      );
      expect(fake.start).toHaveBeenCalledTimes(1);
    });

    it('should send logs only from a process that exports no metrics', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(
        { serviceName: 'weather-worker', metrics: false, tracing: false },
        fake.loadSdk
      );

      expect(onlyConfiguration()).toMatchObject({
        spanProcessors: [],
        metricReaders: [],
        instrumentations: []
      });
      expect(onlyConfiguration().logRecordProcessors).toHaveLength(1);
      expect(fake.createMetricReader).not.toHaveBeenCalled();
    });

    it('should batch the records through the outage-noticing exporter around the OTLP one', async () => {
      const { telemetry, outageNoticing } = loadTelemetry();

      await telemetry.startTelemetry(LOGS_ONLY, fake.loadSdk);

      expect(fake.batchProcessorOptions).toHaveLength(1);
      const exporter = fake.batchProcessorOptions[0]?.exporter;
      expect(exporter).toBeInstanceOf(outageNoticing.OutageNoticingLogExporter);
      await exporter?.forceFlush();
      expect(fake.otlpExporter.forceFlush).toHaveBeenCalledTimes(1);
    });

    it('should pass the batch limits set in the environment', async () => {
      process.env = buildExportingTelemetryEnv({
        OTEL_BLRP_MAX_QUEUE_SIZE: '1024'
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(LOGS_ONLY, fake.loadSdk);

      expect(fake.batchProcessorOptions[0]).toMatchObject({
        maxQueueSize: 1024
      });
    });

    it('should not start a second SDK when called again', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(LOGS_ONLY, fake.loadSdk);
      await telemetry.startTelemetry(LOGS_ONLY, fake.loadSdk);

      expect(fake.loadSdk).toHaveBeenCalledTimes(1);
      expect(fake.start).toHaveBeenCalledTimes(1);
    });
  });

  describe('the environment of the exported data', () => {
    it('should tag the resource local when no environment is set', async () => {
      process.env = buildExportingTelemetryEnv();
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(LOGS_ONLY, fake.loadSdk);

      expect(onlyConfiguration().resource?.attributes[ENVIRONMENT_NAME]).toBe(
        'local'
      );
    });

    it('should tag the resource with the environment set in the resource attributes', async () => {
      process.env = buildExportingTelemetryEnv({
        OTEL_RESOURCE_ATTRIBUTES: deploymentEnvironmentAttribute('dev')
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(LOGS_ONLY, fake.loadSdk);

      expect(onlyConfiguration().resource?.attributes[ENVIRONMENT_NAME]).toBe(
        'dev'
      );
    });

    it('should start the SDK from a deployed process tagged prod', async () => {
      process.env = buildDeployedTelemetryEnv('prod');
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(LOGS_ONLY, fake.loadSdk);

      expect(fake.start).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['without an environment', undefined],
      ['tagged local', 'local']
    ])(
      'should load no SDK and write one error from a deployed process %s',
      async (_case, environment) => {
        const captured = captureTelemetryNotices();
        process.env = buildDeployedTelemetryEnv(environment);
        const { telemetry } = loadTelemetry();

        await expect(
          telemetry.startTelemetry(WITH_TRACING, fake.loadSdk)
        ).resolves.toBeUndefined();

        expect(fake.loadSdk).not.toHaveBeenCalled();
        expect(captured.notices()).toEqual([
          expect.objectContaining({
            level: 'error',
            service: 'telemetry',
            message: ENVIRONMENT_REFUSED_NOTICE
          })
        ]);
      }
    );
  });

  describe('when the metrics export is on', () => {
    beforeEach(() => {
      process.env = buildExportingTelemetryEnv();
    });

    it('should read metrics with one reader alongside the logs', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(onlyConfiguration().metricReaders).toHaveLength(1);
      expect(onlyConfiguration().logRecordProcessors).toHaveLength(1);
      expect(onlyConfiguration()).toMatchObject({
        spanProcessors: [],
        instrumentations: []
      });
    });

    it('should export the metrics through the outage-noticing exporter around the OTLP one', async () => {
      const { telemetry, outageNoticingMetrics } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(fake.metricReaderOptions).toHaveLength(1);
      const exporter = fake.metricReaderOptions[0]?.exporter;
      expect(exporter).toBeInstanceOf(
        outageNoticingMetrics.OutageNoticingMetricExporter
      );
      await exporter?.forceFlush();
      expect(fake.otlpMetricExporter.forceFlush).toHaveBeenCalledTimes(1);
    });

    it('should export the metrics with the replica id, inside the outage-noticing exporter', async () => {
      process.env = buildExportingTelemetryEnv({
        RAILWAY_REPLICA_ID: 'replica-7f3c'
      });
      const { telemetry, outageNoticingMetrics } = loadTelemetry();
      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);
      const exporter = fake.metricReaderOptions[0]?.exporter;

      exporter?.export(
        buildEmptyResourceMetrics(
          resourceFromAttributes({ [SERVICE_NAME]: 'agro-api' })
        ),
        jest.fn()
      );

      expect(exporter).toBeInstanceOf(
        outageNoticingMetrics.OutageNoticingMetricExporter
      );
      const [batch] = fake.otlpMetricExporter.export.mock.calls[0] ?? [];
      expect(batch?.resource.attributes).toMatchObject({
        [SERVICE_NAME]: 'agro-api',
        [SERVICE_INSTANCE_ID]: 'replica-7f3c'
      });
    });

    it('should keep the replica id off the resource that logs and traces share', async () => {
      process.env = buildExportingTelemetryEnv({
        RAILWAY_REPLICA_ID: 'replica-7f3c'
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      expect(onlyConfiguration().resource?.attributes).not.toHaveProperty(
        SERVICE_INSTANCE_ID
      );
    });

    it('should pass the export interval and timeout set in the environment', async () => {
      process.env = buildExportingTelemetryEnv({
        OTEL_METRIC_EXPORT_INTERVAL: '15000',
        OTEL_METRIC_EXPORT_TIMEOUT: '30000'
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(fake.metricReaderOptions[0]).toMatchObject({
        exportIntervalMillis: 15000,
        exportTimeoutMillis: 15000
      });
    });

    it('should export metrics without logs when only the metrics endpoint is set', async () => {
      process.env = buildTelemetryEnv({
        OTEL_EXPORTER_OTLP_METRICS_ENDPOINT: `${LOCAL_OTLP_ENDPOINT}/v1/metrics`
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(onlyConfiguration().metricReaders).toHaveLength(1);
      expect(onlyConfiguration().logRecordProcessors).toEqual([]);
      expect(fake.batchProcessorOptions).toHaveLength(0);
    });
  });

  describe('when the trace export is on', () => {
    beforeEach(() => {
      process.env = buildExportingTelemetryEnv();
    });

    const serverHooks = async (): Promise<HttpInstrumentationConfig> => {
      const { telemetry } = loadTelemetry();
      await telemetry.startTelemetry(HTTP_TRACING, fake.loadSdk);
      const [config] = fake.httpInstrumentations;
      if (config === undefined) throw new TypeError('No HTTP instrumentation');
      return config;
    };

    it('should build no span processor and load no instrumentation with tracing off', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(fake.loadTracing).not.toHaveBeenCalled();
      expect(onlyConfiguration()).toMatchObject({
        spanProcessors: [],
        instrumentations: [],
        views: []
      });
    });

    it('should start the SDK when only the traces endpoint is set', async () => {
      process.env = buildTelemetryEnv({
        OTEL_EXPORTER_OTLP_TRACES_ENDPOINT: `${LOCAL_OTLP_ENDPOINT}/v1/traces`
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      expect(fake.start).toHaveBeenCalledTimes(1);
      expect(onlyConfiguration().spanProcessors).toHaveLength(1);
      expect(onlyConfiguration().logRecordProcessors).toEqual([]);
      expect(onlyConfiguration().metricReaders).toEqual([]);
    });

    it('should trace nothing when only the logs have an endpoint', async () => {
      process.env = buildTelemetryEnv({
        OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: `${LOCAL_OTLP_ENDPOINT}/v1/logs`
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      expect(fake.loadTracing).not.toHaveBeenCalled();
      expect(onlyConfiguration()).toMatchObject({
        spanProcessors: [],
        instrumentations: [],
        views: []
      });
    });

    it('should pass no sampler and an empty global propagator', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      expect(onlyConfiguration()).not.toHaveProperty('sampler');
      expect(onlyConfiguration().textMapPropagator).toBeNull();
    });

    it('should export sanitized spans', async () => {
      const { telemetry } = loadTelemetry();
      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      fake.spanProcessorOptions[0]?.exporter.export(
        [buildReadableSpan()],
        jest.fn()
      );

      const [spans] = fake.otlpSpanExporter.export.mock.calls[0] ?? [];
      expect(spans?.[0]?.attributes).toEqual(KEPT_SPAN_ATTRIBUTES);
    });

    it('should warn when the span export fails', async () => {
      const { warn } = captureNoticesByLevel();
      fake.otlpSpanExporter.answerWith(EXPORT_FAILED);
      const { telemetry } = loadTelemetry();
      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      fake.spanProcessorOptions[0]?.exporter.export([], jest.fn());

      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Trace export'),
        expect.objectContaining({ signal: 'Trace' })
      );
    });

    it('should pass the span batch limits set in the environment', async () => {
      process.env = buildExportingTelemetryEnv({
        OTEL_BSP_MAX_QUEUE_SIZE: '1024',
        OTEL_BSP_SCHEDULE_DELAY: '200'
      });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      expect(fake.spanProcessorOptions[0]).toMatchObject({
        maxQueueSize: 1024,
        scheduledDelayMillis: 200
      });
    });

    it('should drop the metrics of both instrumentations', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      expect(onlyConfiguration().views).toEqual(
        [
          '@opentelemetry/instrumentation-http',
          '@opentelemetry/instrumentation-mongodb'
        ].map((meterName) => ({
          meterName,
          aggregation: { type: AggregationType.DROP }
        }))
      );
    });

    it('should trace database calls of a worker only under a parent and no HTTP', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_TRACING, fake.loadSdk);

      expect(fake.mongoDbInstrumentations).toEqual([
        { requireParentSpan: true }
      ]);
      expect(fake.httpInstrumentations).toEqual([]);
    });

    it('should trace incoming requests only', async () => {
      const config = await serverHooks();

      expect(config.disableOutgoingRequestInstrumentation).toBe(true);
    });

    it.each([
      ['/api/v1/health', true],
      ['/api/v1/health?probe=1', true],
      ['/api/v1/health/', true],
      ['/api/v1/healthy', false],
      ['/api/v1/beds', false]
    ])('should decide whether to ignore %s', async (url, ignored) => {
      const config = await serverHooks();

      expect(config.ignoreIncomingRequestHook?.(buildRequest(url))).toBe(
        ignored
      );
    });

    it('should name the server span with the method and the route template', async () => {
      const config = await serverHooks();
      const { span, updateName, setAttribute } = buildNamedSpan();

      config.applyCustomAttributesOnSpan?.(
        span,
        buildRequest('/api/v1/beds/7'),
        buildRequest('/api/v1/beds/7')
      );

      expect(updateName).toHaveBeenCalledWith('GET /api/v1/beds/:id');
      expect(setAttribute).toHaveBeenCalledWith(
        'http.route',
        '/api/v1/beds/:id'
      );
    });

    it('should keep the name of a request that matched no route', async () => {
      const config = await serverHooks();
      const { span, updateName, setAttribute } = buildNamedSpan();

      config.applyCustomAttributesOnSpan?.(
        span,
        buildRequest('/unknown'),
        buildRequest('/unknown')
      );

      expect(updateName).not.toHaveBeenCalled();
      expect(setAttribute).not.toHaveBeenCalled();
    });
  });

  describe('when the SDK cannot start', () => {
    let warn: jest.Mock;

    beforeEach(() => {
      process.env = buildExportingTelemetryEnv();
      ({ warn } = captureNoticesByLevel());
    });

    it('should keep the process running and warn once when starting fails', async () => {
      fake.start.mockImplementation(() => {
        throw new TypeError('Invalid OTLP endpoint');
      });
      const { telemetry } = loadTelemetry();

      await expect(
        telemetry.startTelemetry(WITH_METRICS, fake.loadSdk)
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        START_FAILED_NOTICE,
        expect.objectContaining({ cause: 'Invalid OTLP endpoint' })
      );
    });

    it('should keep the process running and warn once when the SDK cannot load', async () => {
      fake.loadSdk.mockRejectedValue(new TypeError('Cannot find module'));
      const { telemetry } = loadTelemetry();

      await expect(
        telemetry.startTelemetry(WITH_METRICS, fake.loadSdk)
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        START_FAILED_NOTICE,
        expect.objectContaining({ cause: 'Cannot find module' })
      );
    });

    it('should mask personal data in the start failure', async () => {
      fake.loadSdk.mockRejectedValue(new TypeError(`denied ${seeded.email}`));
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(WITH_METRICS, fake.loadSdk);

      expect(warn).toHaveBeenCalledWith(
        START_FAILED_NOTICE,
        expect.objectContaining({ cause: `denied ${REDACTED}` })
      );
      expect(inspect(warn.mock.calls)).not.toContain(seeded.email);
    });

    it('should keep the process running and warn once when the metrics reader cannot be built', async () => {
      fake.createMetricReader.mockImplementation(() => {
        throw new TypeError('Invalid export interval');
      });
      const { telemetry } = loadTelemetry();

      await expect(
        telemetry.startTelemetry(WITH_METRICS, fake.loadSdk)
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(fake.start).not.toHaveBeenCalled();
    });
  });

  describe('with the real SDK modules', () => {
    const configurations: Partial<NodeSDKConfiguration>[] = [];

    const loadWithRealModules = (): typeof Telemetry | undefined => {
      let telemetry: typeof Telemetry | undefined;
      jest.isolateModules(() => {
        jest.doMock(LOAD_ENV_MODULE, () => ({ loadEnvFile: jest.fn() }));
        jest.doMock(SDK_NODE_MODULE, () => ({
          NodeSDK: jest.fn((configuration: Partial<NodeSDKConfiguration>) => {
            configurations.push(configuration);
            return { start: jest.fn(), shutdown: jest.fn() };
          })
        }));
        telemetry = jest.requireActual<typeof Telemetry>(TELEMETRY_MODULE);
      });
      return telemetry;
    };

    beforeEach(() => {
      process.env = buildExportingTelemetryEnv();
      configurations.length = 0;
    });

    afterEach(async () => {
      await Promise.all(
        configurations.flatMap((configuration) => [
          ...(configuration.logRecordProcessors ?? []).map((processor) =>
            processor.shutdown()
          ),
          ...(configuration.metricReaders ?? []).map((reader) =>
            reader.shutdown()
          )
        ])
      );
    });

    it('should detect environment and process attributes but no host and no instance id', async () => {
      const telemetry = loadWithRealModules();

      await telemetry?.startTelemetry({
        serviceName: 'weather-worker',
        metrics: false,
        tracing: false
      });

      const [configuration] = configurations;
      const detectorNames = (configuration?.resourceDetectors ?? []).map(
        (detector) => detector.constructor.name
      );
      expect(detectorNames).toEqual([
        'ResourceAttributesEnvDetector',
        'ProcessDetector'
      ]);
    });

    it('should read metrics with a periodic exporting reader that reports only the latest gauge observation', async () => {
      const telemetry = loadWithRealModules();

      await telemetry?.startTelemetry(WITH_METRICS);

      const readers = configurations[0]?.metricReaders ?? [];
      expect(readers.map((reader) => reader.constructor.name)).toEqual([
        'PeriodicExportingMetricReader'
      ]);
      expect(
        readers[0]?.selectAggregationTemporality(
          InstrumentType.OBSERVABLE_GAUGE
        )
      ).toBe(AggregationTemporality.DELTA);
    });
  });
});
