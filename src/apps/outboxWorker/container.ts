import {
  asClass,
  asFunction,
  asValue,
  type AwilixContainer,
  createContainer,
  InjectionMode
} from 'awilix';
import { type Admin, Kafka, type Producer } from 'kafkajs';
import type { Collection, Db, Document, MongoClient } from 'mongodb';

import type {
  EventForwarder,
  OutboxBacklog,
  OutboxDispatchRepository,
  OutboxProgressRepository,
  OutboxTailer,
  PendingOutboxReader,
  WatchdogClock,
  WatchdogScheduler
} from '../../Contexts/shared/application/outbox/index.js';
import {
  LiveReaderHealth,
  OutboxEventDelivery,
  OutboxWatchdog,
  PendingEventSweeper
} from '../../Contexts/shared/application/outbox/index.js';
import { kafkaLogCreator } from '../../Contexts/shared/infrastructure/consumers/kafkaLogCreator.js';
import {
  ChangeStreamOutboxTailer,
  IntervalWatchdogScheduler,
  KafkaEventBusAdapter,
  type KafkaForwarderConfig,
  MongoOutboxBacklog,
  MongoPendingOutboxReader,
  MonotonicWatchdogClock
} from '../../Contexts/shared/infrastructure/outbox/index.js';
import { MongoOutboxDispatchRepository } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoOutboxDispatchRepository.js';
import { MongoOutboxProgressRepository } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoOutboxProgressRepository.js';
import {
  agroMeter,
  DependencyHeartbeatGauge,
  OutboxLagGauge
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import type { WorkerConfig } from './config/workerConfig.js';

const POSITION_DISCARD_TIMEOUT_MS = 2_000;

export type WorkerContainerCradle = {
  db: Db;
  DBClient: MongoClient;
  outboxCollection: Collection<Document>;
  logger: AppLogger;
  workerConfig: WorkerConfig;
  kafka: Kafka;
  kafkaProducer: Producer;
  kafkaAdmin: Admin;
  kafkaConfig: KafkaForwarderConfig;
  eventForwarder: EventForwarder;
  outboxProgressRepository: OutboxProgressRepository;
  outboxDispatchRepository: OutboxDispatchRepository;
  outboxEventDelivery: OutboxEventDelivery;
  pendingOutboxReader: PendingOutboxReader;
  liveReaderHealth: LiveReaderHealth;
  sweepScheduler: WatchdogScheduler;
  pendingEventSweeper: PendingEventSweeper;
  outboxTailer: OutboxTailer;
  clock: WatchdogClock;
  exit: (code: number) => void;
  scheduler: WatchdogScheduler;
  watchdog: OutboxWatchdog;
  outboxBacklog: OutboxBacklog;
  outboxLagGauge: OutboxLagGauge;
  dependencyHeartbeatGauge: DependencyHeartbeatGauge;
};

export type WorkerContainer = AwilixContainer<WorkerContainerCradle>;

export type CreateWorkerContainerDeps = {
  db: Db;
  client: MongoClient;
  logger: AppLogger;
  workerConfig: WorkerConfig;
};

export function createWorkerContainer({
  db,
  client,
  logger,
  workerConfig
}: CreateWorkerContainerDeps): WorkerContainer {
  const container = createContainer<WorkerContainerCradle>({
    injectionMode: InjectionMode.PROXY,
    strict: true
  });

  container.register({
    db: asValue(db),
    DBClient: asValue(client),
    outboxCollection: asValue(db.collection<Document>('outbox')),
    logger: asValue(logger),
    workerConfig: asValue(workerConfig),
    kafka: asFunction(
      ({ workerConfig: config, logger: appLogger }: WorkerContainerCradle) =>
        new Kafka({
          clientId: config.kafka.clientId,
          brokers: config.kafka.brokers,
          logCreator: kafkaLogCreator(appLogger),
          retry: {
            retries: config.kafka.producerRetries,
            initialRetryTime: config.kafka.producerRetryBackoffMs
          }
        })
    ).singleton(),
    kafkaProducer: asFunction(({ kafka }: WorkerContainerCradle) =>
      kafka.producer()
    ).singleton(),
    kafkaAdmin: asFunction(({ kafka }: WorkerContainerCradle) =>
      kafka.admin()
    ).singleton(),
    kafkaConfig: asFunction(
      ({
        workerConfig: config
      }: WorkerContainerCradle): KafkaForwarderConfig => ({
        topic: config.kafka.topic,
        acks: config.kafka.acks,
        topicPartitions: config.kafka.topicPartitions,
        replicationFactor: config.kafka.replicationFactor
      })
    ).singleton(),
    eventForwarder: asClass(KafkaEventBusAdapter).singleton(),
    outboxProgressRepository: asClass(
      MongoOutboxProgressRepository
    ).singleton(),
    outboxDispatchRepository: asClass(
      MongoOutboxDispatchRepository
    ).singleton(),
    outboxEventDelivery: asClass(OutboxEventDelivery).singleton(),
    pendingOutboxReader: asClass(MongoPendingOutboxReader).singleton(),
    liveReaderHealth: asFunction(
      ({ clock, workerConfig: config }: WorkerContainerCradle) =>
        new LiveReaderHealth({
          clock,
          now: Date.now,
          marginMs: config.OUTBOX_WORKER_SWEEP_MARGIN_MS
        })
    ).singleton(),
    // Not `scheduler`: a scheduler holds one timer, and that one is the
    // watchdog's.
    sweepScheduler: asClass(IntervalWatchdogScheduler).singleton(),
    pendingEventSweeper: asFunction(
      ({
        pendingOutboxReader,
        outboxEventDelivery,
        liveReaderHealth,
        sweepScheduler,
        logger: appLogger,
        workerConfig: config
      }: WorkerContainerCradle) =>
        new PendingEventSweeper({
          pendingOutboxReader,
          outboxEventDelivery,
          liveReaderHealth,
          scheduler: sweepScheduler,
          logger: appLogger,
          now: Date.now,
          config: {
            intervalMs: config.OUTBOX_WORKER_SWEEP_INTERVAL_MS,
            marginMs: config.OUTBOX_WORKER_SWEEP_MARGIN_MS
          }
        })
    ).singleton(),
    outboxTailer: asClass(ChangeStreamOutboxTailer).singleton(),
    exit: asValue((code: number) => {
      process.exit(code);
    }),
    clock: asClass(MonotonicWatchdogClock).singleton(),
    scheduler: asClass(IntervalWatchdogScheduler).singleton(),
    watchdog: asFunction(
      ({
        outboxTailer,
        pendingOutboxReader,
        outboxEventDelivery,
        liveReaderHealth,
        clock,
        scheduler,
        exit,
        logger: appLogger,
        workerConfig: config
      }: WorkerContainerCradle) =>
        new OutboxWatchdog({
          tailer: outboxTailer,
          pendingOutboxReader,
          delivery: outboxEventDelivery,
          liveReaderHealth,
          clock,
          now: Date.now,
          scheduler,
          logger: appLogger,
          exit,
          config: {
            ...config.watchdog,
            overdueAfterMs:
              config.OUTBOX_WORKER_SWEEP_INTERVAL_MS +
              config.OUTBOX_WORKER_SWEEP_MARGIN_MS,
            discardTimeoutMs: POSITION_DISCARD_TIMEOUT_MS
          }
        })
    ).singleton(),
    outboxBacklog: asClass(MongoOutboxBacklog).singleton(),
    // asFunction: the container is strict and the meter and clock are not
    // registrations.
    outboxLagGauge: asFunction(
      ({ outboxBacklog, logger: appLogger }: WorkerContainerCradle) =>
        new OutboxLagGauge({
          outboxBacklog,
          logger: appLogger,
          meter: agroMeter(),
          now: Date.now
        })
    ).singleton(),
    dependencyHeartbeatGauge: asFunction(
      () =>
        new DependencyHeartbeatGauge({
          meter: agroMeter(),
          now: Date.now,
          dependencies: ['mongodb']
        })
    ).singleton()
  });

  return container;
}
