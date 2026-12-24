import kafkajs from 'kafkajs';

import {
  type ConnectableEventForwarder,
  derivePartitionKey,
  EventRefusedError,
  type OutboxRecord
} from '../../application/outbox/index.js';
import type { AppLogger } from '../../plugins/logger.plugin.js';
import { messagingSpan } from '../telemetry/messagingSpan.js';
import { runInSpan } from '../telemetry/runInSpan.js';
import {
  extractTraceContext,
  toTraceHeaders
} from '../telemetry/traceContext.js';

// Node cannot see the error classes of this CommonJS package as named exports.
const { KafkaJSConnectionError } = kafkajs;

export type KafkaMessage = {
  key: string;
  value: string;
  headers?: Record<string, string>;
};

export type KafkaProducerRecord = {
  topic: string;
  acks: number;
  messages: KafkaMessage[];
};

export type KafkaProducerLike = {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(record: KafkaProducerRecord): Promise<unknown>;
};

export type KafkaAdminLike = {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  listTopics(): Promise<string[]>;
  createTopics(options: {
    topics: {
      topic: string;
      numPartitions: number;
      replicationFactor: number;
    }[];
  }): Promise<boolean>;
  fetchTopicMetadata(options: { topics: string[] }): Promise<unknown>;
};

export type KafkaForwarderConfig = {
  topic: string;
  acks: string;
  topicPartitions: number;
  replicationFactor: number;
};

export type KafkaEventBusAdapterDependencies = {
  kafkaProducer: KafkaProducerLike;
  kafkaAdmin: KafkaAdminLike;
  kafkaConfig: KafkaForwarderConfig;
  logger: AppLogger;
};

type MessageValue = {
  eventId: string;
  eventName: string;
  aggregateId: string;
  occurredAt: Date;
  payload: object;
  causationId?: string;
};

// The broker answered these about the message itself, so no other event is
// affected.
const REFUSED_MESSAGE_TYPES: ReadonlySet<unknown> = new Set([
  'MESSAGE_TOO_LARGE',
  'RECORD_LIST_TOO_LARGE',
  'INVALID_RECORD',
  'INVALID_TIMESTAMP'
]);

const withCauses = (error: unknown): Error[] => {
  const chain: Error[] = [];
  let current = error;
  while (current instanceof Error && !chain.includes(current)) {
    chain.push(current);
    current = current.cause;
  }

  return chain;
};

const describesTheMessage = (error: Error): boolean =>
  'type' in error && REFUSED_MESSAGE_TYPES.has(error.type);

const isConnectionFailure = (error: Error): boolean =>
  error instanceof KafkaJSConnectionError;

const resolveAcks = (acks: string): number => {
  if (acks === '0') {
    return 0;
  }
  if (acks === '1') {
    return 1;
  }
  return -1;
};

export class KafkaEventBusAdapter implements ConnectableEventForwarder {
  private readonly producer: KafkaProducerLike;
  private readonly admin: KafkaAdminLike;
  private readonly logger: AppLogger;
  private readonly topic: string;
  private readonly topicPartitions: number;
  private readonly replicationFactor: number;
  private readonly acks: number;
  private brokerCheck: Promise<boolean> | undefined;

  constructor({
    kafkaProducer,
    kafkaAdmin,
    kafkaConfig,
    logger
  }: KafkaEventBusAdapterDependencies) {
    this.producer = kafkaProducer;
    this.admin = kafkaAdmin;
    this.logger = logger;
    this.topic = kafkaConfig.topic;
    this.topicPartitions = kafkaConfig.topicPartitions;
    this.replicationFactor = kafkaConfig.replicationFactor;
    this.acks = resolveAcks(kafkaConfig.acks);
  }

  public async connect(): Promise<void> {
    await this.producer.connect();
    await this.ensureTopic();
  }

  public async disconnect(): Promise<void> {
    await this.producer.disconnect();
  }

  public async forward(record: OutboxRecord): Promise<void> {
    const span = messagingSpan('send', this.topic, {
      'messaging.message.id': record.eventId,
      'agro.event.name': record.eventName
    });

    await runInSpan(
      { ...span, parent: extractTraceContext(record.traceContext) },
      async () => {
        const message = this.buildMessage(record);
        try {
          await this.producer.send({
            topic: this.topic,
            acks: this.acks,
            messages: [message]
          });
        } catch (error) {
          throw (await this.refuses(error))
            ? new EventRefusedError(record.eventId, error)
            : error;
        }
      }
    );
  }

  private buildMessage(record: OutboxRecord): KafkaMessage {
    try {
      return {
        key: derivePartitionKey(record),
        value: JSON.stringify(this.toMessageValue(record)),
        headers: toTraceHeaders()
      };
    } catch (error) {
      throw new EventRefusedError(record.eventId, error);
    }
  }

  private async refuses(error: unknown): Promise<boolean> {
    const chain = withCauses(error);
    if (chain.some(describesTheMessage)) return true;
    if (chain.some(isConnectionFailure)) return false;

    return this.brokerAnswers();
  }

  private brokerAnswers(): Promise<boolean> {
    this.brokerCheck ??= this.requestTopicMetadata().finally(() => {
      this.brokerCheck = undefined;
    });

    return this.brokerCheck;
  }

  private async requestTopicMetadata(): Promise<boolean> {
    try {
      await this.admin.connect();
      await this.admin.fetchTopicMetadata({ topics: [this.topic] });
      return true;
    } catch {
      return false;
    } finally {
      await this.admin.disconnect().catch(() => undefined);
    }
  }

  private toMessageValue(record: OutboxRecord): MessageValue {
    return {
      eventId: record.eventId,
      eventName: record.eventName,
      aggregateId: record.aggregateId,
      occurredAt: record.occurredAt,
      payload: record.payload,
      ...(record.causationId !== undefined
        ? { causationId: record.causationId }
        : {})
    };
  }

  private async ensureTopic(): Promise<void> {
    try {
      await this.admin.connect();
      if (await this.topicExists()) {
        this.logger.info('Kafka topic already present', { topic: this.topic });
        return;
      }
      await this.admin.createTopics({
        topics: [
          {
            topic: this.topic,
            numPartitions: this.topicPartitions,
            replicationFactor: this.replicationFactor
          }
        ]
      });
      this.logger.info('Kafka topic created', {
        topic: this.topic,
        partitions: this.topicPartitions,
        replicationFactor: this.replicationFactor
      });
    } catch (error) {
      // A managed broker may deny topic administration to the app credential and
      // provision the topic out-of-band; ensure is therefore best-effort and must
      // never block startup — a still-missing topic surfaces as a retryable
      // forward() failure (record stays pending, at-least-once preserved).
      this.logger.warn(
        'Kafka topic ensure skipped; relying on external provisioning',
        error,
        { topic: this.topic }
      );
    } finally {
      await this.admin.disconnect().catch(() => undefined);
    }
  }

  private async topicExists(): Promise<boolean> {
    const topics = await this.admin.listTopics();
    return topics.includes(this.topic);
  }
}
