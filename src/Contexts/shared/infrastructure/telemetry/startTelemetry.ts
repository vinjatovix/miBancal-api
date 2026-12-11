import type {
  ResourceDetector,
  resourceFromAttributes
} from '@opentelemetry/resources';
import type {
  BatchLogRecordProcessorOptions,
  LogRecordExporter,
  LogRecordProcessor
} from '@opentelemetry/sdk-logs';
import type { NodeSDKConfiguration } from '@opentelemetry/sdk-node';

import { loadEnvFile } from '../../../../shared/infrastructure/config/loadEnvFile.js';
import { OutageNoticingLogExporter } from './OutageNoticingLogExporter.js';
import { batchLogProcessorLimits, isLogExportEnabled } from './telemetryEnv.js';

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
  resourceFromAttributes: typeof resourceFromAttributes;
  resourceDetectors: ResourceDetector[];
};

export type TelemetrySdkLoader = () => Promise<TelemetrySdk>;

export type TelemetryOptions = { serviceName: string };

const SERVICE_NAME_ATTRIBUTE = 'service.name';

let startup: Promise<void> | undefined;
let started: StartedTelemetry | undefined;

// Loaded only when the export is on, so a process without an endpoint starts
// exactly as it did before telemetry existed.
const defaultSdkLoader: TelemetrySdkLoader = async () => {
  const [sdkNode, sdkLogs, exporter, resources] = await Promise.all([
    import('@opentelemetry/sdk-node'),
    import('@opentelemetry/sdk-logs'),
    import('@opentelemetry/exporter-logs-otlp-proto'),
    import('@opentelemetry/resources')
  ]);

  return {
    createNodeSdk: (configuration) => new sdkNode.NodeSDK(configuration),
    createBatchLogProcessor: (options) =>
      new sdkLogs.BatchLogRecordProcessor(options),
    createLogExporter: () => new exporter.OTLPLogExporter(),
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

const buildNodeSdk = (
  sdk: TelemetrySdk,
  serviceName: string
): StartableTelemetry =>
  sdk.createNodeSdk({
    resource: sdk.resourceFromAttributes({
      [SERVICE_NAME_ATTRIBUTE]: serviceName
    }),
    resourceDetectors: sdk.resourceDetectors,
    logRecordProcessors: [
      sdk.createBatchLogProcessor({
        exporter: new OutageNoticingLogExporter(sdk.createLogExporter()),
        ...batchLogProcessorLimits(process.env)
      })
    ],
    spanProcessors: [],
    metricReaders: [],
    instrumentations: []
  });

const launch = async (
  serviceName: string,
  loadSdk: TelemetrySdkLoader
): Promise<void> => {
  loadEnvFile();
  if (!isLogExportEnabled(process.env)) return;

  try {
    const nodeSdk = buildNodeSdk(await loadSdk(), serviceName);
    nodeSdk.start();
    started = nodeSdk;
  } catch (error) {
    console.warn(
      '[telemetry] Log export could not start; the process keeps running without it.',
      error
    );
  }
};

export const startTelemetry = (
  options: TelemetryOptions,
  loadSdk: TelemetrySdkLoader = defaultSdkLoader
): Promise<void> => {
  startup ??= launch(options.serviceName, loadSdk);
  return startup;
};

export const startedTelemetry = (): StartedTelemetry | undefined => started;

export const forgetStartedTelemetry = (): void => {
  started = undefined;
};
