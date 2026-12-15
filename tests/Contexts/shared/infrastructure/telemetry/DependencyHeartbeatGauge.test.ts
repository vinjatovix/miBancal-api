import { EventEmitter } from 'node:events';

import {
  DependencyHeartbeatGauge,
  type HeartbeatDependency,
  trackMongoHeartbeats
} from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildInMemoryMeter,
  type CollectedValuePoint,
  type InMemoryMeter,
  isHistogramPoint
} from './__fixtures__/inMemoryMetrics.js';

const HEARTBEAT_METRIC = 'agro.dependency.heartbeat.age';
const STARTED_AT = new Date('2026-12-15T10:00:00.000Z').getTime();

describe('DependencyHeartbeatGauge', () => {
  let metrics: InMemoryMeter;
  let now: number;
  let gauge: DependencyHeartbeatGauge;

  const buildGauge = (
    dependencies: ReadonlyArray<HeartbeatDependency>
  ): DependencyHeartbeatGauge =>
    new DependencyHeartbeatGauge({
      meter: metrics.meter,
      now: () => now,
      dependencies
    });

  beforeEach(() => {
    metrics = buildInMemoryMeter();
    now = STARTED_AT;
    gauge = buildGauge(['mongodb', 'kafka']);
  });

  afterEach(() => {
    gauge.stop();
  });

  const collectPoints = async (): Promise<CollectedValuePoint[]> => {
    const metric = await metrics.collectMetric(HEARTBEAT_METRIC);
    return (metric?.points ?? []).filter(
      (point): point is CollectedValuePoint => !isHistogramPoint(point)
    );
  };

  const ageOf = async (
    dependency: HeartbeatDependency
  ): Promise<number | undefined> =>
    (await collectPoints()).find(
      (point) => point.attributes['agro.dependency'] === dependency
    )?.value;

  const secondsLater = (seconds: number): void => {
    now += seconds * 1000;
  };

  it('should measure nothing before it starts', async () => {
    expect(await collectPoints()).toEqual([]);
  });

  it('should describe the age in seconds, one series per tracked dependency', async () => {
    gauge.start();

    const metric = await metrics.collectMetric(HEARTBEAT_METRIC);

    expect(metric?.descriptor).toMatchObject({
      name: HEARTBEAT_METRIC,
      unit: 's'
    });
    expect((await collectPoints()).map((point) => point.attributes)).toEqual([
      { 'agro.dependency': 'mongodb' },
      { 'agro.dependency': 'kafka' }
    ]);
  });

  it('should count the age from the start before the first heartbeat', async () => {
    gauge.start();
    secondsLater(45);

    expect(await ageOf('mongodb')).toBe(45);
  });

  it('should reset the age of a dependency on its heartbeat', async () => {
    gauge.start();
    secondsLater(30);

    gauge.heartbeat('kafka');
    secondsLater(2.5);

    expect(await ageOf('kafka')).toBe(2.5);
    expect(await ageOf('mongodb')).toBe(32.5);
  });

  it('should never observe a dependency it does not track', async () => {
    gauge = buildGauge(['mongodb']);
    gauge.start();

    gauge.heartbeat('kafka');

    expect(await ageOf('kafka')).toBeUndefined();
    expect((await collectPoints()).map((point) => point.attributes)).toEqual([
      { 'agro.dependency': 'mongodb' }
    ]);
  });

  it('should measure nothing once stopped', async () => {
    gauge.start();

    gauge.stop();

    expect(await collectPoints()).toEqual([]);
  });

  it('should record a MongoDB heartbeat for each successful server heartbeat', async () => {
    const client = new EventEmitter();
    gauge.start();
    trackMongoHeartbeats(client, gauge);
    secondsLater(20);

    client.emit('serverHeartbeatSucceeded');
    secondsLater(1);

    expect(await ageOf('mongodb')).toBe(1);
    expect(await ageOf('kafka')).toBe(21);
  });
});
