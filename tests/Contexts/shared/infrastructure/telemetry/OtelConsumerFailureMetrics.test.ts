import { OtelConsumerFailureMetrics } from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildInMemoryMeter,
  type CollectedValuePoint,
  type InMemoryMeter,
  isHistogramPoint
} from './__fixtures__/inMemoryMetrics.js';

const RETRY_METRIC = 'agro.consumer.retry.messages';
const DLQ_METRIC = 'agro.consumer.dlq.messages';
const EVENT_NAMES = new Set(['plant.liked', 'bed.deleted']);
const RETRY_LEVELS = ['5s', '30s'];
const DLQ_REASONS = ['exhausted', 'non-retryable', 'corrupt'];

describe('OtelConsumerFailureMetrics', () => {
  let metrics: InMemoryMeter;
  let failureMetrics: OtelConsumerFailureMetrics;

  beforeEach(() => {
    metrics = buildInMemoryMeter();
    failureMetrics = new OtelConsumerFailureMetrics({
      meter: metrics.meter,
      eventNames: EVENT_NAMES,
      retryLevels: RETRY_LEVELS
    });
  });

  const collectPoints = async (
    name: string
  ): Promise<CollectedValuePoint[]> => {
    const metric = await metrics.collectMetric(name);
    return (metric?.points ?? []).filter(
      (point): point is CollectedValuePoint => !isHistogramPoint(point)
    );
  };

  const countOf = async (
    name: string,
    attributes: Record<string, string>
  ): Promise<number | undefined> => {
    const points = await collectPoints(name);
    return points.find(
      (point) => JSON.stringify(point.attributes) === JSON.stringify(attributes)
    )?.value;
  };

  it('should start every event name and level of the retry count at zero', async () => {
    const points = await collectPoints(RETRY_METRIC);

    expect(points).toHaveLength(EVENT_NAMES.size * RETRY_LEVELS.length);
    for (const eventName of EVENT_NAMES) {
      for (const level of RETRY_LEVELS) {
        expect(
          await countOf(RETRY_METRIC, {
            'agro.event.name': eventName,
            'agro.retry.level': level
          })
        ).toBe(0);
      }
    }
  });

  it('should start every event name and reason of the dead letter count at zero', async () => {
    const points = await collectPoints(DLQ_METRIC);

    expect(points).toHaveLength(EVENT_NAMES.size * DLQ_REASONS.length);
    expect(points.every((point) => point.value === 0)).toBe(true);
  });

  it('should count messages in messages', async () => {
    expect((await metrics.collectMetric(RETRY_METRIC))?.descriptor.unit).toBe(
      '{message}'
    );
    expect((await metrics.collectMetric(DLQ_METRIC))?.descriptor.unit).toBe(
      '{message}'
    );
  });

  it('should add one retry to its event name and level', async () => {
    failureMetrics.messageRetried({ eventName: 'plant.liked', level: '30s' });

    expect(
      await countOf(RETRY_METRIC, {
        'agro.event.name': 'plant.liked',
        'agro.retry.level': '30s'
      })
    ).toBe(1);
    expect(
      await countOf(RETRY_METRIC, {
        'agro.event.name': 'plant.liked',
        'agro.retry.level': '5s'
      })
    ).toBe(0);
  });

  it('should add one dead letter to its event name and reason', async () => {
    failureMetrics.messageDeadLettered({
      eventName: 'bed.deleted',
      reason: 'corrupt'
    });

    expect(
      await countOf(DLQ_METRIC, {
        'agro.event.name': 'bed.deleted',
        'agro.dlq.reason': 'corrupt'
      })
    ).toBe(1);
  });

  it('should group an event name the worker does not consume as other', async () => {
    failureMetrics.messageRetried({ eventName: 'made.up', level: '5s' });
    failureMetrics.messageDeadLettered({
      eventName: 'made.up',
      reason: 'exhausted'
    });

    expect(
      await countOf(RETRY_METRIC, {
        'agro.event.name': '_OTHER',
        'agro.retry.level': '5s'
      })
    ).toBe(1);
    expect(
      await countOf(DLQ_METRIC, {
        'agro.event.name': '_OTHER',
        'agro.dlq.reason': 'exhausted'
      })
    ).toBe(1);
    const labels = JSON.stringify([
      ...(await collectPoints(RETRY_METRIC)),
      ...(await collectPoints(DLQ_METRIC))
    ]);
    expect(labels).not.toContain('made.up');
  });

  it('should only carry bounded values as attributes', async () => {
    failureMetrics.messageRetried({
      eventName: 'seeded.grower@example.com',
      level: '5s'
    });

    const values = [
      ...(await collectPoints(RETRY_METRIC)),
      ...(await collectPoints(DLQ_METRIC))
    ].flatMap((point) => Object.values(point.attributes));
    const bounded = new Set([
      ...EVENT_NAMES,
      '_OTHER',
      ...RETRY_LEVELS,
      ...DLQ_REASONS
    ]);

    expect(values).toContain('_OTHER');
    expect(values.filter((value) => !bounded.has(String(value)))).toEqual([]);
  });

  it('should label the counts with the event name and the level or reason only', async () => {
    failureMetrics.messageRetried({ eventName: 'plant.liked', level: '5s' });

    const retryKeys = (await collectPoints(RETRY_METRIC)).map((point) =>
      Object.keys(point.attributes).sort((a, b) => a.localeCompare(b))
    );
    const dlqKeys = (await collectPoints(DLQ_METRIC)).map((point) =>
      Object.keys(point.attributes).sort((a, b) => a.localeCompare(b))
    );

    expect(new Set(retryKeys.map((keys) => keys.join()))).toEqual(
      new Set(['agro.event.name,agro.retry.level'])
    );
    expect(new Set(dlqKeys.map((keys) => keys.join()))).toEqual(
      new Set(['agro.dlq.reason,agro.event.name'])
    );
  });
});
