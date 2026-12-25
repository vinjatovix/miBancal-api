import { asValue } from 'awilix';
import { type Admin, type Consumer, Kafka, logLevel } from 'kafkajs';
import type { ChangeStream, Collection, Document, MongoClient } from 'mongodb';
import { v7 as uuidv7 } from 'uuid';

import { up as createOutbox } from '../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { up as createOutboxProgress } from '../../../../migrations/scripts/20261114130000-create-outbox-progress-collection.js';
import type { WorkerConfig } from '../../../../src/apps/outboxWorker/config/workerConfig.js';
import {
  createWorkerContainer,
  type CreateWorkerContainerDeps,
  type WorkerContainer
} from '../../../../src/apps/outboxWorker/container.js';
import { OutboxWorkerApp } from '../../../../src/apps/outboxWorker/OutboxWorkerApp.js';
import type { AppLogger } from '../../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../shared/infrastructure/persistence/mongo/dbTestContext.js';

export type OutboxDocument = Document & { _id: string };

type Watch = Collection<Document>['watch'];

export type WorkerOverrides = {
  config?: Partial<WorkerConfig>;
  watch?: (real: Watch) => Watch;
  customize?: (container: WorkerContainer) => void;
};

const PROGRESS_ID = 'singleton';
const POLL_MS = 25;
const WAIT_TIMEOUT_MS = 20_000;

const brokers = (process.env.KAFKA_BROKERS ?? 'localhost:9092')
  .split(',')
  .map((broker) => broker.trim());

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const failingStream = (error: Error): ChangeStream<Document> =>
  ({
    tryNext: () => Promise.reject(error),
    [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(error) }),
    close: () => Promise.resolve()
  }) as unknown as ChangeStream<Document>;

const POSITION_GONE = 286;

export const failingAtFirst = (real: Watch, code = POSITION_GONE): Watch => {
  let failed = false;

  return ((...args: Parameters<Watch>) => {
    if (!failed) {
      failed = true;
      return failingStream(
        Object.assign(new TypeError(`mongo error ${code}`), { code })
      );
    }

    return real(...args);
  }) as Watch;
};

export const missing =
  (...ids: string[]) =>
  (real: Watch): Watch =>
  (pipeline: Document[], options: Document) =>
    real(
      [...pipeline, { $match: { 'documentKey._id': { $nin: ids } } }],
      options
    );

export const receivingNothing =
  (real: Watch): Watch =>
  (pipeline: Document[], options: Document) =>
    real([...pipeline, { $match: { operationType: 'none' } }], options);

const withOverrides = <T extends object>(target: T, overrides: Partial<T>): T =>
  new Proxy(target, {
    get: (real, property) => {
      const replaced = Reflect.get(overrides, property) as unknown;
      if (replaced !== undefined) return replaced;
      const value = Reflect.get(real, property, real) as unknown;

      return typeof value === 'function'
        ? (value.bind(real) as unknown)
        : value;
    }
  });

export const receivingLate =
  (delayMs: number) =>
  (real: Watch): Watch =>
    ((...args: Parameters<Watch>) => {
      const stream = real(...args);

      return withOverrides(stream, {
        tryNext: async () => {
          const change = await stream.tryNext();
          if (change !== null) await sleep(delayMs);

          return change;
        },
        [Symbol.asyncIterator]: async function* () {
          for await (const change of stream) {
            await sleep(delayMs);
            yield change;
          }
        }
      });
    }) as Watch;

export class OutboxWorkerHarness {
  readonly exit = jest.fn<void, [number]>();
  readonly logger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  } satisfies AppLogger;

  private readonly received: string[] = [];
  private worker: { app: OutboxWorkerApp; running: Promise<void> } | undefined;

  private constructor(
    readonly context: DbTestContext,
    private readonly topic: string,
    private readonly admin: Admin,
    private readonly consumer: Consumer
  ) {}

  static async create(name: string): Promise<OutboxWorkerHarness> {
    const topic = `agro.domain.events.${name}-${Date.now()}`;
    const kafka = new Kafka({
      clientId: name,
      brokers,
      logLevel: logLevel.NOTHING
    });
    const context = await createDbTestContext();
    await createOutbox(context.db);
    await createOutboxProgress(context.db);

    const admin = kafka.admin();
    await admin.connect();
    await admin.createTopics({
      waitForLeaders: true,
      topics: [{ topic, numPartitions: 1, replicationFactor: 1 }]
    });

    const consumer = kafka.consumer({ groupId: topic });
    const harness = new OutboxWorkerHarness(context, topic, admin, consumer);
    await harness.listen();

    return harness;
  }

  get outbox(): Collection<OutboxDocument> {
    return this.context.db.collection<OutboxDocument>('outbox');
  }

  async reset(): Promise<void> {
    await this.context.reset();
    this.received.length = 0;
    this.exit.mockClear();
    for (const log of Object.values(this.logger)) log.mockClear();
  }

  async close(): Promise<void> {
    await this.consumer.disconnect();
    await this.admin.deleteTopics({ topics: [this.topic] });
    await this.admin.deleteGroups([this.topic]).catch(() => undefined);
    await this.admin.disconnect();
    await this.context.close();
  }

  start({ config, watch, customize }: WorkerOverrides = {}): void {
    const app = new OutboxWorkerApp({
      logger: this.logger,
      connect: () => Promise.resolve(this.sharedClient()),
      workerConfig: { ...this.workerConfig(), ...config },
      buildContainer: (deps: CreateWorkerContainerDeps) => {
        const container = createWorkerContainer(deps);
        container.register({ exit: asValue(this.exit) });
        if (watch !== undefined) {
          const real = deps.db.collection<Document>('outbox');
          container.register({
            outboxCollection: asValue(
              withOverrides(real, { watch: watch(real.watch.bind(real)) })
            )
          });
        }
        customize?.(container);

        return container;
      }
    });

    this.worker = { app, running: app.start() };
  }

  async stop(): Promise<void> {
    const worker = this.worker;
    if (worker === undefined) return;
    this.worker = undefined;
    await worker.app.stop();
    await worker.running;
    // Each start listens on the shared client, which outlives the worker here.
    this.context.client.removeAllListeners('serverHeartbeatSucceeded');
  }

  copies(...ids: string[]): number[] {
    return ids.map((id) => this.received.filter((sent) => sent === id).length);
  }

  async liveReaderReady(): Promise<string> {
    const deadline = Date.now() + WAIT_TIMEOUT_MS;
    const probes: string[] = [];
    while (Date.now() < deadline) {
      probes.push(await this.store());
      await sleep(200);
      // Only the live reader saves progress; the search can send a probe too.
      const progress = await this.storedProgress();
      const sent = probes.find((id) => id === progress?.lastForwardedId);
      if (sent !== undefined) {
        await this.untilSent(...probes);
        return sent;
      }
    }

    throw new TypeError('The live reader sent nothing');
  }

  eventDocument(overrides: Partial<OutboxDocument> = {}): OutboxDocument {
    const id = overrides._id ?? uuidv7();

    return {
      _id: id,
      eventName: 'bed.deleted',
      aggregateId: `aggregate-${id}`,
      occurredAt: new Date(),
      payload: { bedId: `bed-${id}` },
      createdAt: new Date(),
      ...overrides
    };
  }

  async store(overrides: Partial<OutboxDocument> = {}): Promise<string> {
    const document = this.eventDocument(overrides);
    await this.outbox.insertOne(document);

    return document._id;
  }

  async saveProgress(progress: Document): Promise<void> {
    await this.context.db
      .collection<OutboxDocument>('outbox_progress')
      .replaceOne({ _id: PROGRESS_ID }, progress, { upsert: true });
  }

  storedProgress(): Promise<OutboxDocument | null> {
    return this.context.db
      .collection<OutboxDocument>('outbox_progress')
      .findOne({ _id: PROGRESS_ID });
  }

  async untilSent(...ids: string[]): Promise<void> {
    await this.until(
      () => ids.every((id) => this.received.includes(id)),
      `${ids.length} event(s) to reach the topic`
    );
  }

  async untilRecorded(...ids: string[]): Promise<void> {
    await this.until(
      async () =>
        (await this.outbox.countDocuments({
          _id: { $in: ids },
          processedAt: { $type: 'date' }
        })) === ids.length,
      `${ids.length} event(s) to be recorded as delivered`
    );
  }

  async until(
    condition: () => boolean | Promise<boolean>,
    what: string,
    timeoutMs = WAIT_TIMEOUT_MS
  ): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!(await condition())) {
      if (Date.now() > deadline) {
        throw new TypeError(`Timed out waiting for ${what}`);
      }
      await sleep(POLL_MS);
    }
  }

  private async listen(): Promise<void> {
    await this.consumer.connect();
    await this.consumer.subscribe({ topic: this.topic, fromBeginning: true });
    await this.consumer.run({
      eachMessage: ({ message }) => {
        const { eventId } = JSON.parse(String(message.value)) as {
          eventId: string;
        };
        this.received.push(eventId);
        return Promise.resolve();
      }
    });
  }

  // The worker closes its client when it stops; the test still needs it.
  private sharedClient(): MongoClient {
    return withOverrides(this.context.client, {
      close: () => Promise.resolve()
    });
  }

  private workerConfig(): WorkerConfig {
    return {
      OUTBOX_WORKER_FALLBACK_BATCH_SIZE: 100,
      OUTBOX_WORKER_RECONNECT_INITIAL_MS: 50,
      OUTBOX_WORKER_RECONNECT_MAX_MS: 200,
      OUTBOX_WORKER_SWEEP_INTERVAL_MS: 300,
      OUTBOX_WORKER_SWEEP_MARGIN_MS: 200,
      OUTBOX_WORKER_WATCHDOG_INTERVAL_MS: 5_000,
      OUTBOX_WORKER_STALL_TIMEOUT_MS: 60_000,
      watchdog: { intervalMs: 5_000, stallTimeoutMs: 60_000 },
      kafka: {
        brokers,
        topic: this.topic,
        clientId: `${this.topic}-worker`,
        acks: 'all',
        topicPartitions: 1,
        replicationFactor: 1,
        producerRetries: 5,
        producerRetryBackoffMs: 100
      }
    };
  }
}
