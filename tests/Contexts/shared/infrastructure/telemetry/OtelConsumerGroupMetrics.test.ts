import { OtelConsumerGroupMetrics } from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildInMemoryMeter,
  type CollectedValuePoint,
  type InMemoryMeter,
  isHistogramPoint
} from './__fixtures__/inMemoryMetrics.js';

const JOINS_METRIC = 'agro.consumer.group.joins';

describe('OtelConsumerGroupMetrics', () => {
  let metrics: InMemoryMeter;
  let groupMetrics: OtelConsumerGroupMetrics;

  beforeEach(() => {
    metrics = buildInMemoryMeter();
    groupMetrics = new OtelConsumerGroupMetrics({ meter: metrics.meter });
  });

  const collectPoints = async (): Promise<CollectedValuePoint[]> => {
    const metric = await metrics.collectMetric(JOINS_METRIC);
    return (metric?.points ?? []).filter(
      (point): point is CollectedValuePoint => !isHistogramPoint(point)
    );
  };

  it('should start the join count at zero', async () => {
    const points = await collectPoints();

    expect(points).toHaveLength(1);
    expect(points[0]?.value).toBe(0);
  });

  it('should declare joins as the unit of the metric', async () => {
    expect((await metrics.collectMetric(JOINS_METRIC))?.descriptor.unit).toBe(
      '{join}'
    );
  });

  it('should add exactly one for each group join', async () => {
    groupMetrics.groupJoined();
    groupMetrics.groupJoined();
    groupMetrics.groupJoined();

    expect((await collectPoints())[0]?.value).toBe(3);
  });

  it('should carry no attributes so each replica reports a single series', async () => {
    groupMetrics.groupJoined();

    const points = await collectPoints();

    expect(points).toHaveLength(1);
    expect(points[0]?.attributes).toEqual({});
  });
});
