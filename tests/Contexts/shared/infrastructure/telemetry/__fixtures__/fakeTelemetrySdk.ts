import {
  hostDetector,
  processDetector,
  resourceAttributesEnvDetector,
  resourceFromAttributes
} from '@opentelemetry/resources';
import type {
  BatchLogRecordProcessorOptions,
  LogRecordProcessor
} from '@opentelemetry/sdk-logs';
import {
  AggregationTemporality,
  AggregationType,
  type IMetricReader,
  type PeriodicExportingMetricReaderOptions
} from '@opentelemetry/sdk-metrics';
import type { NodeSDKConfiguration } from '@opentelemetry/sdk-node';

import type { TelemetrySdk } from '../../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildFakeLogExporter,
  type FakeLogExporter
} from './fakeLogExporter.js';
import {
  buildFakeMetricExporter,
  type FakeMetricExporter
} from './fakeMetricExporter.js';

export type FakeTelemetrySdk = {
  loadSdk: jest.Mock<Promise<TelemetrySdk>, []>;
  nodeSdkConfigurations: Partial<NodeSDKConfiguration>[];
  batchProcessorOptions: BatchLogRecordProcessorOptions[];
  otlpExporter: FakeLogExporter;
  metricReaderOptions: PeriodicExportingMetricReaderOptions[];
  otlpMetricExporter: FakeMetricExporter;
  createMetricReader: jest.Mock<
    IMetricReader,
    [PeriodicExportingMetricReaderOptions]
  >;
  start: jest.Mock<void, []>;
  shutdown: jest.Mock<Promise<void>, []>;
};

const buildFakeProcessor = (): LogRecordProcessor => ({
  onEmit: () => undefined,
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve()
});

const buildFakeMetricReader = (): IMetricReader => ({
  setMetricProducer: () => undefined,
  selectAggregation: () => ({ type: AggregationType.DEFAULT }),
  selectAggregationTemporality: () => AggregationTemporality.CUMULATIVE,
  selectCardinalityLimit: () => 2000,
  collect: () => Promise.reject(new TypeError('Fake reader cannot collect')),
  shutdown: () => Promise.resolve(),
  forceFlush: () => Promise.resolve()
});

export const buildFakeTelemetrySdk = (): FakeTelemetrySdk => {
  const nodeSdkConfigurations: Partial<NodeSDKConfiguration>[] = [];
  const batchProcessorOptions: BatchLogRecordProcessorOptions[] = [];
  const otlpExporter = buildFakeLogExporter();
  const metricReaderOptions: PeriodicExportingMetricReaderOptions[] = [];
  const otlpMetricExporter = buildFakeMetricExporter();
  const createMetricReader = jest.fn<
    IMetricReader,
    [PeriodicExportingMetricReaderOptions]
  >((options) => {
    metricReaderOptions.push(options);
    return buildFakeMetricReader();
  });
  const start = jest.fn<void, []>();
  const shutdown = jest.fn<Promise<void>, []>(() => Promise.resolve());

  const sdk: TelemetrySdk = {
    createNodeSdk: (configuration) => {
      nodeSdkConfigurations.push(configuration);
      return { start, shutdown };
    },
    createBatchLogProcessor: (options) => {
      batchProcessorOptions.push(options);
      return buildFakeProcessor();
    },
    createLogExporter: () => otlpExporter,
    createMetricReader,
    createMetricExporter: () => otlpMetricExporter,
    resourceFromAttributes,
    resourceDetectors: [
      resourceAttributesEnvDetector,
      hostDetector,
      processDetector
    ]
  };

  return {
    loadSdk: jest.fn<Promise<TelemetrySdk>, []>(() => Promise.resolve(sdk)),
    nodeSdkConfigurations,
    batchProcessorOptions,
    otlpExporter,
    metricReaderOptions,
    otlpMetricExporter,
    createMetricReader,
    start,
    shutdown
  };
};
