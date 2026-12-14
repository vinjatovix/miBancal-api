import type { HttpInstrumentationConfig } from '@opentelemetry/instrumentation-http';
import type { MongoDBInstrumentationConfig } from '@opentelemetry/instrumentation-mongodb';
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
import type {
  BatchSpanProcessorOptions,
  SpanProcessor
} from '@opentelemetry/sdk-trace';

import type { TelemetrySdk } from '../../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import type { TracingSdk } from '../../../../../../src/Contexts/shared/infrastructure/telemetry/tracingSetup.js';
import {
  buildFakeLogExporter,
  type FakeLogExporter
} from './fakeLogExporter.js';
import {
  buildFakeMetricExporter,
  type FakeMetricExporter
} from './fakeMetricExporter.js';
import {
  buildFakeSpanExporter,
  type FakeSpanExporter
} from './spanFixtures.js';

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
  loadTracing: jest.Mock<Promise<TracingSdk>, []>;
  spanProcessorOptions: BatchSpanProcessorOptions[];
  otlpSpanExporter: FakeSpanExporter;
  httpInstrumentations: HttpInstrumentationConfig[];
  mongoDbInstrumentations: MongoDBInstrumentationConfig[];
};

const buildFakeProcessor = (): LogRecordProcessor => ({
  onEmit: () => undefined,
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve()
});

const buildFakeSpanProcessor = (): SpanProcessor => ({
  onStart: () => undefined,
  onEnd: () => undefined,
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve()
});

const buildFakeInstrumentation = (instrumentationName: string) => ({
  instrumentationName,
  instrumentationVersion: '0.0.0',
  enable: () => undefined,
  disable: () => undefined,
  setTracerProvider: () => undefined,
  setMeterProvider: () => undefined,
  setConfig: () => undefined,
  getConfig: () => ({})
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

  const spanProcessorOptions: BatchSpanProcessorOptions[] = [];
  const otlpSpanExporter = buildFakeSpanExporter();
  const httpInstrumentations: HttpInstrumentationConfig[] = [];
  const mongoDbInstrumentations: MongoDBInstrumentationConfig[] = [];
  const tracingSdk: TracingSdk = {
    createBatchSpanProcessor: (options) => {
      spanProcessorOptions.push(options);
      return buildFakeSpanProcessor();
    },
    createTraceExporter: () => otlpSpanExporter,
    createHttpInstrumentation: (config) => {
      httpInstrumentations.push(config);
      return buildFakeInstrumentation('http');
    },
    createMongoDbInstrumentation: (config) => {
      mongoDbInstrumentations.push(config);
      return buildFakeInstrumentation('mongodb');
    },
    dropAggregation: { type: AggregationType.DROP }
  };
  const loadTracing = jest.fn<Promise<TracingSdk>, []>(() =>
    Promise.resolve(tracingSdk)
  );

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
    loadTracing,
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
    shutdown,
    loadTracing,
    spanProcessorOptions,
    otlpSpanExporter,
    httpInstrumentations,
    mongoDbInstrumentations
  };
};
