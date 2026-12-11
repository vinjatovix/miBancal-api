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
import type { NodeSDKConfiguration } from '@opentelemetry/sdk-node';

import type { TelemetrySdk } from '../../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildFakeLogExporter,
  type FakeLogExporter
} from './fakeLogExporter.js';

export type FakeTelemetrySdk = {
  loadSdk: jest.Mock<Promise<TelemetrySdk>, []>;
  nodeSdkConfigurations: Partial<NodeSDKConfiguration>[];
  batchProcessorOptions: BatchLogRecordProcessorOptions[];
  otlpExporter: FakeLogExporter;
  start: jest.Mock<void, []>;
  shutdown: jest.Mock<Promise<void>, []>;
};

const buildFakeProcessor = (): LogRecordProcessor => ({
  onEmit: () => undefined,
  forceFlush: () => Promise.resolve(),
  shutdown: () => Promise.resolve()
});

export const buildFakeTelemetrySdk = (): FakeTelemetrySdk => {
  const nodeSdkConfigurations: Partial<NodeSDKConfiguration>[] = [];
  const batchProcessorOptions: BatchLogRecordProcessorOptions[] = [];
  const otlpExporter = buildFakeLogExporter();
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
    start,
    shutdown
  };
};
