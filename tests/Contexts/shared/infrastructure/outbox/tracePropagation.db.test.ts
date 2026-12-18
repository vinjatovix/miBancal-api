import { SpanKind, trace } from '@opentelemetry/api';
import type { ReadableSpan } from '@opentelemetry/sdk-trace';
import { type Consumer, Kafka, logLevel } from 'kafkajs';
import type { MongoClient } from 'mongodb';

import { up as createOutbox } from '../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { up as createOutboxProgress } from '../../../../../migrations/scripts/20261114130000-create-outbox-progress-collection.js';
import type { ConsumerConfig } from '../../../../../src/apps/consumerWorker/config/consumerConfig.js';
import { ConsumerWorkerApp } from '../../../../../src/apps/consumerWorker/ConsumerWorkerApp.js';
import type {
  ConsumerContainer,
  CreateConsumerContainerDeps
} from '../../../../../src/apps/consumerWorker/container.js';
import { BedDeleted } from '../../../../../src/Contexts/Agro/Beds/domain/events/index.js';
import {
  ConsumerDispatchFailure,
  DelayGate,
  FailureClassifier,
  type KafkaDomainEventEnvelope,
  RetryContext,
  RetryPolicy,
  RetryRouter
} from '../../../../../src/Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../../src/Contexts/shared/application/interfaces/index.js';
import type { OutboxRepository } from '../../../../../src/Contexts/shared/application/outbox/index.js';
import { KafkaMessagePublisher } from '../../../../../src/Contexts/shared/infrastructure/consumers/index.js';
import {
  ChangeStreamOutboxTailer,
  KafkaEventBusAdapter
} from '../../../../../src/Contexts/shared/infrastructure/outbox/index.js';
import { MongoOutboxDispatchRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxDispatchRepository.js';
import { MongoOutboxProgressRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxProgressRepository.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { createError } from '../../../../../src/shared/errors/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { random } from '../../../shared/fixtures/random.js';
import { buildFakeConsumerGroupMetrics } from '../telemetry/__fixtures__/fakeConsumerGroupMetrics.js';
import { buildFakeHeartbeatGauge } from '../telemetry/__fixtures__/fakeHeartbeatGauge.js';
import {
  startTestTracing,
  type TestTracing
} from '../telemetry/__fixtures__/testTracing.js';

jest.setTimeout(60_000);

const SUFFIX = `${Date.now()}`;
const TOPIC = `agro.domain.events.trace-${SUFFIX}`;
const RETRY_TOPIC = `${TOPIC}.retry.1s`;
const DLQ_TOPIC = `${TOPIC}.dlq`;

const CONSUMER_CONFIG: ConsumerConfig = {
  kafka: {
    brokers: (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
    topic: TOPIC,
    consumerGroupId: `trace-it-${SUFFIX}`,
    clientId: `trace-it-${SUFFIX}`
  },
  topicRetentionSeconds: 1,
  retry: {
    maxRetries: 1,
    levels: [{ label: '1s', topic: RETRY_TOPIC, delayMs: 0, attempt: 1 }],
    dlqTopic: DLQ_TOPIC,
    clientId: `trace-it-retry-${SUFFIX}`,
    topicPartitions: 1,
    replicationFactor: 1
  },
  reconciliation: { sweepIntervalMs: 300_000 },
  accountErasure: { intervalMs: 3_600_000, sessionLifetimeMs: 7_200_000 }
};

const noopLogger = (): AppLogger => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const waitFor = async (predicate: () => boolean): Promise<void> => {
  const deadline = Date.now() + 30_000;
  while (!predicate()) {
    if (Date.now() > deadline) throw createError.internal('waitFor timed out');
    await sleep(50);
  }
};

const bedDeleted = (): BedDeleted =>
  new BedDeleted({
    bedId: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'gardener',
    occurredAt: new Date().toISOString()
  });

const kafka = new Kafka({
  clientId: `trace-it-${SUFFIX}`,
  brokers: CONSUMER_CONFIG.kafka.brokers,
  logLevel: logLevel.NOTHING
});

type Dispatch = (envelope: KafkaDomainEventEnvelope) => Promise<void>;

const handled: { eventId: string; spanId: string | undefined }[] = [];
const deadLetters: Record<string, string>[] = [];
let onDispatch: Dispatch;

let dbContext: DbTestContext;
let outboxRepository: OutboxRepository;
let tracing: TestTracing;
let adapter: KafkaEventBusAdapter;
let app: ConsumerWorkerApp;
let deadLetterObserver: Consumer;

const buildAdapter = (): KafkaEventBusAdapter =>
  new KafkaEventBusAdapter({
    kafkaProducer: kafka.producer(),
    kafkaAdmin: kafka.admin(),
    kafkaConfig: {
      topic: TOPIC,
      acks: 'all',
      topicPartitions: 1,
      replicationFactor: 1
    },
    logger: noopLogger()
  });

const buildApp = (): ConsumerWorkerApp => {
  const { retry } = CONSUMER_CONFIG;
  const logger = noopLogger();
  const consumer = kafka.consumer({
    groupId: CONSUMER_CONFIG.kafka.consumerGroupId
  });
  const retryProducer = kafka.producer();
  const messagePublisher = new KafkaMessagePublisher({
    kafkaRetryProducer: retryProducer,
    kafkaRetryAdmin: kafka.admin(),
    retryTopicPartitions: 1,
    retryReplicationFactor: 1,
    logger
  });
  const retryContext = new RetryContext({ retry });
  const registrations: Record<string, unknown> = {
    // Reads the topics from their start, so no message can slip past the join.
    kafkaConsumer: {
      connect: () => consumer.connect(),
      disconnect: () => consumer.disconnect(),
      subscribe: (subscription: { topics: string[] }) =>
        consumer.subscribe({ ...subscription, fromBeginning: true }),
      run: (config: Parameters<Consumer['run']>[0]) => consumer.run(config),
      pause: (topics: Parameters<Consumer['pause']>[0]) =>
        consumer.pause(topics),
      seek: (position: Parameters<Consumer['seek']>[0]) =>
        consumer.seek(position),
      resume: (topics: Parameters<Consumer['resume']>[0]) =>
        consumer.resume(topics),
      events: consumer.events,
      on: consumer.on.bind(consumer)
    },
    dependencyHeartbeatGauge: buildFakeHeartbeatGauge(),
    consumerGroupMetrics: buildFakeConsumerGroupMetrics(),
    kafkaRetryProducer: retryProducer,
    messagePublisher,
    retryContext,
    delayGate: new DelayGate({ retry }),
    retryRouter: new RetryRouter({
      messagePublisher,
      retryPolicy: new RetryPolicy({ retry }),
      failureClassifier: new FailureClassifier(),
      retryContext,
      logger,
      consumerFailureMetrics: {
        messageRetried: jest.fn(),
        messageDeadLettered: jest.fn()
      }
    }),
    consumerDispatcher: {
      dispatch: async (envelope: KafkaDomainEventEnvelope) => {
        handled.push({
          eventId: envelope.eventId,
          spanId: trace.getActiveSpan()?.spanContext().spanId
        });
        await onDispatch(envelope);
      }
    },
    processedEventsRepository: {
      claimTtlSeconds: () => Promise.resolve(1_000_000)
    },
    orphanedCropSweeper: { sweep: () => Promise.resolve({}) },
    eraseDueAccounts: { execute: () => Promise.resolve({}) }
  };

  return new ConsumerWorkerApp({
    logger,
    connect: () =>
      Promise.resolve({
        db: () => ({}),
        close: () => Promise.resolve(),
        on: () => undefined
      } as unknown as MongoClient),
    buildContainer: (_deps: CreateConsumerContainerDeps) =>
      ({
        resolve: (name: string) => registrations[name]
      }) as unknown as ConsumerContainer,
    consumerConfig: CONSUMER_CONFIG,
    scheduleInterval: () => ({ cancel: () => undefined })
  });
};

const startTailer = async (): Promise<() => Promise<void>> => {
  const tailer = new ChangeStreamOutboxTailer({
    outboxCollection: dbContext.db.collection('outbox'),
    eventForwarder: adapter,
    outboxProgressRepository: new MongoOutboxProgressRepository({
      db: dbContext.db
    }),
    outboxDispatchRepository: new MongoOutboxDispatchRepository({
      db: dbContext.db
    }),
    logger: noopLogger(),
    workerConfig: {
      OUTBOX_WORKER_FALLBACK_BATCH_SIZE: 100,
      OUTBOX_WORKER_RECONNECT_INITIAL_MS: 10,
      OUTBOX_WORKER_RECONNECT_MAX_MS: 20
    }
  });
  const running = tailer.start();
  await sleep(300);

  return async () => {
    await tailer.stop();
    await running;
  };
};

const stageInRequest = (event: BedDeleted): Promise<string> =>
  trace.getTracer('test').startActiveSpan('request', async (span) => {
    await outboxRepository.stage([event]);
    span.end();
    return span.spanContext().traceId;
  });

const handledCount = (eventId: string): number =>
  handled.filter((entry) => entry.eventId === eventId).length;

const spanById = (spanId: string | undefined): ReadableSpan | undefined =>
  tracing.finishedSpans().find((span) => span.spanContext().spanId === spanId);

const parentOf = (span: ReadableSpan | undefined): ReadableSpan | undefined =>
  spanById(span?.parentSpanContext?.spanId);

const consumerSpansOf = (eventId: string): ReadableSpan[] =>
  tracing
    .finishedSpans()
    .filter(
      (span) =>
        span.kind === SpanKind.CONSUMER &&
        span.attributes['messaging.message.id'] === eventId
    );

const ancestorIds = (span: ReadableSpan | undefined): string[] => {
  const parentId = span?.parentSpanContext?.spanId;

  return parentId === undefined
    ? []
    : [parentId, ...ancestorIds(spanById(parentId))];
};

beforeAll(async () => {
  dbContext = await createDbTestContext();
  outboxRepository =
    dbContext.container.resolve<OutboxRepository>('outboxRepository');
  tracing = startTestTracing();
  adapter = buildAdapter();
  await adapter.connect();
  app = buildApp();
  await app.start();

  deadLetterObserver = kafka.consumer({ groupId: `trace-it-dlq-${SUFFIX}` });
  await deadLetterObserver.connect();
  await deadLetterObserver.subscribe({
    topic: DLQ_TOPIC,
    fromBeginning: true
  });
  await deadLetterObserver.run({
    eachMessage: ({ message }) => {
      deadLetters.push(
        Object.fromEntries(
          Object.entries(message.headers ?? {}).map(([name, value]) => [
            name,
            String(value)
          ])
        )
      );
      return Promise.resolve();
    }
  });
});

beforeEach(async () => {
  await dbContext.reset();
  await createOutbox(dbContext.db);
  await createOutboxProgress(dbContext.db);
  onDispatch = () => Promise.resolve();
});

afterAll(async () => {
  await app.stop();
  await deadLetterObserver.disconnect();
  await adapter.disconnect();
  const cleanupAdmin = kafka.admin();
  await cleanupAdmin.connect();
  await cleanupAdmin
    .deleteTopics({ topics: [TOPIC, RETRY_TOPIC, DLQ_TOPIC] })
    .catch(() => undefined);
  await cleanupAdmin.disconnect();
  await tracing.shutdown();
  await dbContext.close();
});

describe('trace propagation through the outbox and Kafka', () => {
  it('should keep one trace from the stored event to the consumer', async () => {
    const stopTailer = await startTailer();
    const event = bedDeleted();

    const traceId = await stageInRequest(event);
    await waitFor(() => consumerSpansOf(event.eventId).length === 1);
    await stopTailer();

    const [consumerSpan] = consumerSpansOf(event.eventId);
    const producerSpan = parentOf(consumerSpan);
    expect(consumerSpan?.spanContext().traceId).toBe(traceId);
    expect(producerSpan?.kind).toBe(SpanKind.PRODUCER);
    expect(producerSpan?.spanContext().traceId).toBe(traceId);
    expect(parentOf(producerSpan)?.name).toBe('request');
    expect(handled.at(-1)?.spanId).toBe(consumerSpan?.spanContext().spanId);
  });

  it('should keep the trace of an event published after a restart', async () => {
    const first = bedDeleted();
    const stopFirst = await startTailer();
    await stageInRequest(first);
    await waitFor(() => handledCount(first.eventId) === 1);
    await stopFirst();
    const pending = bedDeleted();
    const traceId = await stageInRequest(pending);

    const stopSecond = await startTailer();
    await waitFor(() => consumerSpansOf(pending.eventId).length === 1);
    await stopSecond();

    expect(consumerSpansOf(pending.eventId)[0]?.spanContext().traceId).toBe(
      traceId
    );
  });

  it('should carry the trace to an event that a consumer stores', async () => {
    const event = bedDeleted();
    const followUp = bedDeleted();
    onDispatch = async (envelope) => {
      if (envelope.eventId === event.eventId) {
        await outboxRepository.stage([followUp]);
      }
    };
    const stopTailer = await startTailer();

    const traceId = await stageInRequest(event);
    await waitFor(() => consumerSpansOf(followUp.eventId).length === 1);
    await stopTailer();

    expect(consumerSpansOf(followUp.eventId)[0]?.spanContext().traceId).toBe(
      traceId
    );
  });

  it('should handle an event stored without context in a new trace', async () => {
    const event = bedDeleted();
    const stopTailer = await startTailer();

    await outboxRepository.stage([event]);
    await waitFor(() => consumerSpansOf(event.eventId).length === 1);
    await stopTailer();

    const [consumerSpan] = consumerSpansOf(event.eventId);
    const producerSpan = parentOf(consumerSpan);
    expect(producerSpan?.parentSpanContext).toBeUndefined();
    expect(producerSpan?.spanContext().traceId).toBe(
      consumerSpan?.spanContext().traceId
    );
  });

  it('should show a failed attempt and its retry in the same trace', async () => {
    const event = bedDeleted();
    let failures = 1;
    onDispatch = () =>
      failures-- > 0
        ? Promise.reject(
            new ConsumerDispatchFailure([
              { consumer: 'probe', error: createError.internal('transient') }
            ])
          )
        : Promise.resolve();
    const stopTailer = await startTailer();

    const traceId = await stageInRequest(event);
    await waitFor(() => consumerSpansOf(event.eventId).length === 2);
    await stopTailer();

    const [first, second] = consumerSpansOf(event.eventId);
    expect(second?.spanContext().traceId).toBe(traceId);
    expect(second?.attributes['agro.retry.attempt']).toBe(1);
    expect(ancestorIds(second)).toContain(first?.spanContext().spanId);
  });

  it('should send a dead letter with the original trace', async () => {
    const event = bedDeleted();
    onDispatch = () =>
      Promise.reject(
        new ConsumerDispatchFailure([
          { consumer: 'probe', error: createError.internal('permanent') }
        ])
      );
    const stopTailer = await startTailer();

    const traceId = await stageInRequest(event);
    await waitFor(() => deadLetters.length === 1);
    await stopTailer();

    expect(deadLetters[0]?.traceparent).toContain(traceId);
    expect(deadLetters[0]?.['x-retry-attempt']).toBe('1');
  });

  it('propagates trace id and sets causationId when a consumer stages a downstream event', async () => {
    const rootEvent = bedDeleted();
    const downstreamEvent = bedDeleted();
    const unitOfWork = dbContext.container.resolve<UnitOfWork>('unitOfWork');

    onDispatch = async () => {
      await unitOfWork.run(() => outboxRepository.stage([downstreamEvent]));
    };

    const stopTailer = await startTailer();
    const traceId = await stageInRequest(rootEvent);
    await waitFor(() => consumerSpansOf(rootEvent.eventId).length === 1);
    await stopTailer();

    const downstreamRecord =
      (await dbContext.db
        .collection<{
          _id: string;
          traceContext?: { traceparent?: string };
          causationId?: string;
        }>('outbox')
        .findOne({ _id: downstreamEvent.eventId })) ?? null;

    expect(downstreamRecord?.traceContext?.traceparent).toContain(traceId);
    expect(downstreamRecord?.causationId).toBe(rootEvent.eventId);
  });
});
