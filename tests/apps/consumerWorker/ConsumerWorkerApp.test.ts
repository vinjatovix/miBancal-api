import { EventEmitter } from 'node:events';

import { SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import kafkajs, { type EachBatchPayload } from 'kafkajs';
import type { MongoClient } from 'mongodb';
import { v4 as uuidv4, v7 as uuidv7 } from 'uuid';
import type { Mock } from 'vitest';

import {
  ConsumerWorkerApp,
  type ConsumerWorkerAppDependencies
} from '../../../src/apps/consumerWorker/ConsumerWorkerApp.js';
import type {
  ConsumerContainer,
  CreateConsumerContainerDeps
} from '../../../src/apps/consumerWorker/container.js';
import { ConsumerDispatchFailure } from '../../../src/Contexts/shared/application/consumers/index.js';
import { currentCausationId } from '../../../src/Contexts/shared/infrastructure/outbox/causationScope.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';
import { createError } from '../../../src/shared/errors/index.js';
import { buildFakeConsumerGroupMetrics } from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/fakeConsumerGroupMetrics.js';
import { buildFakeHeartbeatGauge } from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/fakeHeartbeatGauge.js';
import {
  startTestTracing,
  type TestTracing
} from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/testTracing.js';
import { buildFakeConsumerEvents } from './__fixtures__/consumerEvents.js';
import { buildControlledWait } from './__fixtures__/controlledWait.js';
import { deferred } from './__fixtures__/deferred.js';

const buildLogger = (): AppLogger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

const RETRY_LEVELS = [
  {
    label: '5s',
    topic: 'agro.domain.events.retry.5s',
    delayMs: 5000,
    attempt: 1
  },
  {
    label: '30s',
    topic: 'agro.domain.events.retry.30s',
    delayMs: 30000,
    attempt: 2
  },
  {
    label: '5m',
    topic: 'agro.domain.events.retry.5m',
    delayMs: 300000,
    attempt: 3
  }
];

const CONSUMER_CONFIG = {
  kafka: {
    brokers: ['localhost:9092'],
    topic: 'agro.domain.events',
    consumerGroupId: 'agro-plant-likes-counter-consumer-test',
    clientId: 'agro-plant-likes-counter-consumer-test'
  },
  topicRetentionSeconds: 1209600,
  retry: {
    maxRetries: 3,
    levels: RETRY_LEVELS,
    dlqTopic: 'agro.domain.events.dlq',
    clientId: 'agro-domain-events-consumer-producer',
    topicPartitions: 6,
    replicationFactor: 1
  },
  reconciliation: {
    sweepIntervalMs: 300000
  },
  accountErasure: {
    intervalMs: 3600000,
    sessionLifetimeMs: 7200000
  }
};

type SweepOutcome = {
  beds: number;
  crops: number;
  locations: number;
  deletedGreenhouses: number;
  deletedBeds: number;
};

type ErasureOutcome = {
  erasedAccounts: number;
  deletedRecords: number;
  keptAccounts: number;
  failedAccounts: number;
};

type Schedule = { tick: () => void; intervalMs: number; cancel: Mock };

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

type BatchMessage = {
  value: string | null;
  offset: string;
  headers?: Record<string, Buffer>;
};

const buildHarness = () => {
  let eachBatchHandler:
    ((payload: EachBatchPayload) => Promise<void>) | undefined;

  const consumerEvents = buildFakeConsumerEvents();
  const kafkaConsumer = {
    events: consumerEvents.events,
    on: consumerEvents.on,
    connect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    disconnect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    subscribe: vi
      .fn<(...args: [unknown]) => Promise<void>>()
      .mockResolvedValue(undefined),
    pause: vi.fn(),
    seek: vi.fn(),
    resume: vi.fn(),
    run: vi
      .fn<
        (
          ...args: [{ eachBatch: (payload: EachBatchPayload) => Promise<void> }]
        ) => Promise<void>
      >()
      .mockImplementation(({ eachBatch }) => {
        eachBatchHandler = eachBatch;
        consumerEvents.join();
        return Promise.resolve();
      })
  };

  const consumerDispatcher = {
    dispatch: vi
      .fn<(...args: [unknown]) => Promise<void>>()
      .mockResolvedValue(undefined)
  };
  const retryRouter = {
    route: vi
      .fn<(...args: [unknown]) => Promise<{ kind: string }>>()
      .mockResolvedValue({ kind: 'republished' })
  };
  const delayGate = {
    evaluate: vi.fn().mockReturnValue({ kind: 'proceed' })
  };
  const retryContext = {
    readAttempt: vi.fn().mockReturnValue({ kind: 'fresh', attempt: 0 }),
    readEnqueuedAt: vi.fn().mockReturnValue(undefined),
    readFirstFailedAt: vi.fn().mockReturnValue(undefined)
  };
  const messagePublisher = {
    send: vi
      .fn<(...args: [unknown]) => Promise<void>>()
      .mockResolvedValue(undefined),
    ensureTopics: vi
      .fn<(...args: [string[]]) => Promise<void>>()
      .mockResolvedValue(undefined)
  };
  const kafkaRetryProducer = {
    connect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    disconnect: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  };
  const reconciliationSweeps = {
    run: vi.fn<() => Promise<SweepOutcome>>().mockResolvedValue({
      beds: 0,
      crops: 0,
      locations: 0,
      deletedGreenhouses: 0,
      deletedBeds: 0
    })
  };
  const eraseDueAccounts = {
    execute: vi.fn<() => Promise<ErasureOutcome>>().mockResolvedValue({
      erasedAccounts: 0,
      deletedRecords: 0,
      keptAccounts: 0,
      failedAccounts: 0
    })
  };
  const processedEventsRepository = {
    claimTtlSeconds: vi
      .fn<() => Promise<number | undefined>>()
      .mockResolvedValue(3024000)
  };

  const heartbeatGauge = buildFakeHeartbeatGauge();
  const consumerGroupMetrics = buildFakeConsumerGroupMetrics();

  const resolveMap: Record<string, unknown> = {
    dependencyHeartbeatGauge: heartbeatGauge,
    consumerGroupMetrics,
    processedEventsRepository,
    kafkaConsumer,
    consumerDispatcher,
    retryRouter,
    delayGate,
    retryContext,
    messagePublisher,
    kafkaRetryProducer,
    reconciliationSweeps,
    eraseDueAccounts
  };

  const close = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const db = vi.fn().mockReturnValue({});
  const clientEvents = new EventEmitter();
  const client = Object.assign(clientEvents, {
    db,
    close
  }) as unknown as MongoClient;
  const connect = vi.fn<() => Promise<MongoClient>>().mockResolvedValue(client);

  const buildContainer = vi.fn(
    (_deps: CreateConsumerContainerDeps): ConsumerContainer =>
      ({
        resolve: vi.fn().mockImplementation((name: string) => resolveMap[name])
      }) as unknown as ConsumerContainer
  );

  const logger = buildLogger();
  const cancelDelay = vi.fn<() => void>();
  const scheduleDelay = vi
    .fn<(...args: [() => void, number]) => () => void>()
    .mockReturnValue(cancelDelay);
  const { wait: waitBetweenAttempts, end: endWait } = buildControlledWait();
  const onDefinitiveStop = vi.fn<(...args: [unknown]) => void>();
  const schedules: Schedule[] = [];
  const scheduleInterval = vi
    .fn<(...args: [() => void, number]) => { cancel: () => void }>()
    .mockImplementation((tick, intervalMs) => {
      const cancel = vi.fn();
      schedules.push({ tick, intervalMs, cancel });
      return { cancel };
    });
  const scheduleEvery = (intervalMs: number): Schedule => {
    const schedule = schedules.find((entry) => entry.intervalMs === intervalMs);
    if (!schedule)
      throw new TypeError(`Nothing was scheduled every ${intervalMs} ms`);
    return schedule;
  };
  const sweepSchedule = (): Schedule =>
    scheduleEvery(CONSUMER_CONFIG.reconciliation.sweepIntervalMs);
  const erasureSchedule = (): Schedule =>
    scheduleEvery(CONSUMER_CONFIG.accountErasure.intervalMs);
  const sweepTick = (): void => {
    sweepSchedule().tick();
  };
  const erasureTick = (): void => {
    erasureSchedule().tick();
  };

  const dependencies: ConsumerWorkerAppDependencies = {
    logger,
    onDefinitiveStop,
    connect,
    buildContainer,
    consumerConfig: CONSUMER_CONFIG,
    scheduleDelay,
    scheduleInterval
  };
  const app = new ConsumerWorkerApp({ ...dependencies, waitBetweenAttempts });
  const appWithDefaultWait = new ConsumerWorkerApp(dependencies);

  const resolveOffset = vi.fn();
  const heartbeat = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  const triggerBatch = (
    messages: BatchMessage[],
    topic = CONSUMER_CONFIG.kafka.topic,
    partition = 0
  ) =>
    eachBatchHandler?.({
      batch: {
        topic,
        partition,
        messages: messages.map((message) => ({
          key: Buffer.from('key'),
          value: message.value ? Buffer.from(message.value) : null,
          timestamp: '1',
          attributes: 0,
          offset: message.offset,
          headers: message.headers ?? {}
        }))
      },
      resolveOffset,
      heartbeat
    } as unknown as EachBatchPayload);

  return {
    app,
    appWithDefaultWait,
    logger,
    heartbeatGauge,
    consumerGroupMetrics,
    clientEvents,
    consumerEvents,
    kafkaConsumer,
    consumerDispatcher,
    retryRouter,
    delayGate,
    retryContext,
    messagePublisher,
    kafkaRetryProducer,
    close,
    scheduleDelay,
    cancelDelay,
    onDefinitiveStop,
    connect,
    client,
    waitBetweenAttempts,
    endWait,
    scheduleInterval,
    sweepSchedule,
    erasureSchedule,
    sweepTick,
    erasureTick,
    reconciliationSweeps,
    eraseDueAccounts,
    processedEventsRepository,
    resolveOffset,
    triggerBatch
  };
};

const WORKER_STARTED = 'Consumer worker started; listening for domain events';

const firstCallOrder = ({ mock }: Pick<Mock, 'mock'>): number =>
  mock.invocationCallOrder[0] ?? Number.NaN;

const kafkaFailure = (): Error => new kafkajs.KafkaJSError('no broker');

const validEnvelope = (): string =>
  JSON.stringify({
    eventId: uuidv7(),
    eventName: 'plant.liked',
    aggregateId: uuidv4(),
    occurredAt: new Date().toISOString(),
    payload: {}
  });

describe('ConsumerWorkerApp', () => {
  describe('dependency heartbeats', () => {
    it('records a MongoDB heartbeat for each successful server heartbeat', async () => {
      const { app, heartbeatGauge, clientEvents } = buildHarness();
      await app.start();

      clientEvents.emit('serverHeartbeatSucceeded');

      expect(heartbeatGauge.start).toHaveBeenCalledTimes(1);
      expect(heartbeatGauge.heartbeat.mock.calls).toEqual([['mongodb']]);
    });

    it('records a Kafka heartbeat for each consumer group heartbeat', async () => {
      const { app, heartbeatGauge, consumerEvents } = buildHarness();
      await app.start();

      consumerEvents.heartbeat();

      expect(heartbeatGauge.heartbeat.mock.calls).toEqual([['kafka']]);
    });

    it('counts each time the consumer joins its group', async () => {
      const { app, consumerGroupMetrics, consumerEvents } = buildHarness();
      await app.start();

      consumerEvents.join();
      consumerEvents.join();

      expect(consumerGroupMetrics.groupJoined).toHaveBeenCalledTimes(3);
    });

    it('stops measuring the heartbeats when it stops', async () => {
      const { app, heartbeatGauge } = buildHarness();
      await app.start();

      await app.stop();

      expect(heartbeatGauge.stop).toHaveBeenCalledTimes(1);
    });
  });

  describe('startup', () => {
    it('connects the retry producer, ensures retry/DLQ topics, and subscribes to main + retry topics only', async () => {
      const { app, kafkaConsumer, kafkaRetryProducer, messagePublisher } =
        buildHarness();

      await app.start();

      expect(kafkaRetryProducer.connect).toHaveBeenCalledTimes(1);
      expect(messagePublisher.ensureTopics).toHaveBeenCalledWith([
        'agro.domain.events.retry.5s',
        'agro.domain.events.retry.30s',
        'agro.domain.events.retry.5m',
        'agro.domain.events.dlq'
      ]);
      expect(kafkaConsumer.subscribe).toHaveBeenCalledWith({
        topics: [
          'agro.domain.events',
          'agro.domain.events.retry.5s',
          'agro.domain.events.retry.30s',
          'agro.domain.events.retry.5m'
        ],
        fromBeginning: true
      });
      expect(kafkaConsumer.run).toHaveBeenCalledWith(
        expect.objectContaining({ eachBatchAutoResolve: false })
      );
      expect(firstCallOrder(messagePublisher.ensureTopics)).toBeLessThan(
        firstCallOrder(kafkaConsumer.subscribe)
      );
    });
  });

  describe('batch loop', () => {
    it('resolves the offset when the dispatch succeeds (acknowledged)', async () => {
      const { app, resolveOffset, triggerBatch } = buildHarness();

      await app.start();
      await triggerBatch([{ value: validEnvelope(), offset: '10' }]);

      expect(resolveOffset).toHaveBeenCalledWith('10');
    });

    it('resolves the offset after a failure is republished', async () => {
      const {
        app,
        consumerDispatcher,
        retryRouter,
        resolveOffset,
        triggerBatch
      } = buildHarness();
      consumerDispatcher.dispatch.mockRejectedValueOnce(
        new ConsumerDispatchFailure([
          { consumer: 'plant-likes-counter', error: new Error('transient') }
        ])
      );
      retryRouter.route.mockResolvedValueOnce({ kind: 'republished' });

      await app.start();
      await triggerBatch([{ value: validEnvelope(), offset: '7' }]);

      expect(retryRouter.route).toHaveBeenCalledTimes(1);
      expect(resolveOffset).toHaveBeenCalledWith('7');
    });

    it('defers a not-yet-elapsed retry message with pause + seek + scheduled resume and does not resolve', async () => {
      const {
        app,
        kafkaConsumer,
        retryContext,
        delayGate,
        scheduleDelay,
        resolveOffset,
        triggerBatch
      } = buildHarness();
      retryContext.readAttempt.mockReturnValue({ kind: 'valid', attempt: 1 });
      delayGate.evaluate.mockReturnValue({ kind: 'defer', remainingMs: 3000 });

      await app.start();
      await triggerBatch(
        [{ value: validEnvelope(), offset: '3' }],
        'agro.domain.events.retry.5s',
        2
      );

      expect(kafkaConsumer.pause).toHaveBeenCalledWith([
        { topic: 'agro.domain.events.retry.5s', partitions: [2] }
      ]);
      expect(kafkaConsumer.seek).toHaveBeenCalledWith({
        topic: 'agro.domain.events.retry.5s',
        partition: 2,
        offset: '3'
      });
      expect(scheduleDelay).toHaveBeenCalledWith(expect.any(Function), 3000);
      expect(resolveOffset).not.toHaveBeenCalled();

      const scheduledResume = scheduleDelay.mock.calls[0]?.[0];
      scheduledResume?.();
      expect(kafkaConsumer.resume).toHaveBeenCalledWith([
        { topic: 'agro.domain.events.retry.5s', partitions: [2] }
      ]);
    });

    it('stops the batch without resolving when the router publish throws', async () => {
      const {
        app,
        consumerDispatcher,
        retryRouter,
        resolveOffset,
        logger,
        triggerBatch
      } = buildHarness();
      consumerDispatcher.dispatch.mockRejectedValueOnce(
        new ConsumerDispatchFailure([
          { consumer: 'plant-likes-counter', error: new Error('transient') }
        ])
      );
      retryRouter.route.mockRejectedValueOnce(new Error('broker down'));

      await app.start();
      await triggerBatch([{ value: validEnvelope(), offset: '5' }]);

      expect(resolveOffset).not.toHaveBeenCalled();
      expect(logger.error).toHaveBeenCalledWith(
        'Failed to route failed domain event',
        expect.any(Error),
        expect.any(Object)
      );
    });

    it('processes a healthy message behind a failed one and resolves both offsets', async () => {
      const { app, consumerDispatcher, resolveOffset, triggerBatch } =
        buildHarness();
      consumerDispatcher.dispatch
        .mockRejectedValueOnce(
          new ConsumerDispatchFailure([
            { consumer: 'plant-likes-counter', error: new Error('transient') }
          ])
        )
        .mockResolvedValueOnce(undefined);

      await app.start();
      await triggerBatch([
        { value: validEnvelope(), offset: '1' },
        { value: validEnvelope(), offset: '2' }
      ]);

      expect(resolveOffset).toHaveBeenCalledWith('1');
      expect(resolveOffset).toHaveBeenCalledWith('2');
    });

    it('runs dispatch inside runWithCausation with the envelope eventId and resets afterwards', async () => {
      const { app, consumerDispatcher, triggerBatch } = buildHarness();
      let observedCausationId: string | undefined;

      consumerDispatcher.dispatch.mockImplementation(() => {
        observedCausationId = currentCausationId();
        return Promise.resolve();
      });

      const eventId = uuidv7();
      const envelope = JSON.stringify({
        eventId,
        eventName: 'plant.liked',
        aggregateId: uuidv4(),
        occurredAt: new Date().toISOString(),
        payload: {}
      });

      await app.start();
      await triggerBatch([{ value: envelope, offset: '1' }]);

      expect(observedCausationId).toBe(eventId);
      expect(currentCausationId()).toBeUndefined();
    });

    it('routes a corrupt attempt count straight to the DLQ and resolves', async () => {
      const { app, retryContext, retryRouter, resolveOffset, triggerBatch } =
        buildHarness();
      retryContext.readAttempt.mockReturnValue({ kind: 'corrupt' });
      retryRouter.route.mockResolvedValueOnce({ kind: 'dead-lettered' });

      await app.start();
      await triggerBatch(
        [{ value: validEnvelope(), offset: '9' }],
        'agro.domain.events.retry.5s',
        0
      );

      expect(retryRouter.route).toHaveBeenCalledWith(
        expect.objectContaining({ corrupt: true })
      );
      expect(resolveOffset).toHaveBeenCalledWith('9');
    });

    it('resolves and skips dispatch on invalid JSON', async () => {
      const { app, logger, consumerDispatcher, resolveOffset, triggerBatch } =
        buildHarness();

      await app.start();
      await triggerBatch([{ value: 'not-json', offset: '0' }]);

      expect(logger.error).toHaveBeenCalledWith(
        'Failed to parse Kafka message JSON',
        expect.any(Error)
      );
      expect(consumerDispatcher.dispatch).not.toHaveBeenCalled();
      expect(resolveOffset).toHaveBeenCalledWith('0');
    });

    it('resolves and skips dispatch on a malformed envelope', async () => {
      const { app, logger, consumerDispatcher, resolveOffset, triggerBatch } =
        buildHarness();
      const malformed = JSON.stringify({
        eventId: 'not-uuidv7',
        eventName: 'plant.liked'
      });

      await app.start();
      await triggerBatch([{ value: malformed, offset: '0' }]);

      expect(logger.error).toHaveBeenCalledWith(
        'Malformed Kafka domain event envelope',
        expect.anything()
      );
      expect(consumerDispatcher.dispatch).not.toHaveBeenCalled();
      expect(resolveOffset).toHaveBeenCalledWith('0');
    });
  });

  describe('tracing', () => {
    const FIRST_TRACE = '0af7651916cd43dd8448eb211c80319c';
    const SECOND_TRACE = '4bf92f3577b34da6a3ce929d0e0e4736';
    const PARENT_SPAN_ID = 'b7ad6b7169203331';
    let tracing: TestTracing;

    beforeEach(() => {
      tracing = startTestTracing();
    });

    afterEach(async () => {
      await tracing.shutdown();
    });

    const tracedHeaders = (traceId: string): Record<string, Buffer> => ({
      traceparent: Buffer.from(`00-${traceId}-${PARENT_SPAN_ID}-01`)
    });

    const handle = async (
      harness: ReturnType<typeof buildHarness>,
      messages: BatchMessage[],
      topic?: string
    ): Promise<void> => {
      await harness.app.start();
      await harness.triggerBatch(messages, topic);
    };

    it('should handle a message inside a consumer span of the received trace', async () => {
      const harness = buildHarness();
      let dispatchSpanId: string | undefined;
      harness.consumerDispatcher.dispatch.mockImplementation(() => {
        dispatchSpanId = trace.getActiveSpan()?.spanContext().spanId;
        return Promise.resolve();
      });
      const value = validEnvelope();
      const { eventId } = JSON.parse(value) as { eventId: string };

      await handle(harness, [
        { value, offset: '1', headers: tracedHeaders(FIRST_TRACE) }
      ]);

      const [span] = tracing.finishedSpans();
      expect(span?.name).toBe('process agro.domain.events');
      expect(span?.kind).toBe(SpanKind.CONSUMER);
      expect(span?.spanContext().traceId).toBe(FIRST_TRACE);
      expect(span?.parentSpanContext?.spanId).toBe(PARENT_SPAN_ID);
      expect(span?.spanContext().spanId).toBe(dispatchSpanId);
      expect(span?.attributes).toEqual({
        'messaging.operation.name': 'process',
        'messaging.operation.type': 'process',
        'messaging.system': 'kafka',
        'messaging.destination.name': 'agro.domain.events',
        'messaging.message.id': eventId,
        'agro.event.name': 'plant.liked',
        'agro.retry.attempt': 0
      });
    });

    it.each([
      ['no trace header', {}],
      ['a malformed one', { traceparent: Buffer.from('broken') }]
    ])(
      'should handle a message with %s in a new trace',
      async (_case, headers) => {
        const harness = buildHarness();

        await handle(harness, [
          { value: validEnvelope(), offset: '1', headers }
        ]);

        const [span] = tracing.finishedSpans();
        expect(span?.parentSpanContext).toBeUndefined();
        expect(harness.resolveOffset).toHaveBeenCalledWith('1');
      }
    );

    it('should give each message of a batch its own trace', async () => {
      const harness = buildHarness();

      await handle(harness, [
        {
          value: validEnvelope(),
          offset: '1',
          headers: tracedHeaders(FIRST_TRACE)
        },
        {
          value: validEnvelope(),
          offset: '2',
          headers: tracedHeaders(SECOND_TRACE)
        }
      ]);

      expect(
        tracing.finishedSpans().map((span) => span.spanContext().traceId)
      ).toEqual([FIRST_TRACE, SECOND_TRACE]);
    });

    it('should create no span for a deferred message', async () => {
      const harness = buildHarness();
      harness.delayGate.evaluate.mockReturnValue({
        kind: 'defer',
        remainingMs: 3000
      });

      await handle(harness, [{ value: validEnvelope(), offset: '1' }]);

      expect(tracing.finishedSpans()).toEqual([]);
    });

    it('should trace a message with corrupt retry headers', async () => {
      const harness = buildHarness();
      harness.retryContext.readAttempt.mockReturnValue({ kind: 'corrupt' });

      await handle(
        harness,
        [
          {
            value: validEnvelope(),
            offset: '1',
            headers: tracedHeaders(FIRST_TRACE)
          }
        ],
        'agro.domain.events.retry.5s'
      );

      const [span] = tracing.finishedSpans();
      expect(span?.spanContext().traceId).toBe(FIRST_TRACE);
      expect(span?.status.code).toBe(SpanStatusCode.UNSET);
    });

    const dispatchFailure = (): ConsumerDispatchFailure =>
      new ConsumerDispatchFailure([
        {
          consumer: 'plant-likes-counter',
          error: new RangeError('grower@example.org')
        }
      ]);

    it.each([
      [
        'a dispatch failure',
        'RangeError',
        (harness: ReturnType<typeof buildHarness>) => {
          harness.consumerDispatcher.dispatch.mockRejectedValue(
            dispatchFailure()
          );
        }
      ],
      [
        'a routing failure',
        'TypeError',
        (harness: ReturnType<typeof buildHarness>) => {
          harness.consumerDispatcher.dispatch.mockRejectedValue(
            dispatchFailure()
          );
          harness.retryRouter.route.mockRejectedValue(
            new TypeError('broker down')
          );
        }
      ],
      [
        'an unexpected error',
        'InternalServerError',
        (harness: ReturnType<typeof buildHarness>) => {
          harness.consumerDispatcher.dispatch.mockRejectedValue(
            createError.internal('boom')
          );
        }
      ]
    ])(
      'should record %s on the consumer span without its message',
      async (_case, errorType, arrange) => {
        const harness = buildHarness();
        arrange(harness);

        await handle(harness, [{ value: validEnvelope(), offset: '1' }]);

        const [span] = tracing.finishedSpans();
        expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
        expect(span?.attributes['error.type']).toBe(errorType);
        expect(span?.events).toEqual([]);
        expect(JSON.stringify(span?.attributes)).not.toContain('grower');
      }
    );
  });

  describe('reconciliation sweep', () => {
    it('schedules both tasks before the first contact with Kafka, and keeps running them while Kafka fails', async () => {
      const {
        app,
        kafkaRetryProducer,
        waitBetweenAttempts,
        scheduleInterval,
        sweepTick,
        erasureTick,
        reconciliationSweeps,
        eraseDueAccounts
      } = buildHarness();
      kafkaRetryProducer.connect.mockRejectedValue(kafkaFailure());

      const starting = app.start();
      await flushPromises();
      expect(waitBetweenAttempts).toHaveBeenCalledTimes(1);
      expect(reconciliationSweeps.run).not.toHaveBeenCalled();
      sweepTick();
      erasureTick();

      expect(scheduleInterval.mock.calls).toEqual([
        [expect.any(Function), CONSUMER_CONFIG.reconciliation.sweepIntervalMs],
        [expect.any(Function), CONSUMER_CONFIG.accountErasure.intervalMs]
      ]);
      expect(scheduleInterval.mock.invocationCallOrder[1]).toBeLessThan(
        kafkaRetryProducer.connect.mock.invocationCallOrder[0] ?? 0
      );
      expect(reconciliationSweeps.run).toHaveBeenCalledTimes(1);
      expect(eraseDueAccounts.execute).toHaveBeenCalledTimes(1);
      await app.stop();
      await starting;
    });

    it('runs the sweep on every tick and reports what it retired', async () => {
      const { app, logger, sweepTick, reconciliationSweeps } = buildHarness();
      reconciliationSweeps.run.mockResolvedValue({
        beds: 2,
        crops: 5,
        locations: 1,
        deletedGreenhouses: 1,
        deletedBeds: 2
      });
      await app.start();

      sweepTick();
      await flushPromises();
      sweepTick();
      await flushPromises();

      expect(reconciliationSweeps.run).toHaveBeenCalledTimes(2);
      expect(logger.info).toHaveBeenCalledWith(
        'Reconciliation sweep completed',
        {
          beds: 2,
          crops: 5,
          locations: 1,
          deletedGreenhouses: 1,
          deletedBeds: 2
        }
      );
    });

    it('skips a tick while the previous sweep is still running', async () => {
      const { app, logger, sweepTick, reconciliationSweeps } = buildHarness();
      let finishSweep: ((outcome: SweepOutcome) => void) | undefined;
      reconciliationSweeps.run.mockReturnValueOnce(
        new Promise<SweepOutcome>((resolve) => {
          finishSweep = resolve;
        })
      );
      await app.start();

      sweepTick();
      sweepTick();

      expect(reconciliationSweeps.run).toHaveBeenCalledTimes(1);
      expect(logger.warn).toHaveBeenCalledWith(
        'Reconciliation sweep still running; skipping this tick'
      );

      finishSweep?.({
        beds: 0,
        crops: 0,
        locations: 0,
        deletedGreenhouses: 0,
        deletedBeds: 0
      });
      await flushPromises();
      sweepTick();

      expect(reconciliationSweeps.run).toHaveBeenCalledTimes(2);
    });

    it('logs a failed sweep and keeps sweeping on later ticks', async () => {
      const { app, logger, sweepTick, reconciliationSweeps } = buildHarness();
      const failure = new Error('database connection lost');
      reconciliationSweeps.run.mockRejectedValueOnce(failure);
      await app.start();

      sweepTick();
      await flushPromises();
      sweepTick();
      await flushPromises();

      expect(logger.error).toHaveBeenCalledWith(
        'Reconciliation sweep failed',
        failure
      );
      expect(reconciliationSweeps.run).toHaveBeenCalledTimes(2);
    });

    it('cancels the schedule and lets a running sweep finish before closing Kafka and Mongo on stop', async () => {
      const {
        app,
        close,
        kafkaConsumer,
        sweepSchedule,
        sweepTick,
        reconciliationSweeps
      } = buildHarness();
      let finishSweep: ((outcome: SweepOutcome) => void) | undefined;
      reconciliationSweeps.run.mockReturnValueOnce(
        new Promise<SweepOutcome>((resolve) => {
          finishSweep = resolve;
        })
      );
      await app.start();
      sweepTick();

      const stopping = app.stop();
      await flushPromises();

      expect(sweepSchedule().cancel).toHaveBeenCalledTimes(1);
      expect(kafkaConsumer.disconnect).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();

      finishSweep?.({
        beds: 0,
        crops: 0,
        locations: 0,
        deletedGreenhouses: 0,
        deletedBeds: 0
      });
      await stopping;

      expect(close).toHaveBeenCalledTimes(1);
    });
  });

  describe('account erasure', () => {
    it('schedules the erasure at its configured cadence without running it at start', async () => {
      const { app, scheduleInterval, eraseDueAccounts } = buildHarness();

      await app.start();

      expect(scheduleInterval).toHaveBeenCalledWith(
        expect.any(Function),
        CONSUMER_CONFIG.accountErasure.intervalMs
      );
      expect(eraseDueAccounts.execute).not.toHaveBeenCalled();
    });

    it('erases the due accounts on every tick and logs the counts', async () => {
      const { app, logger, erasureTick, eraseDueAccounts } = buildHarness();
      const outcome = {
        erasedAccounts: 1,
        deletedRecords: 12,
        keptAccounts: 0,
        failedAccounts: 0
      };
      eraseDueAccounts.execute.mockResolvedValue(outcome);
      await app.start();

      erasureTick();
      await flushPromises();

      expect(eraseDueAccounts.execute).toHaveBeenCalledTimes(1);
      expect(logger.info).toHaveBeenCalledWith(
        'Account erasure completed',
        outcome
      );
    });

    it('cancels both tasks and lets a running erasure finish before closing Mongo on stop', async () => {
      const {
        app,
        close,
        sweepSchedule,
        erasureSchedule,
        erasureTick,
        eraseDueAccounts
      } = buildHarness();
      let finishErasure: ((outcome: ErasureOutcome) => void) | undefined;
      eraseDueAccounts.execute.mockReturnValueOnce(
        new Promise<ErasureOutcome>((resolve) => {
          finishErasure = resolve;
        })
      );
      await app.start();
      erasureTick();

      const stopping = app.stop();
      await flushPromises();

      expect(sweepSchedule().cancel).toHaveBeenCalledTimes(1);
      expect(erasureSchedule().cancel).toHaveBeenCalledTimes(1);
      expect(close).not.toHaveBeenCalled();

      finishErasure?.({
        erasedAccounts: 0,
        deletedRecords: 0,
        keptAccounts: 0,
        failedAccounts: 0
      });
      await stopping;

      expect(close).toHaveBeenCalledTimes(1);
    });
  });

  describe('processed-event claims against the topic retention', () => {
    it('refuses to start, before touching Kafka, when claims expire before the topic retention', async () => {
      const {
        app,
        kafkaConsumer,
        kafkaRetryProducer,
        processedEventsRepository
      } = buildHarness();
      processedEventsRepository.claimTtlSeconds.mockResolvedValue(
        CONSUMER_CONFIG.topicRetentionSeconds - 1
      );

      await expect(app.start()).rejects.toThrow(
        'Processed-event claims expire after 1209599 s, before the 1209600 s topic retention declared in KAFKA_TOPIC_RETENTION_SECONDS: a redelivered event could be applied twice'
      );
      expect(kafkaRetryProducer.connect).not.toHaveBeenCalled();
      expect(kafkaConsumer.connect).not.toHaveBeenCalled();
    });

    it('starts when claims last exactly as long as the topic retention', async () => {
      const { app, kafkaConsumer, processedEventsRepository } = buildHarness();
      processedEventsRepository.claimTtlSeconds.mockResolvedValue(
        CONSUMER_CONFIG.topicRetentionSeconds
      );

      await app.start();

      expect(kafkaConsumer.run).toHaveBeenCalledTimes(1);
    });

    it('warns and starts when the claims have no TTL index yet', async () => {
      const { app, logger, kafkaConsumer, processedEventsRepository } =
        buildHarness();
      processedEventsRepository.claimTtlSeconds.mockResolvedValue(undefined);

      await app.start();

      expect(logger.warn).toHaveBeenCalledWith(
        'Processed-event claims have no TTL yet; they will not expire until the migrations create the index'
      );
      expect(kafkaConsumer.run).toHaveBeenCalledTimes(1);
    });
  });

  describe('start without the broker', () => {
    type Harness = ReturnType<typeof buildHarness>;
    const crashBeforeJoin = ({ kafkaConsumer, consumerEvents }: Harness) => {
      kafkaConsumer.run.mockImplementationOnce(() => {
        consumerEvents.crash({ error: kafkaFailure(), restart: false });
        return Promise.resolve();
      });
    };

    it.each<[string, (harness: Harness) => void]>([
      [
        'the retry producer cannot connect',
        ({ kafkaRetryProducer }) =>
          kafkaRetryProducer.connect.mockRejectedValueOnce(kafkaFailure())
      ],
      [
        'the consumer cannot connect',
        ({ kafkaConsumer }) =>
          kafkaConsumer.connect.mockRejectedValueOnce(kafkaFailure())
      ],
      [
        'the subscription fails',
        ({ kafkaConsumer }) =>
          kafkaConsumer.subscribe.mockRejectedValueOnce(kafkaFailure())
      ],
      [
        'the run fails',
        ({ kafkaConsumer }) =>
          kafkaConsumer.run.mockRejectedValueOnce(kafkaFailure())
      ],
      ['the consumer crashes before it joins', crashBeforeJoin]
    ])('tries again with the same clients when %s', async (_case, fail) => {
      const harness = buildHarness();
      const { app, logger, kafkaConsumer, kafkaRetryProducer } = harness;
      fail(harness);

      const starting = app.start();
      await flushPromises();
      expect(logger.info).not.toHaveBeenCalledWith(WORKER_STARTED);
      expect(kafkaConsumer.disconnect).toHaveBeenCalledTimes(1);
      expect(kafkaRetryProducer.disconnect).toHaveBeenCalledTimes(1);
      harness.endWait();
      await starting;

      expect(logger.warn).toHaveBeenCalledWith(
        'Kafka unavailable at start; trying again',
        expect.any(kafkajs.KafkaJSError),
        { attempt: 1, waitMs: 5000 }
      );
      expect(logger.info).toHaveBeenLastCalledWith(WORKER_STARTED);
      expect(kafkaRetryProducer.connect).toHaveBeenCalledTimes(2);
      expect(kafkaConsumer.on).toHaveBeenCalledTimes(4);
      expect(harness.scheduleInterval).toHaveBeenCalledTimes(2);
      expect(harness.onDefinitiveStop).not.toHaveBeenCalled();
    });

    it('waits before it tries again', async () => {
      const { appWithDefaultWait, kafkaRetryProducer } = buildHarness();
      kafkaRetryProducer.connect.mockRejectedValueOnce(kafkaFailure());

      const starting = appWithDefaultWait.start();
      await flushPromises();
      const attemptsBeforeTheWaitEnds =
        kafkaRetryProducer.connect.mock.calls.length;
      await appWithDefaultWait.stop();
      await starting;

      expect(attemptsBeforeTheWaitEnds).toBe(1);
      expect(kafkaRetryProducer.connect).toHaveBeenCalledTimes(1);
    });

    it('disconnects the retry producer even if the consumer cannot disconnect', async () => {
      const { app, kafkaConsumer, kafkaRetryProducer, endWait } =
        buildHarness();
      kafkaConsumer.connect.mockRejectedValueOnce(kafkaFailure());
      kafkaConsumer.disconnect.mockRejectedValueOnce(kafkaFailure());

      const starting = app.start();
      await flushPromises();
      endWait();
      await starting;

      expect(kafkaRetryProducer.disconnect).toHaveBeenCalledTimes(1);
    });

    it('fails at once when the error does not come from Kafka', async () => {
      const { app, kafkaConsumer, waitBetweenAttempts } = buildHarness();
      const failure = createError.test('wrong topic list');
      kafkaConsumer.subscribe.mockRejectedValueOnce(failure);

      await expect(app.start()).rejects.toBe(failure);

      expect(waitBetweenAttempts).not.toHaveBeenCalled();
    });

    it.each<[string, (harness: Harness, failure: Error) => void]>([
      [
        'the database is unavailable',
        ({ connect }, failure) => connect.mockRejectedValueOnce(failure)
      ],
      [
        'the claims cannot be checked',
        ({ processedEventsRepository }, failure) =>
          processedEventsRepository.claimTtlSeconds.mockRejectedValueOnce(
            failure
          )
      ]
    ])(
      'fails at once, without tasks or contact with Kafka, when %s',
      async (_case, fail) => {
        const harness = buildHarness();
        const failure = createError.test('database down');
        fail(harness, failure);

        await expect(harness.app.start()).rejects.toBe(failure);

        expect(harness.waitBetweenAttempts).not.toHaveBeenCalled();
        expect(harness.scheduleInterval).not.toHaveBeenCalled();
        expect(harness.kafkaRetryProducer.connect).not.toHaveBeenCalled();
      }
    );
  });

  describe('stop during the start', () => {
    it('ends the wait between attempts and tries nothing more', async () => {
      const { app, logger, kafkaRetryProducer, heartbeatGauge, close } =
        buildHarness();
      kafkaRetryProducer.connect.mockRejectedValue(kafkaFailure());
      const starting = app.start();
      await flushPromises();
      expect(heartbeatGauge.stop).not.toHaveBeenCalled();

      await app.stop();

      await expect(starting).resolves.toBeUndefined();
      expect(heartbeatGauge.stop).toHaveBeenCalledTimes(1);
      expect(kafkaRetryProducer.connect).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
      expect(logger.info).not.toHaveBeenCalledWith(WORKER_STARTED);
    });

    it('does not continue an attempt that was in progress', async () => {
      const { app, logger, kafkaConsumer, kafkaRetryProducer } = buildHarness();
      const connecting = deferred();
      kafkaRetryProducer.connect.mockReturnValueOnce(connecting.promise);
      const starting = app.start();
      await flushPromises();

      await app.stop();
      await expect(starting).resolves.toBeUndefined();
      connecting.resolve();
      await flushPromises();

      expect(kafkaConsumer.connect).not.toHaveBeenCalled();
      expect(kafkaConsumer.run).not.toHaveBeenCalled();
      expect(logger.info).not.toHaveBeenCalledWith(WORKER_STARTED);
    });

    it('closes a database client that connects late, and starts nothing', async () => {
      const {
        app,
        connect,
        client,
        close,
        scheduleInterval,
        heartbeatGauge,
        kafkaRetryProducer
      } = buildHarness();
      const connecting = deferred();
      connect.mockReturnValueOnce(connecting.promise.then(() => client));
      const starting = app.start();

      await app.stop();
      expect(close).not.toHaveBeenCalled();
      connecting.resolve();
      await starting;

      expect(close).toHaveBeenCalledTimes(1);
      expect(heartbeatGauge.start).not.toHaveBeenCalled();
      expect(scheduleInterval).not.toHaveBeenCalled();
      expect(kafkaRetryProducer.connect).not.toHaveBeenCalled();
    });

    it('starts nothing when it stops during the check of the claims', async () => {
      const {
        app,
        processedEventsRepository,
        scheduleInterval,
        kafkaRetryProducer
      } = buildHarness();
      const checking = deferred();
      processedEventsRepository.claimTtlSeconds.mockReturnValueOnce(
        checking.promise.then(() => undefined)
      );
      const starting = app.start();
      await flushPromises();

      await app.stop();
      checking.resolve();
      await starting;

      expect(scheduleInterval).not.toHaveBeenCalled();
      expect(kafkaRetryProducer.connect).not.toHaveBeenCalled();
    });
  });

  describe('stop of the reading after the start', () => {
    it('reports a stop that kafkajs does not recover from, and closes nothing by itself', async () => {
      const { app, consumerEvents, onDefinitiveStop, kafkaConsumer, close } =
        buildHarness();
      const failure = kafkaFailure();
      await app.start();

      consumerEvents.crash({ error: failure, restart: false });
      await flushPromises();

      expect(onDefinitiveStop.mock.calls).toEqual([[failure]]);
      expect(kafkaConsumer.disconnect).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });

    it('reports nothing when kafkajs recovers by itself', async () => {
      const { app, consumerEvents, onDefinitiveStop, kafkaConsumer, close } =
        buildHarness();
      await app.start();

      consumerEvents.crash({ error: kafkaFailure(), restart: true });
      await flushPromises();

      expect(onDefinitiveStop).not.toHaveBeenCalled();
      expect(kafkaConsumer.disconnect).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });

    it('keeps its periodic tasks and its heartbeat measure until it is told to stop', async () => {
      const {
        app,
        consumerEvents,
        sweepTick,
        erasureTick,
        reconciliationSweeps,
        eraseDueAccounts,
        heartbeatGauge
      } = buildHarness();
      await app.start();
      consumerEvents.crash({ error: kafkaFailure(), restart: false });

      sweepTick();
      erasureTick();
      await flushPromises();

      expect(reconciliationSweeps.run).toHaveBeenCalledTimes(1);
      expect(eraseDueAccounts.execute).toHaveBeenCalledTimes(1);
      expect(heartbeatGauge.stop).not.toHaveBeenCalled();
    });

    it('cancels the resume of a deferred message', async () => {
      const { app, consumerEvents, delayGate, cancelDelay, triggerBatch } =
        buildHarness();
      delayGate.evaluate.mockReturnValue({ kind: 'defer', remainingMs: 3000 });
      await app.start();
      await triggerBatch([{ value: validEnvelope(), offset: '3' }]);
      expect(cancelDelay).not.toHaveBeenCalled();

      consumerEvents.stop();

      expect(cancelDelay).toHaveBeenCalledTimes(1);
    });
  });

  describe('lifecycle', () => {
    it('disconnects the consumer, then the retry producer, and closes Mongo last on stop', async () => {
      const { app, kafkaConsumer, kafkaRetryProducer, close } = buildHarness();

      await app.start();
      await app.stop();

      expect(firstCallOrder(kafkaConsumer.disconnect)).toBeLessThan(
        firstCallOrder(kafkaRetryProducer.disconnect)
      );
      expect(firstCallOrder(kafkaRetryProducer.disconnect)).toBeLessThan(
        firstCallOrder(close)
      );

      expect(kafkaConsumer.disconnect).toHaveBeenCalledTimes(1);
      expect(kafkaRetryProducer.disconnect).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
    });

    it('closes Mongo and reports the failure when the consumer cannot disconnect', async () => {
      const { app, kafkaConsumer, close } = buildHarness();
      const failure = kafkaFailure();
      kafkaConsumer.disconnect.mockRejectedValueOnce(failure);
      await app.start();

      await expect(app.stop()).rejects.toBe(failure);

      expect(close).toHaveBeenCalledTimes(1);
    });

    it('is a no-op on stop when never started', async () => {
      const { app, kafkaConsumer, close } = buildHarness();

      await expect(app.stop()).resolves.toBeUndefined();
      expect(kafkaConsumer.disconnect).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
    });
  });
});
