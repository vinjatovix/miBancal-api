import { OutboxLagGauge } from '../../../../../src/Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildRecordingLogger,
  type RecordingLogger
} from '../../../../apps/agroApi/middlewares/fixtures/requestLoggerFakes.js';
import {
  buildFakeOutboxBacklog,
  type FakeOutboxBacklog
} from './__fixtures__/fakeOutboxBacklog.js';
import {
  buildInMemoryMeter,
  type CollectedValuePoint,
  type InMemoryMeter,
  isHistogramPoint
} from './__fixtures__/inMemoryMetrics.js';

const LAG_METRIC = 'agro.outbox.lag';
const NOW = new Date('2026-12-11T10:00:00.000Z');
const BACKLOG_DOWN = new TypeError('Server selection timed out after 2000 ms');

const secondsBeforeNow = (seconds: number): Date =>
  new Date(NOW.getTime() - seconds * 1000);

describe('OutboxLagGauge', () => {
  let metrics: InMemoryMeter;
  let backlog: FakeOutboxBacklog;
  let logger: RecordingLogger;
  let gauge: OutboxLagGauge;

  beforeEach(() => {
    metrics = buildInMemoryMeter();
    backlog = buildFakeOutboxBacklog();
    logger = buildRecordingLogger();
    gauge = new OutboxLagGauge({
      outboxBacklog: backlog,
      logger,
      meter: metrics.meter,
      now: () => NOW.getTime()
    });
  });

  afterEach(() => {
    gauge.stop();
  });

  const collectPoints = async (): Promise<CollectedValuePoint[]> => {
    const metric = await metrics.collectMetric(LAG_METRIC);
    return (metric?.points ?? []).filter(
      (point): point is CollectedValuePoint => !isHistogramPoint(point)
    );
  };

  const collectedLag = async (): Promise<number | undefined> => {
    const points = await collectPoints();
    expect(points.length).toBeLessThanOrEqual(1);
    return points[0]?.value;
  };

  it('should measure nothing and never query the outbox before it starts', async () => {
    expect(await collectPoints()).toHaveLength(0);
    expect(backlog.oldestPendingCreatedAt).not.toHaveBeenCalled();
  });

  it('should describe the lag in seconds without attributes', async () => {
    gauge.start();

    const metric = await metrics.collectMetric(LAG_METRIC);

    expect(metric?.descriptor).toMatchObject({ name: LAG_METRIC, unit: 's' });
    expect((await collectPoints())[0]?.attributes).toEqual({});
  });

  it('should report zero when nothing is pending', async () => {
    backlog.answerWith(undefined);
    gauge.start();

    expect(await collectedLag()).toBe(0);
  });

  it('should report how long the oldest pending event has waited, in seconds', async () => {
    backlog.answerWith(secondsBeforeNow(90.5));
    gauge.start();

    expect(await collectedLag()).toBe(90.5);
  });

  it('should report zero for a pending event written in the future', async () => {
    backlog.answerWith(new Date(NOW.getTime() + 5000));
    gauge.start();

    expect(await collectedLag()).toBe(0);
  });

  it('should report no value and warn once while the outbox cannot be measured', async () => {
    backlog.failWith(BACKLOG_DOWN);
    gauge.start();

    expect(await collectedLag()).toBeUndefined();
    expect(await collectedLag()).toBeUndefined();

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'Outbox lag measurement failed',
      BACKLOG_DOWN
    );
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('should report no value, rather than the last one, once the outbox stops answering', async () => {
    backlog.answerWith(secondsBeforeNow(40));
    gauge.start();
    expect(await collectedLag()).toBe(40);
    backlog.failWith(BACKLOG_DOWN);

    expect(await collectedLag()).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it('should say once that the measurement recovered', async () => {
    backlog.failWith(BACKLOG_DOWN);
    gauge.start();
    await collectedLag();
    backlog.answerWith(secondsBeforeNow(12));

    expect(await collectedLag()).toBe(12);
    expect(await collectedLag()).toBe(12);

    expect(logger.info).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      'Outbox lag measurement recovered'
    );
  });

  it('should stay silent while every measurement works', async () => {
    backlog.answerWith(secondsBeforeNow(3));
    gauge.start();

    await collectedLag();
    await collectedLag();

    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('should neither measure nor query the outbox once stopped', async () => {
    backlog.answerWith(secondsBeforeNow(3));
    gauge.start();
    await collectedLag();
    backlog.oldestPendingCreatedAt.mockClear();

    gauge.stop();

    expect(await collectPoints()).toHaveLength(0);
    expect(backlog.oldestPendingCreatedAt).not.toHaveBeenCalled();
  });
});
