import type { NodeSDKConfiguration } from '@opentelemetry/sdk-node';

import type * as Telemetry from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import type * as OutageNoticing from '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingLogExporter.js';
import {
  buildFakeTelemetrySdk,
  type FakeTelemetrySdk
} from './__fixtures__/fakeTelemetrySdk.js';
import {
  buildExportingTelemetryEnv,
  buildTelemetryEnv
} from './__fixtures__/telemetryEnvFixtures.js';

const TELEMETRY_MODULE =
  '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
const OUTAGE_NOTICING_MODULE =
  '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingLogExporter.js';
const LOAD_ENV_MODULE =
  '../../../../../src/shared/infrastructure/config/loadEnvFile.js';
const SDK_NODE_MODULE = '@opentelemetry/sdk-node';
const SERVICE_NAME = 'service.name';

type LoadedTelemetry = {
  telemetry: typeof Telemetry;
  outageNoticing: typeof OutageNoticing;
};

const loadTelemetry = (): LoadedTelemetry => {
  let loaded: LoadedTelemetry | undefined;
  jest.isolateModules(() => {
    jest.doMock(LOAD_ENV_MODULE, () => ({ loadEnvFile: jest.fn() }));
    loaded = {
      telemetry: jest.requireActual<typeof Telemetry>(TELEMETRY_MODULE),
      outageNoticing: jest.requireActual<typeof OutageNoticing>(
        OUTAGE_NOTICING_MODULE
      )
    };
  });
  if (loaded === undefined) throw new TypeError('Telemetry did not load');
  return loaded;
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
    it('should not load the SDK without an endpoint', async () => {
      process.env = buildTelemetryEnv();
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk);

      expect(fake.loadSdk).not.toHaveBeenCalled();
    });

    it('should not load the SDK under test, even with an endpoint', async () => {
      process.env = buildExportingTelemetryEnv({ NODE_ENV: 'test' });
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk);

      expect(fake.loadSdk).not.toHaveBeenCalled();
    });
  });

  describe('when the export is on', () => {
    beforeEach(() => {
      process.env = buildExportingTelemetryEnv();
    });

    it('should start one SDK named after the process', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry(
        { serviceName: 'outbox-worker' },
        fake.loadSdk
      );

      expect(onlyConfiguration().resource?.attributes[SERVICE_NAME]).toBe(
        'outbox-worker'
      );
      expect(fake.start).toHaveBeenCalledTimes(1);
    });

    it('should send logs only: no spans, metrics or instrumentations', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk);

      expect(onlyConfiguration()).toMatchObject({
        spanProcessors: [],
        metricReaders: [],
        instrumentations: []
      });
      expect(onlyConfiguration().logRecordProcessors).toHaveLength(1);
    });

    it('should batch the records through the outage-noticing exporter around the OTLP one', async () => {
      const { telemetry, outageNoticing } = loadTelemetry();

      await telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk);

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

      await telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk);

      expect(fake.batchProcessorOptions[0]).toMatchObject({
        maxQueueSize: 1024
      });
    });

    it('should not start a second SDK when called again', async () => {
      const { telemetry } = loadTelemetry();

      await telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk);
      await telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk);

      expect(fake.loadSdk).toHaveBeenCalledTimes(1);
      expect(fake.start).toHaveBeenCalledTimes(1);
    });

    it('should keep the process running without telemetry when the SDK cannot start', async () => {
      const warn = jest
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined);
      fake.start.mockImplementation(() => {
        throw new TypeError('Invalid OTLP endpoint');
      });
      const { telemetry } = loadTelemetry();

      await expect(
        telemetry.startTelemetry({ serviceName: 'agro-api' }, fake.loadSdk)
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });

  describe('with the real SDK modules', () => {
    beforeEach(() => {
      process.env = buildExportingTelemetryEnv();
    });

    it('should detect environment, host and process attributes but no instance id', async () => {
      const configurations: Partial<NodeSDKConfiguration>[] = [];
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

      await telemetry?.startTelemetry({ serviceName: 'weather-worker' });

      const [configuration] = configurations;
      const detectorNames = (configuration?.resourceDetectors ?? []).map(
        (detector) => detector.constructor.name
      );
      expect(detectorNames).toEqual([
        'ResourceAttributesEnvDetector',
        'HostDetector',
        'ProcessDetector'
      ]);
      await Promise.all(
        (configuration?.logRecordProcessors ?? []).map((processor) =>
          processor.shutdown()
        )
      );
    });
  });
});
