import type {
  ResourceDetector,
  resourceFromAttributes
} from '@opentelemetry/resources';
import type {
  BatchLogRecordProcessorOptions,
  LogRecordExporter,
  LogRecordProcessor
} from '@opentelemetry/sdk-logs';
import type {
  IMetricReader,
  PeriodicExportingMetricReaderOptions,
  PushMetricExporter
} from '@opentelemetry/sdk-metrics';
import type { NodeSDKConfiguration } from '@opentelemetry/sdk-node';

import { loadEnvFile } from '../../../../shared/infrastructure/config/loadEnvFile.js';
import { maskArguments } from '../../plugins/masking/maskValue.js';
import { OutageNoticingLogExporter } from './OutageNoticingLogExporter.js';
import { OutageNoticingMetricExporter } from './OutageNoticingMetricExporter.js';
import {
  batchLogProcessorLimits,
  isLogExportEnabled,
  isMetricExportEnabled,
  isTraceExportEnabled,
  metricReaderLimits
} from './telemetryEnv.js';
import {
  buildTracing,
  loadTracingSdk,
  type Tracing,
  type TracingConfiguration,
  type TracingSdk
} from './tracingSetup.js';

export type StartedTelemetry = { shutdown(): Promise<void> };

type StartableTelemetry = StartedTelemetry & { start(): void };

export type TelemetrySdk = {
  createNodeSdk: (
    configuration: Partial<NodeSDKConfiguration>
  ) => StartableTelemetry;
  createBatchLogProcessor: (
    options: BatchLogRecordProcessorOptions
  ) => LogRecordProcessor;
  createLogExporter: () => LogRecordExporter;
  createMetricReader: (
    options: PeriodicExportingMetricReaderOptions
  ) => IMetricReader;
  createMetricExporter: () => PushMetricExporter;
  loadTracing: () => Promise<TracingSdk>;
  resourceFromAttributes: typeof resourceFromAttributes;
  resourceDetectors: ResourceDetector[];
};

export type TelemetrySdkLoader = () => Promise<TelemetrySdk>;

export type TelemetryOptions = {
  serviceName: string;
  metrics: boolean;
  tracing: false | Tracing;
};

type ExportedSignals = { logs: boolean; metrics: boolean; traces: boolean };

const SERVICE_NAME_ATTRIBUTE = 'service.name';

let startup: Promise<void> | undefined;
let started: StartedTelemetry | undefined;

// Loaded only when an export is on, so a process without an endpoint starts
// exactly as it did before telemetry existed.
const defaultSdkLoader: TelemetrySdkLoader = async () => {
  const [sdkNode, sdkLogs, logExporter, sdkMetrics, metricExporter, resources] =
    await Promise.all([
      import('@opentelemetry/sdk-node'),
      import('@opentelemetry/sdk-logs'),
      import('@opentelemetry/exporter-logs-otlp-proto'),
      import('@opentelemetry/sdk-metrics'),
      import('./otlpMetricExporter.js'),
      import('@opentelemetry/resources')
    ]);

  return {
    createNodeSdk: (configuration) => new sdkNode.NodeSDK(configuration),
    createBatchLogProcessor: (options) =>
      new sdkLogs.BatchLogRecordProcessor(options),
    createLogExporter: () => new logExporter.OTLPLogExporter(),
    createMetricReader: (options) =>
      new sdkMetrics.PeriodicExportingMetricReader(options),
    createMetricExporter: metricExporter.createOtlpMetricExporter,
    loadTracing: loadTracingSdk,
    resourceFromAttributes: resources.resourceFromAttributes,
    // No serviceInstanceIdDetector: its id changes on every restart and Loki
    // would index each one as a new label value.
    resourceDetectors: [
      resources.resourceAttributesEnvDetector,
      resources.hostDetector,
      resources.processDetector
    ]
  };
};

const buildLogProcessors = (
  sdk: TelemetrySdk,
  signals: ExportedSignals
): LogRecordProcessor[] =>
  signals.logs
    ? [
        sdk.createBatchLogProcessor({
          exporter: new OutageNoticingLogExporter(sdk.createLogExporter()),
          ...batchLogProcessorLimits(process.env)
        })
      ]
    : [];

const buildMetricReaders = (
  sdk: TelemetrySdk,
  signals: ExportedSignals
): IMetricReader[] =>
  signals.metrics
    ? [
        sdk.createMetricReader({
          exporter: new OutageNoticingMetricExporter(
            sdk.createMetricExporter()
          ),
          ...metricReaderLimits(process.env)
        })
      ]
    : [];

const NO_TRACING: TracingConfiguration = {
  spanProcessors: [],
  instrumentations: [],
  views: []
};

const tracingConfiguration = async (
  sdk: TelemetrySdk,
  { tracing }: TelemetryOptions,
  signals: ExportedSignals
): Promise<TracingConfiguration> =>
  tracing && signals.traces
    ? buildTracing(await sdk.loadTracing(), tracing)
    : NO_TRACING;

const buildNodeSdk = async (
  sdk: TelemetrySdk,
  options: TelemetryOptions,
  signals: ExportedSignals
): Promise<StartableTelemetry> =>
  sdk.createNodeSdk({
    resource: sdk.resourceFromAttributes({
      [SERVICE_NAME_ATTRIBUTE]: options.serviceName
    }),
    resourceDetectors: sdk.resourceDetectors,
    logRecordProcessors: buildLogProcessors(sdk, signals),
    metricReaders: buildMetricReaders(sdk, signals),
    // No global propagator: the API ignores the trace context a client sends.
    textMapPropagator: null,
    ...(await tracingConfiguration(sdk, options, signals))
  });

const exportedSignals = (options: TelemetryOptions): ExportedSignals => ({
  logs: isLogExportEnabled(process.env),
  metrics: options.metrics && isMetricExportEnabled(process.env),
  traces: options.tracing !== false && isTraceExportEnabled(process.env)
});

const launch = async (
  options: TelemetryOptions,
  loadSdk: TelemetrySdkLoader
): Promise<void> => {
  loadEnvFile();
  const signals = exportedSignals(options);
  if (!Object.values(signals).some(Boolean)) return;

  try {
    const nodeSdk = await buildNodeSdk(await loadSdk(), options, signals);
    nodeSdk.start();
    started = nodeSdk;
  } catch (error) {
    console.warn(
      '[telemetry] Export could not start; the process keeps running without it.',
      ...maskArguments([error])
    );
  }
};

export const startTelemetry = (
  options: TelemetryOptions,
  loadSdk: TelemetrySdkLoader = defaultSdkLoader
): Promise<void> => {
  startup ??= launch(options, loadSdk);
  return startup;
};

export const startedTelemetry = (): StartedTelemetry | undefined => started;

export const forgetStartedTelemetry = (): void => {
  started = undefined;
};
