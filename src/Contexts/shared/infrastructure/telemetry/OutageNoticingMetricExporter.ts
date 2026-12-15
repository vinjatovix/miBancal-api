import type {
  PushMetricExporter,
  ResourceMetrics
} from '@opentelemetry/sdk-metrics';

import { ExportOutageNotice } from './ExportOutageNotice.js';

type ExportResultCallback = Parameters<PushMetricExporter['export']>[1];

export class OutageNoticingMetricExporter implements PushMetricExporter {
  private readonly notice = new ExportOutageNotice('Metric');

  // Exposed only when the wrapped exporter defines them, so that the reader
  // keeps its own defaults otherwise.
  readonly selectAggregationTemporality?: NonNullable<
    PushMetricExporter['selectAggregationTemporality']
  >;
  readonly selectAggregation?: NonNullable<
    PushMetricExporter['selectAggregation']
  >;

  constructor(private readonly inner: PushMetricExporter) {
    if (inner.selectAggregationTemporality) {
      this.selectAggregationTemporality =
        inner.selectAggregationTemporality.bind(inner);
    }
    if (inner.selectAggregation) {
      this.selectAggregation = inner.selectAggregation.bind(inner);
    }
  }

  export(metrics: ResourceMetrics, resultCallback: ExportResultCallback): void {
    this.inner.export(metrics, (result) => {
      this.notice.record(result);
      resultCallback(result);
    });
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush();
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }
}
