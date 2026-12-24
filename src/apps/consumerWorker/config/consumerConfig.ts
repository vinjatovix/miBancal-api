import env from 'env-var';

import {
  CASCADE_GRACE_PERIOD_MS,
  type RetryConfig,
  type RetryLevelConfig
} from '../../../Contexts/shared/application/consumers/index.js';
import { createError } from '../../../shared/errors/index.js';
import { loadEnvFile } from '../../../shared/infrastructure/config/loadEnvFile.js';
import { readSessionDuration } from '../../../shared/infrastructure/config/sessionDuration.js';

// Seven days of topic retention plus up to seven more of an open segment, which
// Kafka does not delete.
const DEFAULT_TOPIC_RETENTION_SECONDS = 1209600;

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_DELAYS_MS = '5000,30000,300000';
const DEFAULT_RETRY_TOPIC_LABELS = '5s,30s,5m';
const DEFAULT_RETRY_CLIENT_ID = 'agro-domain-events-consumer-producer';

const DEFAULT_RECONCILIATION_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

const DEFAULT_ACCOUNT_ERASURE_INTERVAL_MS = 60 * 60 * 1000;

const splitCsv = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

const parseDelays = (raw: string): number[] =>
  splitCsv(raw).map((token) => {
    const delay = Number(token);
    if (!Number.isInteger(delay) || delay <= 0) {
      throw createError.internal(
        `CONSUMER_RETRY_DELAYS_MS must list positive integers, received "${token}"`
      );
    }
    return delay;
  });

const assertStrictlyAscending = (delays: readonly number[]): void => {
  for (let index = 1; index < delays.length; index += 1) {
    const previous = delays[index - 1] ?? 0;
    const current = delays[index] ?? 0;
    if (current <= previous) {
      throw createError.internal(
        `CONSUMER_RETRY_DELAYS_MS must be strictly ascending, received ${delays.join(',')}`
      );
    }
  }
};

// The reconciliation sweep must only take over beds the crop cascade gave up
// on, so the whole retry ladder has to run out within the sweep's grace period.
const assertLadderEndsWithinSweepGrace = (delays: readonly number[]): void => {
  const ladderMs = delays.reduce((total, delay) => total + delay, 0);
  if (ladderMs >= CASCADE_GRACE_PERIOD_MS) {
    throw createError.internal(
      `CONSUMER_RETRY_DELAYS_MS must add up to less than the ${CASCADE_GRACE_PERIOD_MS} ms reconciliation sweep grace period, received ${ladderMs} ms`
    );
  }
};

const buildRetryConfig = (mainTopic: string): RetryConfig => {
  const maxRetries = env
    .get('CONSUMER_MAX_RETRIES')
    .default(String(DEFAULT_MAX_RETRIES))
    .asIntPositive();

  const delays = parseDelays(
    env
      .get('CONSUMER_RETRY_DELAYS_MS')
      .default(DEFAULT_RETRY_DELAYS_MS)
      .asString()
  );
  const labels = splitCsv(
    env
      .get('CONSUMER_RETRY_TOPIC_LABELS')
      .default(DEFAULT_RETRY_TOPIC_LABELS)
      .asString()
  );

  if (delays.length !== maxRetries || labels.length !== maxRetries) {
    throw createError.internal(
      `CONSUMER_MAX_RETRIES (${maxRetries}) must match the number of retry delays (${delays.length}) and labels (${labels.length})`
    );
  }
  assertStrictlyAscending(delays);
  assertLadderEndsWithinSweepGrace(delays);

  const levels: RetryLevelConfig[] = labels.map((label, index) => ({
    label,
    topic: `${mainTopic}.retry.${label}`,
    delayMs: delays[index] ?? 0,
    attempt: index + 1
  }));

  return {
    maxRetries,
    levels,
    dlqTopic: env
      .get('CONSUMER_DLQ_TOPIC')
      .default(`${mainTopic}.dlq`)
      .asString(),
    clientId: env
      .get('CONSUMER_RETRY_CLIENT_ID')
      .default(DEFAULT_RETRY_CLIENT_ID)
      .asString(),
    topicPartitions: env
      .get('KAFKA_TOPIC_PARTITIONS')
      .default('6')
      .asIntPositive(),
    replicationFactor: env
      .get('KAFKA_TOPIC_REPLICATION_FACTOR')
      .default('1')
      .asIntPositive()
  };
};

const buildReconciliationConfig = (): { sweepIntervalMs: number } => {
  const sweepIntervalMs = env
    .get('CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS')
    .default(String(DEFAULT_RECONCILIATION_SWEEP_INTERVAL_MS))
    .asIntPositive();

  if (sweepIntervalMs === 0) {
    throw createError.internal(
      'CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS must be greater than zero'
    );
  }

  return { sweepIntervalMs };
};

const buildAccountErasureConfig = (): {
  intervalMs: number;
  sessionLifetimeMs: number;
} => {
  const intervalMs = env
    .get('CONSUMER_ACCOUNT_ERASURE_INTERVAL_MS')
    .default(String(DEFAULT_ACCOUNT_ERASURE_INTERVAL_MS))
    .asIntPositive();

  if (intervalMs === 0) {
    throw createError.internal(
      'CONSUMER_ACCOUNT_ERASURE_INTERVAL_MS must be greater than zero'
    );
  }

  return {
    intervalMs,
    sessionLifetimeMs: readSessionDuration().durationMs
  };
};

function loadConsumerConfig() {
  loadEnvFile();

  const brokers = env
    .get('KAFKA_BROKERS')
    .required()
    .asString()
    .split(',')
    .map((broker) => broker.trim())
    .filter((broker) => broker.length > 0);

  if (brokers.length === 0) {
    throw createError.internal(
      'KAFKA_BROKERS must contain at least one valid broker'
    );
  }

  const topic = env.get('KAFKA_TOPIC').default('agro.domain.events').asString();

  // Derived from the topic so workers on different topics never share a group
  // on the same broker: KafkaJS members subscribed to different topics starve
  // each other. The default topic still yields agro-domain-events-consumer.
  const consumerGroupId = env
    .get('KAFKA_CONSUMER_GROUP_ID')
    .default(`${topic.replaceAll('.', '-')}-consumer`)
    .asString();

  // Not KAFKA_CLIENT_ID: the outbox worker reads that one, and both workers
  // load the same env file, which overrides the process environment.
  const clientId = env
    .get('KAFKA_CONSUMER_CLIENT_ID')
    .default('agro-domain-events-consumer')
    .asString();

  // Declared, not applied: the broker owns the topic's retention. The worker
  // checks the processed-event claims outlive it once Mongo is reachable.
  const topicRetentionSeconds = env
    .get('KAFKA_TOPIC_RETENTION_SECONDS')
    .default(String(DEFAULT_TOPIC_RETENTION_SECONDS))
    .asIntPositive();

  const retry = buildRetryConfig(topic);

  const reconciliation = buildReconciliationConfig();

  const accountErasure = buildAccountErasureConfig();

  return {
    kafka: {
      brokers,
      topic,
      consumerGroupId,
      clientId
    },
    topicRetentionSeconds,
    retry,
    reconciliation,
    accountErasure
  };
}

export type ConsumerConfig = ReturnType<typeof loadConsumerConfig>;

let cachedConsumerConfig: ConsumerConfig | undefined;

export const getConsumerConfig = (): ConsumerConfig => {
  cachedConsumerConfig ??= loadConsumerConfig();
  return cachedConsumerConfig;
};

export const resetConsumerConfigCache = (): void => {
  cachedConsumerConfig = undefined;
};
