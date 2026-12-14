import { metrics } from '@opentelemetry/api';
import type { Kafka } from 'kafkajs';
import type { Db, MongoClient } from 'mongodb';

import type { WorkerConfig } from '../../../src/apps/outboxWorker/config/workerConfig.js';
import { createWorkerContainer } from '../../../src/apps/outboxWorker/container.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';
import { REDACTED } from '../../../src/Contexts/shared/plugins/masking/fieldRules.js';
import {
  buildInMemoryMeter,
  type InMemoryMeter
} from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/inMemoryMetrics.js';
import { seeded } from '../../Contexts/shared/plugins/masking/__fixtures__/seededValues.js';

const LAG_METRIC = 'agro.outbox.lag';
const NOW = new Date('2026-12-11T10:00:00.000Z');
const WAITED_SECONDS = 42;

const buildWorkerConfig = (): WorkerConfig => ({
  OUTBOX_WORKER_FALLBACK_BATCH_SIZE: 100,
  OUTBOX_WORKER_RECONNECT_INITIAL_MS: 500,
  OUTBOX_WORKER_RECONNECT_MAX_MS: 5000,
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
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

const buildDbWithPendingOutboxEvent = (createdAt: Date): Db => {
  const outbox = { findOne: jest.fn().mockResolvedValue({ createdAt }) };
  return {
    collection: jest.fn((name: string) => (name === 'outbox' ? outbox : {}))
  } as unknown as Db;
};

describe('createWorkerContainer', () => {
  it('masks what the Kafka client logs', () => {
    const written = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const container = createWorkerContainer({
      db: buildDbWithPendingOutboxEvent(new Date()),
      client: {} as MongoClient,
      logger: buildLogger(),
      workerConfig: buildWorkerConfig()
    });

    container
      .resolve<Kafka>('kafka')
      .logger()
      .error(`no group for ${seeded.email}`);

    const line = String(written.mock.calls[0]?.[0]);
    written.mockRestore();
    expect(line).toContain(`no group for ${REDACTED}`);
    expect(line).not.toContain(seeded.email);
  });

  describe('outbox lag', () => {
    let inMemory: InMemoryMeter;

    beforeEach(() => {
      inMemory = buildInMemoryMeter();
      metrics.setGlobalMeterProvider(inMemory.provider);
      jest.spyOn(Date, 'now').mockReturnValue(NOW.getTime());
    });

    afterEach(() => {
      metrics.disable();
      jest.restoreAllMocks();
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
