import {
  type AggregationOption,
  AggregationTemporality,
  AggregationType,
  type InstrumentType,
  type PushMetricExporter,
  type ResourceMetrics
} from '@opentelemetry/sdk-metrics';
import type { Mock } from 'vitest';

type ExportArguments = Parameters<PushMetricExporter['export']>;
type ExportResult = Parameters<ExportArguments[1]>[0];

export const METRIC_EXPORT_FAILURE = new TypeError(
  'connect ECONNREFUSED 127.0.0.1:4318'
);

export const METRIC_EXPORT_SUCCEEDED: ExportResult = { code: 0 };
export const METRIC_EXPORT_FAILED: ExportResult = {
  code: 1,
  error: METRIC_EXPORT_FAILURE
};

export type FakeMetricExporter = {
  export: Mock<(...args: ExportArguments) => void>;
  forceFlush: Mock<() => Promise<void>>;
  shutdown: Mock<() => Promise<void>>;
  selectAggregationTemporality: Mock<
    (...args: [InstrumentType]) => AggregationTemporality
  >;
  selectAggregation: Mock<(...args: [InstrumentType]) => AggregationOption>;
  answerWith: (result: ExportResult) => void;
};

export const buildFakeMetricExporter = (): FakeMetricExporter => {
  let nextResult = METRIC_EXPORT_SUCCEEDED;

  return {
    export: vi.fn<(...args: ExportArguments) => void>(
      (_metrics, resultCallback) => {
        resultCallback(nextResult);
      }
    ),
    forceFlush: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    shutdown: vi.fn<() => Promise<void>>(() => Promise.resolve()),
    selectAggregationTemporality: vi.fn<
      (...args: [InstrumentType]) => AggregationTemporality
    >(() => AggregationTemporality.CUMULATIVE),
    selectAggregation: vi.fn<(...args: [InstrumentType]) => AggregationOption>(
      () => ({
        type: AggregationType.DEFAULT
      })
    ),
    answerWith: (result) => {
      nextResult = result;
    }
  };
};

export const buildEmptyResourceMetrics = (
  resource: ResourceMetrics['resource']
): ResourceMetrics => ({ resource, scopeMetrics: [] });
