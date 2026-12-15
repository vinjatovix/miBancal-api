import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  AggregationTemporality,
  AggregationType,
  InstrumentType,
  type ResourceMetrics
} from '@opentelemetry/sdk-metrics';

import { ReplicaIdentifyingMetricExporter } from '../../../../../src/Contexts/shared/infrastructure/telemetry/ReplicaIdentifyingMetricExporter.js';
import {
  buildEmptyResourceMetrics,
  buildFakeMetricExporter,
  type FakeMetricExporter
} from './__fixtures__/fakeMetricExporter.js';

const REPLICA_ID = 'replica-7f3c';
const RESOURCE_ATTRIBUTES = {
  'service.name': 'agro-api',
  'deployment.environment.name': 'prod'
};

describe('ReplicaIdentifyingMetricExporter', () => {
  let inner: FakeMetricExporter;
  let metrics: ResourceMetrics;

  beforeEach(() => {
    inner = buildFakeMetricExporter();
    metrics = buildEmptyResourceMetrics(
      resourceFromAttributes(RESOURCE_ATTRIBUTES)
    );
  });

  const exportedBatch = (replicaId: string | undefined): ResourceMetrics => {
    new ReplicaIdentifyingMetricExporter(
      inner,
      replicaId,
      resourceFromAttributes
    ).export(metrics, jest.fn());
    const [batch] = inner.export.mock.calls[0] ?? [];
    if (batch === undefined) throw new TypeError('Nothing was exported');
    return batch;
  };

  it('should add the replica id to the resource and keep the rest', () => {
    const batch = exportedBatch(REPLICA_ID);

    expect(batch.resource.attributes).toEqual({
      ...RESOURCE_ATTRIBUTES,
      'service.instance.id': REPLICA_ID
    });
    expect(batch.scopeMetrics).toBe(metrics.scopeMetrics);
  });

  it('should leave the original batch untouched', () => {
    exportedBatch(REPLICA_ID);

    expect(metrics.resource.attributes).toEqual(RESOURCE_ATTRIBUTES);
  });

  it('should pass the batch through unchanged without a replica id', () => {
    expect(exportedBatch(undefined)).toBe(metrics);
  });

  it('should hand the result back to the reader', () => {
    const resultCallback = jest.fn();

    new ReplicaIdentifyingMetricExporter(
      inner,
      REPLICA_ID,
      resourceFromAttributes
    ).export(metrics, resultCallback);

    expect(resultCallback).toHaveBeenCalledWith({ code: 0 });
  });

  it('should delegate flush, shutdown and the aggregation choices to the wrapped exporter', async () => {
    inner.selectAggregationTemporality.mockReturnValue(
      AggregationTemporality.DELTA
    );
    const exporter = new ReplicaIdentifyingMetricExporter(
      inner,
      REPLICA_ID,
      resourceFromAttributes
    );

    await exporter.forceFlush();
    await exporter.shutdown();

    expect(inner.forceFlush).toHaveBeenCalledTimes(1);
    expect(inner.shutdown).toHaveBeenCalledTimes(1);
    expect(
      exporter.selectAggregationTemporality?.(InstrumentType.OBSERVABLE_GAUGE)
    ).toBe(AggregationTemporality.DELTA);
    expect(exporter.selectAggregation?.(InstrumentType.COUNTER)).toEqual({
      type: AggregationType.DEFAULT
    });
  });
});
