import {
  AggregationTemporality,
  InstrumentType
} from '@opentelemetry/sdk-metrics';

import {
  createOtlpMetricExporter,
  metricTemporality
} from '../../../../../src/Contexts/shared/infrastructure/telemetry/otlpMetricExporter.js';

describe('metricTemporality', () => {
  it.each([InstrumentType.GAUGE, InstrumentType.OBSERVABLE_GAUGE])(
    'should report only the latest observation of a %s',
    (instrumentType) => {
      expect(metricTemporality(instrumentType)).toBe(
        AggregationTemporality.DELTA
      );
    }
  );

  it.each([
    InstrumentType.COUNTER,
    InstrumentType.HISTOGRAM,
    InstrumentType.UP_DOWN_COUNTER,
    InstrumentType.OBSERVABLE_COUNTER,
    InstrumentType.OBSERVABLE_UP_DOWN_COUNTER
  ])('should keep a %s cumulative', (instrumentType) => {
    expect(metricTemporality(instrumentType)).toBe(
      AggregationTemporality.CUMULATIVE
    );
  });
});

describe('createOtlpMetricExporter', () => {
  it('should export gauges with their latest observation and the rest cumulatively', async () => {
    const exporter = createOtlpMetricExporter();

    expect(
      exporter.selectAggregationTemporality?.(InstrumentType.OBSERVABLE_GAUGE)
    ).toBe(AggregationTemporality.DELTA);
    expect(
      exporter.selectAggregationTemporality?.(InstrumentType.HISTOGRAM)
    ).toBe(AggregationTemporality.CUMULATIVE);

    await exporter.shutdown();
  });
});
