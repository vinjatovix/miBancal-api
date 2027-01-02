import { metrics } from '@opentelemetry/api';
import { asValue } from 'awilix';
import type { Kafka } from 'kafkajs';
import type { Db, MongoClient } from 'mongodb';

import type { WorkerConfig } from '../../../src/apps/outboxWorker/config/workerConfig.js';
import { createWorkerContainer } from '../../../src/apps/outboxWorker/container.js';
import {
  type OutboxTailer,
  OutboxWatchdog,
  type OverdueQuery,
  PendingEventSweeper,
  type PendingPageQuery
} from '../../../src/Contexts/shared/application/outbox/index.js';
import { ChangeStreamOutboxTailer } from '../../../src/Contexts/shared/infrastructure/outbox/index.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  ManualScheduler,
  settle
} from '../../Contexts/shared/application/outbox/__fixtures__/manualScheduler.js';
import { fakeLogger } from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import {
  buildInMemoryMeter,
  type InMemoryMeter
} from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/inMemoryMetrics.js';

const LAG_METRIC = 'agro.outbox.lag';
const NOW = new Date('2026-12-11T10:00:00.000Z');
const WAITED_SECONDS = 42;

const buildWorkerConfig = (): WorkerConfig => ({
  OUTBOX_WORKER_FALLBACK_BATCH_SIZE: 100,
  OUTBOX_WORKER_RECONNECT_INITIAL_MS: 500,
  OUTBOX_WORKER_RECONNECT_MAX_MS: 5000,
  OUTBOX_WORKER_SWEEP_INTERVAL_MS: 30000,
  OUTBOX_WORKER_SWEEP_MARGIN_MS: 10000,
  OUTBOX_WORKER_WATCHDOG_INTERVAL_MS: 5000,
  OUTBOX_WORKER_STALL_TIMEOUT_MS: 30000,
  watchdog: { intervalMs: 5000, stallTimeoutMs: 30000 },
  kafka: {
    brokers: ['localhost:9092'],
    topic: 'agro.domain.events',
    clientId: 'agro-outbox-worker-test',
    acks: 'all',
    topicPartitions: 6,
    replicationFactor: 1,
    producerRetries: 5,
    producerRetryBackoffMs: 300
  }
});

const buildLogger = (): AppLogger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

const buildDbWithPendingOutboxEvent = (createdAt: Date): Db => {
  const outbox = { findOne: vi.fn().mockResolvedValue({ createdAt }) };
  return {
    collection: vi.fn((name: string) => (name === 'outbox' ? outbox : {}))
  } as unknown as Db;
};

describe('createWorkerContainer', () => {
  it('routes what the Kafka client logs through the process logger', () => {
    const processLogger = fakeLogger();
    const container = createWorkerContainer({
      db: buildDbWithPendingOutboxEvent(new Date()),
      client: {} as MongoClient,
      logger: processLogger,
      workerConfig: buildWorkerConfig()
    });

    container.resolve<Kafka>('kafka').logger().error('Broker not reachable');

    expect(processLogger.error).toHaveBeenCalledWith(
      'Broker not reachable',
      undefined,
      expect.any(Object)
    );
  });

  it('gives the watchdog and the search a scheduler each, and one delivery to both readers', () => {
    const container = createWorkerContainer({
      db: buildDbWithPendingOutboxEvent(new Date()),
      client: {} as MongoClient,
      logger: buildLogger(),
      workerConfig: buildWorkerConfig()
    });

    expect(container.resolve('sweepScheduler')).not.toBe(
      container.resolve('scheduler')
    );
    expect(container.resolve('outboxEventDelivery')).toBe(
      container.resolve('outboxEventDelivery')
    );
    expect(container.resolve('pendingEventSweeper')).toBeInstanceOf(
      PendingEventSweeper
    );
    expect(container.resolve('outboxTailer')).toBeInstanceOf(
      ChangeStreamOutboxTailer
    );
    expect(container.resolve('watchdog')).toBeInstanceOf(OutboxWatchdog);
  });

  describe('limits of the recovery', () => {
    beforeEach(() => {
      vi.spyOn(Date, 'now').mockReturnValue(NOW.getTime());
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const buildContainer = (running: boolean) => {
      const nextPage = vi
        .fn<(...args: [PendingPageQuery]) => Promise<[]>>()
        .mockResolvedValue([]);
      const hasOverdue = vi
        .fn<(...args: [OverdueQuery]) => Promise<boolean>>()
        .mockResolvedValue(false);
      const schedulers = {
        search: new ManualScheduler(),
        watchdog: new ManualScheduler()
      };
      const outboxTailer: OutboxTailer = {
        start: () => Promise.resolve(),
        stop: () => Promise.resolve(),
        status: () => ({ running }),
        discardUnprovenPosition: () => Promise.resolve()
      };
      const container = createWorkerContainer({
        db: buildDbWithPendingOutboxEvent(NOW),
        client: {} as MongoClient,
        logger: buildLogger(),
        workerConfig: buildWorkerConfig()
      });
      container.register({
        pendingOutboxReader: asValue({ nextPage, hasOverdue }),
        outboxTailer: asValue(outboxTailer),
        sweepScheduler: asValue(schedulers.search),
        scheduler: asValue(schedulers.watchdog)
      });

      return { container, schedulers, nextPage, hasOverdue };
    };

    const secondsAgo = (seconds: number): Date =>
      new Date(NOW.getTime() - seconds * 1000);

    it('searches every 30 s for events stored 10 s ago', async () => {
      const { container, schedulers, nextPage } = buildContainer(true);

      container.resolve('pendingEventSweeper').start();
      await settle();

      expect(schedulers.search.intervalMs).toBe(30_000);
      expect(nextPage).toHaveBeenCalledWith({ storedBefore: secondsAgo(10) });
    });

    it('counts an event as overdue once the search has had its interval and its margin', async () => {
      const { container, schedulers, hasOverdue } = buildContainer(true);
      container.resolve('watchdog').start();

      schedulers.watchdog.tick();
      await settle();

      expect(schedulers.watchdog.intervalMs).toBe(5_000);
      expect(hasOverdue).toHaveBeenCalledWith({
        storedBefore: secondsAgo(40),
        exceptIds: []
      });
    });

    it.each([
      ['ignores', 9_999, false],
      ['counts', 10_000, true]
    ])(
      '%s an event missed when the stream had been open for %i ms',
      (_verb, openForMs, isSilent) => {
        const { container } = buildContainer(true);
        const health = container.resolve('liveReaderHealth');
        health.streamOpened();
        health.waitingForEvents();

        health.sentBySearch({
          storedAt: new Date(NOW.getTime() + openForMs),
          sendStartedAt: container.resolve('clock').now()
        });

        expect(health.silentForMs() !== undefined).toBe(isSilent);
      }
    );

    it('ends the process with code 1 when the live reader stopped', async () => {
      const exit = vi
        .spyOn(process, 'exit')
        .mockImplementation(() => undefined as never);
      const { container, schedulers } = buildContainer(false);
      container.resolve('watchdog').start();

      schedulers.watchdog.tick();
      await settle();

      expect(exit.mock.calls).toEqual([[1]]);
    });
  });

  describe('silent live reader', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toNotFake: ['setImmediate'] });
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it('waits at most 2 s for the discard of its position before the exit', async () => {
      const exit = vi.fn<(...args: [number]) => void>();
      const watchdogScheduler = new ManualScheduler();
      const discardUnprovenPosition = vi
        .fn<() => Promise<void>>()
        .mockReturnValue(new Promise(() => undefined));
      const container = createWorkerContainer({
        db: buildDbWithPendingOutboxEvent(NOW),
        client: {} as MongoClient,
        logger: buildLogger(),
        workerConfig: buildWorkerConfig()
      });
      container.register({
        outboxTailer: asValue<OutboxTailer>({
          start: () => Promise.resolve(),
          stop: () => Promise.resolve(),
          status: () => ({ running: true }),
          discardUnprovenPosition
        }),
        scheduler: asValue(watchdogScheduler),
        exit: asValue(exit)
      });
      vi.spyOn(
        container.resolve('liveReaderHealth'),
        'silentForMs'
      ).mockReturnValue(30_001);
      container.resolve('watchdog').start();

      watchdogScheduler.tick();
      await settle();
      await vi.advanceTimersByTimeAsync(1_999);
      expect(discardUnprovenPosition).toHaveBeenCalledTimes(1);
      expect(exit).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);

      expect(exit.mock.calls).toEqual([[1]]);
    });
  });

  describe('outbox lag', () => {
    let inMemory: InMemoryMeter;

    beforeEach(() => {
      inMemory = buildInMemoryMeter();
      metrics.setGlobalMeterProvider(inMemory.provider);
      vi.spyOn(Date, 'now').mockReturnValue(NOW.getTime());
    });

    afterEach(() => {
      metrics.disable();
      vi.restoreAllMocks();
    });

    it('reports how long the oldest pending outbox event has waited once the gauge starts', async () => {
      const container = createWorkerContainer({
        db: buildDbWithPendingOutboxEvent(
          new Date(NOW.getTime() - WAITED_SECONDS * 1000)
        ),
        client: {} as MongoClient,
        logger: buildLogger(),
        workerConfig: buildWorkerConfig()
      });
      const gauge = container.resolve('outboxLagGauge');

      gauge.start();

      try {
        const lag = await inMemory.collectMetric(LAG_METRIC);
        expect(lag?.points).toEqual([
          { attributes: {}, value: WAITED_SECONDS }
        ]);
      } finally {
        gauge.stop();
      }
    });
  });
});
