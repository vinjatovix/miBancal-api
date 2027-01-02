import { type Admin, Kafka, logLevel, type Producer } from 'kafkajs';
import type { Binary, Document } from 'mongodb';
import { v7 as uuidv7 } from 'uuid';

import { up as createProcessedEvents } from '../../../migrations/scripts/20261116120000-create-processed-events-collection.js';
import { up as extendClaims } from '../../../migrations/scripts/20261224120000-extend-processed-events-claims.js';
import type { ConsumerConfig } from '../../../src/apps/consumerWorker/config/consumerConfig.js';
import {
  ConsumerWorkerApp,
  type ConsumerWorkerAppDependencies
} from '../../../src/apps/consumerWorker/ConsumerWorkerApp.js';
import type { KafkaDomainEventEnvelope } from '../../../src/Contexts/shared/application/consumers/index.js';
import { RETRY_HEADER } from '../../../src/Contexts/shared/application/consumers/index.js';
import { toMongoId } from '../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import { DBClientFactory } from '../../../src/shared/infrastructure/persistence/index.js';
import { random } from '../../Contexts/shared/fixtures/random.js';
import { fakeLogger } from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { createTestDBConfig } from '../../shared/infrastructure/persistence/mongo/testDBConfig.js';
import { buildLateBroker } from './__fixtures__/lateBroker.js';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const CLAIMS_TTL_SECONDS = 3_024_000;
const WAIT_TIMEOUT_MS = 20_000;
const FAILED_ATTEMPT_TIMEOUT_MS = 40_000;
const RETRY_LEVELS = [
  { label: 'short', delayMs: 300 },
  { label: 'medium', delayMs: 600 },
  { label: 'long', delayMs: 900 }
] as const;

const brokers = (process.env.KAFKA_BROKERS ?? 'localhost:9092')
  .split(',')
  .map((broker) => broker.trim());

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe('ConsumerWorkerApp start position (real database and broker)', () => {
  const kafka = new Kafka({
    clientId: 'consumer-start-it',
    brokers,
    logLevel: logLevel.NOTHING
  });
  let context: DbTestContext;
  let admin: Admin;
  let producer: Producer;
  let config: ConsumerConfig;
  let logger: ReturnType<typeof fakeLogger>;
  let app: ConsumerWorkerApp | undefined;

  beforeAll(async () => {
    context = await createDbTestContext();
    admin = kafka.admin();
    await admin.connect();
  });

  beforeEach(async () => {
    // A producer keeps asking for the topics it knew, and each test deletes its own.
    producer = kafka.producer();
    await producer.connect();
    await context.reset();
    await createProcessedEvents(context.db);
    await extendClaims(context.db);
    logger = fakeLogger();
    config = configFor(`agro.domain.events.start-${uuidv7()}`);
    await admin.createTopics({
      waitForLeaders: true,
      topics: allTopics().map((topic) => ({
        topic,
        numPartitions: 1,
        replicationFactor: 1
      }))
    });
  });

  afterEach(async () => {
    await stop();
    await producer.disconnect();
    await admin.deleteTopics({ topics: allTopics() });
    await admin
      .deleteGroups([config.kafka.consumerGroupId])
      .catch(() => undefined);
  });

  afterAll(async () => {
    await admin.disconnect();
    await context.close();
  });

  const configFor = (topic: string): ConsumerConfig => ({
    kafka: { brokers, topic, consumerGroupId: topic, clientId: topic },
    topicRetentionSeconds: CLAIMS_TTL_SECONDS,
    retry: {
      maxRetries: RETRY_LEVELS.length,
      levels: RETRY_LEVELS.map(({ label, delayMs }, index) => ({
        label,
        topic: `${topic}.retry.${label}`,
        delayMs,
        attempt: index + 1
      })),
      dlqTopic: `${topic}.dlq`,
      clientId: `${topic}-retry`,
      topicPartitions: 1,
      replicationFactor: 1
    },
    reconciliation: { sweepIntervalMs: 300_000 },
    accountErasure: { intervalMs: 3_600_000, sessionLifetimeMs: 7_200_000 }
  });

  const allTopics = (): string[] => [
    config.kafka.topic,
    ...config.retry.levels.map(({ topic }) => topic),
    config.retry.dlqTopic
  ];

  const start = async (
    overrides: Partial<ConsumerWorkerAppDependencies> = {}
  ): Promise<void> => {
    app = new ConsumerWorkerApp({
      logger,
      onDefinitiveStop: () => undefined,
      connect: () =>
        // The factory keeps a client per name, and the worker closes its own.
        DBClientFactory.createClient(uuidv7(), createTestDBConfig()),
      consumerConfig: config,
      ...overrides
    });
    await app.start();
  };

  const stop = async (): Promise<void> => {
    await app?.stop();
    app = undefined;
  };

  const publish = async (
    plantId: string = random.uuid(),
    {
      topic = config.kafka.topic,
      headers = {}
    }: { topic?: string; headers?: Record<string, string> } = {}
  ): Promise<string> => {
    const envelope: KafkaDomainEventEnvelope = {
      eventId: uuidv7(),
      eventName: 'plant.liked',
      aggregateId: plantId,
      occurredAt: new Date().toISOString(),
      payload: { plantId }
    };
    await producer.send({
      topic,
      messages: [{ key: plantId, value: JSON.stringify(envelope), headers }]
    });

    return envelope.eventId;
  };

  const savePosition = (offset: number): Promise<void> =>
    admin.setOffsets({
      groupId: config.kafka.consumerGroupId,
      topic: config.kafka.topic,
      partitions: [{ partition: 0, offset: String(offset) }]
    });

  const claimOf = (eventId: string): Promise<Document | null> =>
    context.db
      .collection<Document & { _id: string }>('processed_events')
      .findOne({ _id: `plant-likes-counter#${eventId}` });

  const handledWithin = async (
    eventId: string,
    timeoutMs = WAIT_TIMEOUT_MS
  ): Promise<boolean> => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if ((await claimOf(eventId)) !== null) return true;
      await sleep(50);
    }

    return false;
  };

  const failedAttemptWithin = async (timeoutMs: number): Promise<void> => {
    const deadline = Date.now() + timeoutMs;
    const hasFailed = (): boolean =>
      logger.warn.mock.calls.some(
        ([message]) => message === 'Kafka unavailable at start; trying again'
      );
    while (!hasFailed() && Date.now() < deadline) await sleep(50);

    expect(hasFailed()).toBe(true);
  };

  it('handles a message published while it was stopped to a partition without a saved position', async () => {
    const eventId = await publish();

    await start();

    await expect(handledWithin(eventId)).resolves.toBe(true);
  });

  it.each(RETRY_LEVELS)(
    'handles a message of the $label retry topic without a saved position, after its delay',
    async ({ label, delayMs }) => {
      const level = config.retry.levels.find((known) => known.label === label);
      const enqueuedAt = new Date();
      const eventId = await publish(random.uuid(), {
        topic: `${config.kafka.topic}.retry.${label}`,
        headers: {
          [RETRY_HEADER.attempt]: String(level?.attempt),
          [RETRY_HEADER.enqueuedAt]: enqueuedAt.toISOString()
        }
      });

      await start();

      await expect(handledWithin(eventId)).resolves.toBe(true);
      const claim = await claimOf(eventId);
      expect((claim?.processedAt as Date).getTime()).toBeGreaterThanOrEqual(
        enqueuedAt.getTime() + delayMs
      );
    }
  );

  it('continues from the oldest message kept when the saved position was deleted by the broker', async () => {
    const deleted = [await publish(), await publish()];
    const kept = await publish();
    await savePosition(1);
    await admin.deleteTopicRecords({
      topic: config.kafka.topic,
      partitions: [{ partition: 0, offset: '2' }]
    });

    await start();

    await expect(handledWithin(kept)).resolves.toBe(true);
    await expect(Promise.all(deleted.map(claimOf))).resolves.toEqual([
      null,
      null
    ]);
  });

  it('continues from a valid saved position without reading the earlier messages', async () => {
    const earlier = await publish();
    const next = await publish();
    await savePosition(1);

    await start();

    await expect(handledWithin(next)).resolves.toBe(true);
    await expect(claimOf(earlier)).resolves.toBeNull();
  });

  it('applies no effect twice when the group loses its position and reads its messages again', async () => {
    const plantId = random.uuid();
    const plants = context.db.collection<{
      _id: Binary | string;
      likesCount?: number;
    }>('plants');
    await plants.insertOne({ _id: toMongoId(plantId) });
    const eventId = await publish(plantId);
    await start();
    await expect(handledWithin(eventId)).resolves.toBe(true);
    await stop();
    const countNoLikeGives = 41;
    await plants.updateOne(
      { _id: toMongoId(plantId) },
      { $set: { likesCount: countNoLikeGives } }
    );
    await admin.deleteGroups([config.kafka.consumerGroupId]);
    const next = await publish();

    await start();

    await expect(handledWithin(next)).resolves.toBe(true);
    expect(logger.info).toHaveBeenCalledWith(
      'Duplicate domain event skipped',
      expect.objectContaining({ eventId })
    );
    await expect(
      plants.findOne({ _id: toMongoId(plantId) })
    ).resolves.toMatchObject({ likesCount: countNoLikeGives });
  });

  it('waits for a broker that is unavailable at start, and then handles the event that waited', async () => {
    const plantId = random.uuid();
    const plants = context.db.collection<{
      _id: Binary | string;
      likesCount?: number;
    }>('plants');
    await plants.insertOne({ _id: toMongoId(plantId), likesCount: 41 });
    await context.db
      .collection<{ _id: Binary | string }>('plant_likes')
      .insertMany(
        Array.from({ length: 3 }, () => ({
          _id: toMongoId(random.uuid()),
          userId: toMongoId(random.uuid()),
          plantId: toMongoId(plantId),
          likedAt: new Date()
        }))
      );
    const eventId = await publish(plantId);
    const broker = await buildLateBroker(brokers[0] ?? 'localhost:9092');

    try {
      const starting = start({
        consumerConfig: {
          ...config,
          kafka: { ...config.kafka, brokers: [broker.address] }
        },
        waitBetweenAttempts: () => sleep(100)
      });
      await failedAttemptWithin(FAILED_ATTEMPT_TIMEOUT_MS);
      await expect(claimOf(eventId)).resolves.toBeNull();
      await broker.open();
      await starting;

      await expect(handledWithin(eventId)).resolves.toBe(true);
      await expect(
        plants.findOne({ _id: toMongoId(plantId) })
      ).resolves.toMatchObject({ likesCount: 3 });
      await stop();
    } finally {
      await broker.close();
    }
  });
});
