import type { resourceFromAttributes } from '@opentelemetry/resources';
import type {
  PushMetricExporter,
  ResourceMetrics
} from '@opentelemetry/sdk-metrics';

type ExportResultCallback = Parameters<PushMetricExporter['export']>[1];

const SERVICE_INSTANCE_ID = 'service.instance.id';

// Metrics only: Loki would index `service.instance.id` as a label, so the
// shared resource of logs and traces never carries it.
export class ReplicaIdentifyingMetricExporter implements PushMetricExporter {
  readonly selectAggregationTemporality?: NonNullable<
    PushMetricExporter['selectAggregationTemporality']
  >;
  readonly selectAggregation?: NonNullable<
    PushMetricExporter['selectAggregation']
  >;

  constructor(
    private readonly inner: PushMetricExporter,
    private readonly replicaId: string | undefined,
    private readonly fromAttributes: typeof resourceFromAttributes
  ) {
    if (inner.selectAggregationTemporality) {
      this.selectAggregationTemporality =
        inner.selectAggregationTemporality.bind(inner);
    }
    if (inner.selectAggregation) {
      this.selectAggregation = inner.selectAggregation.bind(inner);
    }
  }

  export(metrics: ResourceMetrics, resultCallback: ExportResultCallback): void {
    this.inner.export(this.identified(metrics), resultCallback);
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush();
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown();
  }

  private identified(metrics: ResourceMetrics): ResourceMetrics {
    if (this.replicaId === undefined) return metrics;
    return {
      ...metrics,
      resource: metrics.resource.merge(
        this.fromAttributes({ [SERVICE_INSTANCE_ID]: this.replicaId })
      )
    };
  }
}
