import type {
  Consumer,
  EachBatchPayload,
  KafkaMessage,
  Producer
} from 'kafkajs';
import type { MongoClient } from 'mongodb';

import {
  type ConsumerDispatcher,
  ConsumerDispatchFailure,
  type DelayGate,
  type KafkaDomainEventEnvelope,
  kafkaDomainEventEnvelopeSchema,
  type MessageHeaders,
  type MessagePublisher,
  type RetryContext,
  type RetryRouter
} from '../../Contexts/shared/application/consumers/index.js';
import { type ProcessedEventsRepository } from '../../Contexts/shared/domain/events/index.js';
import { runWithCausation } from '../../Contexts/shared/infrastructure/outbox/causationScope.js';
import {
  type DependencyHeartbeatGauge,
  trackMongoHeartbeats
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { markActiveSpanFailed } from '../../Contexts/shared/infrastructure/telemetry/runInSpan.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import { createError } from '../../shared/errors/index.js';
import {
  DBClientFactory,
  DBConfigFactory
} from '../../shared/infrastructure/persistence/index.js';
import { type AbortableWait, waitUnlessAborted } from './abortableWait.js';
import {
  getConsumerConfig,
  type ConsumerConfig
} from './config/consumerConfig.js';
import {
  createConsumerContainer,
  type ConsumerContainer,
  type CreateConsumerContainerDeps
} from './container.js';
import { type JoinOutcome, joinWithRetry } from './joinWithRetry.js';
import {
  KafkaReading,
  type OnDefinitiveStop,
  type ScheduleDelay,
  scheduleWithSetTimeout
} from './KafkaReading.js';
import {
  PeriodicTask,
  type ScheduleInterval,
  scheduleWithSetInterval
} from './PeriodicTask.js';
import { runInConsumerSpan } from './runInConsumerSpan.js';

type MessageAction =
  | { kind: 'resolve' }
  | { kind: 'defer'; remainingMs: number }
  | { kind: 'stop' };

type RoutingDependencies = {
  dispatcher: ConsumerDispatcher;
  retryRouter: RetryRouter;
  delayGate: DelayGate;
  retryContext: RetryContext;
};

type KafkaClients = {
  consumer: Consumer;
  retryProducer: Producer;
  reading: KafkaReading;
  messagePublisher: MessagePublisher;
  routing: RoutingDependencies;
};

type MessageContext = {
  topic: string;
  key: string;
  value: Buffer;
  headers: MessageHeaders;
  envelope: KafkaDomainEventEnvelope;
  now: Date;
};

export type ConsumerWorkerAppDependencies = {
  logger: AppLogger;
  onDefinitiveStop: OnDefinitiveStop;
  connect?: () => Promise<MongoClient>;
  buildContainer?: (deps: CreateConsumerContainerDeps) => ConsumerContainer;
  consumerConfig?: ConsumerConfig;
  scheduleDelay?: ScheduleDelay;
  scheduleInterval?: ScheduleInterval;
  waitBetweenAttempts?: AbortableWait;
};

export class ConsumerWorkerApp {
  private readonly logger: AppLogger;
  private readonly onDefinitiveStop: OnDefinitiveStop;
  private readonly connect: () => Promise<MongoClient>;
  private readonly buildContainer: (
    deps: CreateConsumerContainerDeps
  ) => ConsumerContainer;
  private readonly consumerConfig: ConsumerConfig;
  private readonly scheduleDelay: ScheduleDelay;
  private readonly scheduleInterval: ScheduleInterval;
  private readonly waitBetweenAttempts: AbortableWait;
  private readonly startAbort = new AbortController();

  private client?: MongoClient;
  private consumer?: Consumer;
  private reading?: KafkaReading;
  private retryProducer?: Producer;
  private heartbeatGauge?: DependencyHeartbeatGauge;
  private periodicTasks: PeriodicTask[] = [];

  constructor({
    logger,
    onDefinitiveStop,
    connect,
    buildContainer,
    consumerConfig,
    scheduleDelay,
    scheduleInterval,
    waitBetweenAttempts = waitUnlessAborted
  }: ConsumerWorkerAppDependencies) {
    this.logger = logger;
    this.onDefinitiveStop = onDefinitiveStop;
    this.connect =
      connect ??
      (() =>
        DBClientFactory.createClient(
          'consumerWorker',
          DBConfigFactory.createConfig()
        ));
    this.buildContainer = buildContainer ?? createConsumerContainer;
    this.consumerConfig = consumerConfig ?? getConsumerConfig();
    this.scheduleDelay = scheduleDelay ?? scheduleWithSetTimeout;
    this.scheduleInterval = scheduleInterval ?? scheduleWithSetInterval;
    this.waitBetweenAttempts = waitBetweenAttempts;
  }

  public async start(): Promise<void> {
    const container = await this.openDatabase();
    if (!container) return;

    this.startPeriodicTasks(container);

    const outcome = await this.joinConsumerGroup(container);
    if (outcome === 'joined') {
      this.logger.info('Consumer worker started; listening for domain events');
    }
  }

  public async stop(): Promise<void> {
    this.startAbort.abort();
    this.heartbeatGauge?.stop();
    try {
      await Promise.all(this.periodicTasks.map((task) => task.stop()));
      this.periodicTasks = [];
      if (this.consumer) {
        await this.consumer.disconnect();
        this.logger.info('Kafka consumer disconnected');
      }
      if (this.retryProducer) {
        await this.retryProducer.disconnect();
        this.logger.info('Kafka retry producer disconnected');
      }
    } finally {
      if (this.client) {
        await this.client.close();
        this.logger.info('Consumer worker database connection closed');
      }
    }
  }

  private async openDatabase(): Promise<ConsumerContainer | undefined> {
    const client = await this.connect();
    if (this.startAbort.signal.aborted) {
      await client.close();
      return undefined;
    }

    this.client = client;
    const container = this.buildContainer({
      db: client.db(),
      client,
      logger: this.logger,
      consumerConfig: this.consumerConfig
    });
    this.heartbeatGauge = container.resolve('dependencyHeartbeatGauge');
    this.heartbeatGauge.start();
    trackMongoHeartbeats(client, this.heartbeatGauge);

    await this.assertClaimsOutliveTopicRetention(
      container.resolve('processedEventsRepository')
    );

    return this.startAbort.signal.aborted ? undefined : container;
  }

  private async joinConsumerGroup(
    container: ConsumerContainer
  ): Promise<JoinOutcome> {
    const consumer = container.resolve('kafkaConsumer');
    const retryProducer = container.resolve('kafkaRetryProducer');
    const reading = new KafkaReading({
      consumer,
      heartbeatGauge: container.resolve('dependencyHeartbeatGauge'),
      consumerGroupMetrics: container.resolve('consumerGroupMetrics'),
      onDefinitiveStop: this.onDefinitiveStop,
      scheduleDelay: this.scheduleDelay
    });
    this.consumer = consumer;
    this.retryProducer = retryProducer;
    this.reading = reading;

    const clients: KafkaClients = {
      consumer,
      retryProducer,
      reading,
      messagePublisher: container.resolve('messagePublisher'),
      routing: {
        dispatcher: container.resolve('consumerDispatcher'),
        retryRouter: container.resolve('retryRouter'),
        delayGate: container.resolve('delayGate'),
        retryContext: container.resolve('retryContext')
      }
    };

    return joinWithRetry({
      attempt: () => this.attemptToJoin(clients),
      disconnect: async () => {
        try {
          await consumer.disconnect();
        } finally {
          await retryProducer.disconnect();
        }
      },
      logger: this.logger,
      signal: this.startAbort.signal,
      wait: this.waitBetweenAttempts
    });
  }

  private async attemptToJoin(clients: KafkaClients): Promise<void> {
    const steps = [
      () => clients.retryProducer.connect(),
      () => this.ensureRetryTopics(clients.messagePublisher),
      () => this.connectConsumer(clients.consumer),
      () => this.subscribe(clients.consumer),
      () => this.runUntilJoined(clients)
    ];

    for (const step of steps) {
      if (this.startAbort.signal.aborted) return;
      await step();
    }
  }

  private async connectConsumer(consumer: Consumer): Promise<void> {
    await consumer.connect();
    this.logger.info('Kafka consumer connected');
  }

  private async subscribe(consumer: Consumer): Promise<void> {
    const topics = this.subscriptionTopics();
    // Only for a partition whose saved position is missing or already deleted:
    // starting at its end would skip, with no error, what was published while
    // the worker was stopped.
    await consumer.subscribe({ topics, fromBeginning: true });
    this.logger.info('Kafka consumer subscribed', { topics });
  }

  private async runUntilJoined({
    consumer,
    reading,
    routing
  }: KafkaClients): Promise<void> {
    const joined = reading.nextJoin();
    await consumer.run({
      eachBatchAutoResolve: false,
      eachBatch: (payload) => this.processBatch(payload, routing)
    });
    await joined;
  }

  /**
   * A message the broker can still redeliver must find its claim, or it would
   * be applied twice. Without the TTL index yet (the API runs the migrations
   * and may start later) claims just never expire, so the worker can proceed.
   */
  private async assertClaimsOutliveTopicRetention(
    processedEventsRepository: ProcessedEventsRepository
  ): Promise<void> {
    const { topicRetentionSeconds } = this.consumerConfig;
    const claimTtlSeconds = await processedEventsRepository.claimTtlSeconds();

    if (claimTtlSeconds === undefined) {
      this.logger.warn(
        'Processed-event claims have no TTL yet; they will not expire until the migrations create the index'
      );
      return;
    }

    if (claimTtlSeconds < topicRetentionSeconds) {
      throw createError.internal(
        `Processed-event claims expire after ${claimTtlSeconds} s, before the ${topicRetentionSeconds} s topic retention declared in KAFKA_TOPIC_RETENTION_SECONDS: a redelivered event could be applied twice`
      );
    }
  }

  private startPeriodicTasks(container: ConsumerContainer): void {
    const sweeps = container.resolve('reconciliationSweeps');
    const eraseDueAccounts = container.resolve('eraseDueAccounts');

    this.periodicTasks = [
      this.periodicTask(
        'Reconciliation sweep',
        this.consumerConfig.reconciliation.sweepIntervalMs,
        () => sweeps.run()
      ),
      this.periodicTask(
        'Account erasure',
        this.consumerConfig.accountErasure.intervalMs,
        () => eraseDueAccounts.execute()
      )
    ];

    for (const task of this.periodicTasks) task.start();
  }

  private periodicTask(
    name: string,
    intervalMs: number,
    run: () => Promise<Record<string, unknown>>
  ): PeriodicTask {
    return new PeriodicTask({
      name,
      intervalMs,
      run,
      logger: this.logger,
      scheduleInterval: this.scheduleInterval
    });
  }

  private subscriptionTopics(): string[] {
    return [
      this.consumerConfig.kafka.topic,
      ...this.consumerConfig.retry.levels.map((level) => level.topic)
    ];
  }

  private async ensureRetryTopics(
    messagePublisher: MessagePublisher
  ): Promise<void> {
    await messagePublisher.ensureTopics([
      ...this.consumerConfig.retry.levels.map((level) => level.topic),
      this.consumerConfig.retry.dlqTopic
    ]);
  }

  private async processBatch(
    payload: EachBatchPayload,
    routing: RoutingDependencies
  ): Promise<void> {
    const { batch } = payload;
    for (const message of batch.messages) {
      const action = await this.processMessage(batch.topic, message, routing);

      if (action.kind === 'resolve') {
        payload.resolveOffset(message.offset);
        await payload.heartbeat();
        continue;
      }

      if (action.kind === 'defer') {
        this.deferPartition(
          batch.topic,
          batch.partition,
          message.offset,
          action.remainingMs
        );
      }

      return;
    }
  }

  private async processMessage(
    topic: string,
    message: KafkaMessage,
    routing: RoutingDependencies
  ): Promise<MessageAction> {
    const value = message.value;
    if (!value) {
      return { kind: 'resolve' };
    }

    const envelope = this.parseEnvelope(value);
    if (!envelope) {
      return { kind: 'resolve' };
    }

    const context: MessageContext = {
      topic,
      key: envelope.aggregateId,
      value,
      headers: message.headers ?? {},
      envelope,
      now: new Date()
    };
    const attempt = routing.retryContext.readAttempt(topic, context.headers);

    if (attempt.kind === 'corrupt') {
      return runInConsumerSpan(context, 0, () =>
        this.route(routing, context, { attempt: 0, corrupt: true })
      );
    }

    const gate = routing.delayGate.evaluate(
      topic,
      routing.retryContext.readEnqueuedAt(context.headers),
      context.now
    );
    if (gate.kind === 'defer') {
      return { kind: 'defer', remainingMs: gate.remainingMs };
    }

    return runInConsumerSpan(context, attempt.attempt, () =>
      this.dispatch(routing, context, attempt.attempt)
    );
  }

  private async dispatch(
    routing: RoutingDependencies,
    context: MessageContext,
    attempt: number
  ): Promise<MessageAction> {
    try {
      await runWithCausation(context.envelope.eventId, () =>
        routing.dispatcher.dispatch(context.envelope)
      );
      return { kind: 'resolve' };
    } catch (error: unknown) {
      if (!(error instanceof ConsumerDispatchFailure)) {
        markActiveSpanFailed(error);
        this.logger.error('Unexpected consumer dispatch error', error, {
          eventId: context.envelope.eventId,
          eventName: context.envelope.eventName
        });
        return { kind: 'stop' };
      }

      markActiveSpanFailed(error.failures[0]?.error);
      return this.route(routing, context, {
        attempt,
        corrupt: false,
        failure: error
      });
    }
  }

  private async route(
    routing: RoutingDependencies,
    context: MessageContext,
    outcome: {
      attempt: number;
      corrupt: boolean;
      failure?: ConsumerDispatchFailure;
    }
  ): Promise<MessageAction> {
    try {
      await routing.retryRouter.route({
        sourceTopic: context.topic,
        key: context.key,
        value: context.value,
        headers: context.headers,
        attempt: outcome.attempt,
        corrupt: outcome.corrupt,
        ...(outcome.failure ? { failure: outcome.failure } : {}),
        envelope: context.envelope,
        now: context.now
      });
      return { kind: 'resolve' };
    } catch (error: unknown) {
      markActiveSpanFailed(error);
      this.logger.error('Failed to route failed domain event', error, {
        eventId: context.envelope.eventId,
        eventName: context.envelope.eventName
      });
      return { kind: 'stop' };
    }
  }

  private deferPartition(
    topic: string,
    partition: number,
    offset: string,
    remainingMs: number
  ): void {
    const consumer = this.consumer;
    const reading = this.reading;
    if (!consumer || !reading) {
      return;
    }
    consumer.pause([{ topic, partitions: [partition] }]);
    consumer.seek({ topic, partition, offset });
    reading.resumeAfter(() => {
      consumer.resume([{ topic, partitions: [partition] }]);
    }, remainingMs);
  }

  private parseEnvelope(value: Buffer): KafkaDomainEventEnvelope | undefined {
    let raw: unknown;
    try {
      raw = JSON.parse(value.toString('utf8'));
    } catch (error) {
      this.logger.error('Failed to parse Kafka message JSON', error);
      return undefined;
    }

    const parseResult = kafkaDomainEventEnvelopeSchema.safeParse(raw);
    if (!parseResult.success) {
      this.logger.error(
        'Malformed Kafka domain event envelope',
        parseResult.error
      );
      return undefined;
    }

    return parseResult.data;
  }
}
