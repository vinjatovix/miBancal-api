import {
  type AggregationOption,
  AggregationTemporality,
  AggregationType,
  type InstrumentType,
  type PushMetricExporter,
  type ResourceMetrics
} from '@opentelemetry/sdk-metrics';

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
  export: jest.Mock<void, ExportArguments>;
  forceFlush: jest.Mock<Promise<void>, []>;
  shutdown: jest.Mock<Promise<void>, []>;
  selectAggregationTemporality: jest.Mock<
    AggregationTemporality,
    [InstrumentType]
  >;
  selectAggregation: jest.Mock<AggregationOption, [InstrumentType]>;
  answerWith: (result: ExportResult) => void;
};

export const buildFakeMetricExporter = (): FakeMetricExporter => {
  let nextResult = METRIC_EXPORT_SUCCEEDED;

  return {
    export: jest.fn<void, ExportArguments>((_metrics, resultCallback) => {
      resultCallback(nextResult);
    }),
    forceFlush: jest.fn<Promise<void>, []>(() => Promise.resolve()),
    shutdown: jest.fn<Promise<void>, []>(() => Promise.resolve()),
    selectAggregationTemporality: jest.fn<
      AggregationTemporality,
      [InstrumentType]
    >(() => AggregationTemporality.CUMULATIVE),
    selectAggregation: jest.fn<AggregationOption, [InstrumentType]>(() => ({
      type: AggregationType.DEFAULT
    })),
    answerWith: (result) => {
      nextResult = result;
    }
  };
};

export const buildEmptyResourceMetrics = (
  resource: ResourceMetrics['resource']
): ResourceMetrics => ({ resource, scopeMetrics: [] });
