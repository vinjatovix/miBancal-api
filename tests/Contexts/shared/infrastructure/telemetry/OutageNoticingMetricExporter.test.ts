import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  AggregationTemporality,
  AggregationType,
  InstrumentType,
  type ResourceMetrics
} from '@opentelemetry/sdk-metrics';

import { createOtlpMetricExporter } from '../../../../../src/Contexts/shared/infrastructure/telemetry/otlpMetricExporter.js';
import { OutageNoticingMetricExporter } from '../../../../../src/Contexts/shared/infrastructure/telemetry/OutageNoticingMetricExporter.js';
import {
  buildEmptyResourceMetrics,
  buildFakeMetricExporter,
  type FakeMetricExporter,
  METRIC_EXPORT_FAILED,
  METRIC_EXPORT_FAILURE,
  METRIC_EXPORT_SUCCEEDED
} from './__fixtures__/fakeMetricExporter.js';

const METRIC_OUTAGE_NOTICE =
  '[telemetry] Metric export to the OTLP endpoint is failing; the process keeps running and retries on the next export.';

describe('OutageNoticingMetricExporter', () => {
  let inner: FakeMetricExporter;
  let exporter: OutageNoticingMetricExporter;
  let metrics: ResourceMetrics;
  let warn: jest.SpyInstance;
  let info: jest.SpyInstance;

  beforeEach(() => {
    inner = buildFakeMetricExporter();
    exporter = new OutageNoticingMetricExporter(inner);
    metrics = buildEmptyResourceMetrics(
      resourceFromAttributes({ 'service.name': 'agro-api' })
    );
    warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const exportOnce = (): jest.Mock => {
    const resultCallback = jest.fn();
    exporter.export(metrics, resultCallback);
    return resultCallback;
  };

  it('should pass the metrics to the wrapped exporter', () => {
    exportOnce();

    expect(inner.export).toHaveBeenCalledWith(metrics, expect.any(Function));
  });

  it.each([
    ['a success', METRIC_EXPORT_SUCCEEDED],
    ['a failure', METRIC_EXPORT_FAILED]
  ])('should hand %s back to the reader unchanged', (_case, result) => {
    inner.answerWith(result);

    const resultCallback = exportOnce();

    expect(resultCallback).toHaveBeenCalledWith(result);
  });

  it('should warn once about a metrics outage, naming its cause', () => {
    inner.answerWith(METRIC_EXPORT_FAILED);

    exportOnce();
    exportOnce();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      `${METRIC_OUTAGE_NOTICE} Cause: ${METRIC_EXPORT_FAILURE.message}`
    );
  });

  it('should say once that the metrics export recovered', () => {
    inner.answerWith(METRIC_EXPORT_FAILED);
    exportOnce();
    inner.answerWith(METRIC_EXPORT_SUCCEEDED);

    exportOnce();
    exportOnce();

    expect(info).toHaveBeenCalledTimes(1);
  });

  it('should delegate flush and shutdown to the wrapped exporter', async () => {
    await exporter.forceFlush();
    await exporter.shutdown();

    expect(inner.forceFlush).toHaveBeenCalledTimes(1);
    expect(inner.shutdown).toHaveBeenCalledTimes(1);
  });

  it('should ask the wrapped exporter for the temporality and aggregation', () => {
    expect(
      exporter.selectAggregationTemporality?.(InstrumentType.HISTOGRAM)
    ).toBe(AggregationTemporality.CUMULATIVE);
    expect(exporter.selectAggregation?.(InstrumentType.COUNTER)).toEqual({
      type: AggregationType.DEFAULT
    });
    expect(inner.selectAggregationTemporality).toHaveBeenCalledWith(
      InstrumentType.HISTOGRAM
    );
    expect(inner.selectAggregation).toHaveBeenCalledWith(
      InstrumentType.COUNTER
    );
  });

  it('should answer the reader with the real OTLP exporter preferences when asked through the wrapper', async () => {
    const wrapping = new OutageNoticingMetricExporter(
      createOtlpMetricExporter()
    );

    expect(wrapping.selectAggregation?.(InstrumentType.COUNTER)).toEqual({
      type: AggregationType.DEFAULT
    });
    expect(
      wrapping.selectAggregationTemporality?.(InstrumentType.OBSERVABLE_GAUGE)
    ).toBe(AggregationTemporality.DELTA);

    await wrapping.shutdown();
  });

  it('should leave temporality and aggregation to the reader when the wrapped exporter has no preference', () => {
    const {
      selectAggregationTemporality: _temporality,
      selectAggregation: _aggregation,
      ...bare
    } = inner;
    const wrapping = new OutageNoticingMetricExporter(bare);

    expect(wrapping.selectAggregationTemporality).toBeUndefined();
    expect(wrapping.selectAggregation).toBeUndefined();
  });
});
