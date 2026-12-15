import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto';
import {
  AggregationTemporality,
  type AggregationTemporalitySelector,
  InstrumentType,
  type PushMetricExporter
} from '@opentelemetry/sdk-metrics';

const GAUGE_INSTRUMENTS: ReadonlySet<InstrumentType> = new Set([
  InstrumentType.GAUGE,
  InstrumentType.OBSERVABLE_GAUGE
]);

// A cumulative gauge repeats its last value when a collection observes
// nothing, so an outbox lag that cannot be measured would show a stale number
// instead of no data. OTLP gauges carry no temporality, so Prometheus reads
// them the same either way; sums and histograms stay cumulative for it.
export const metricTemporality: AggregationTemporalitySelector = (
  instrumentType
) =>
  GAUGE_INSTRUMENTS.has(instrumentType)
    ? AggregationTemporality.DELTA
    : AggregationTemporality.CUMULATIVE;

class GaugeAwareOtlpMetricExporter extends OTLPMetricExporter {
  override selectAggregationTemporality(
    instrumentType: InstrumentType
  ): AggregationTemporality {
    return metricTemporality(instrumentType);
  }
}

export const createOtlpMetricExporter = (): PushMetricExporter =>
  new GaugeAwareOtlpMetricExporter();
