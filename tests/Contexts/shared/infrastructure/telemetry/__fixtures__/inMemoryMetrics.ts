import type { Attributes, Meter } from '@opentelemetry/api';
import {
  DataPointType,
  type MetricData,
  MeterProvider,
  MetricReader
} from '@opentelemetry/sdk-metrics';

import { metricTemporality } from '../../../../../../src/Contexts/shared/infrastructure/telemetry/otlpMetricExporter.js';

export type CollectedValuePoint = {
  attributes: Attributes;
  value: number;
};

export type CollectedHistogramPoint = {
  attributes: Attributes;
  count: number;
  sum: number | undefined;
  boundaries: number[];
  bucketCounts: number[];
};

export type CollectedMetric = {
  descriptor: { name: string; unit: string; type: DataPointType };
  points: Array<CollectedValuePoint | CollectedHistogramPoint>;
};

export type InMemoryMeter = {
  provider: MeterProvider;
  meter: Meter;
  collectMetric(name: string): Promise<CollectedMetric | undefined>;
  collectErrors(): Promise<unknown[]>;
};

class TestMetricReader extends MetricReader {
  protected onForceFlush(): Promise<void> {
    return Promise.resolve();
  }

  protected onShutdown(): Promise<void> {
    return Promise.resolve();
  }
}

const flattenPoints = (metric: MetricData): CollectedMetric['points'] => {
  if (metric.dataPointType === DataPointType.HISTOGRAM) {
    return metric.dataPoints.map((point) => ({
      attributes: point.attributes,
      count: point.value.count,
      sum: point.value.sum,
      boundaries: point.value.buckets.boundaries,
      bucketCounts: point.value.buckets.counts
    }));
  }
  if (metric.dataPointType === DataPointType.EXPONENTIAL_HISTOGRAM) return [];
  return metric.dataPoints.map((point) => ({
    attributes: point.attributes,
    value: point.value
  }));
};

const toCollectedMetric = (metric: MetricData): CollectedMetric => ({
  descriptor: {
    name: metric.descriptor.name,
    unit: metric.descriptor.unit,
    type: metric.dataPointType
  },
  points: flattenPoints(metric)
});

export const isHistogramPoint = (
  point: CollectedValuePoint | CollectedHistogramPoint
): point is CollectedHistogramPoint => 'bucketCounts' in point;

export const buildInMemoryMeter = (): InMemoryMeter => {
  const reader = new TestMetricReader({
    aggregationTemporalitySelector: metricTemporality
  });
  const provider = new MeterProvider({ readers: [reader] });

  return {
    provider,
    meter: provider.getMeter('agro-back-test'),
    collectMetric: async (name) => {
      const { resourceMetrics } = await reader.collect();
      const found = resourceMetrics.scopeMetrics
        .flatMap((scope) => scope.metrics)
        .find((metric) => metric.descriptor.name === name);
      return found === undefined ? undefined : toCollectedMetric(found);
    },
    collectErrors: async () => (await reader.collect()).errors
  };
};
