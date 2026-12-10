jest.mock(
  '../../../../src/shared/infrastructure/config/loadEnvFile.js',
  () => ({
    loadEnvFile: jest.fn()
  })
);

import {
  getConsumerConfig,
  resetConsumerConfigCache
} from '../../../../src/apps/consumerWorker/config/consumerConfig.js';
import { CASCADE_GRACE_PERIOD_MS } from '../../../../src/Contexts/Agro/PlantInstances/application/services/OrphanedCropSweeper.js';

const CONSUMER_KEYS = [
  'KAFKA_BROKERS',
  'KAFKA_TOPIC',
  'KAFKA_CONSUMER_GROUP_ID',
  'KAFKA_CONSUMER_CLIENT_ID',
  'KAFKA_CLIENT_ID',
  'KAFKA_TOPIC_RETENTION_SECONDS',
  'CONSUMER_MAX_RETRIES',
  'CONSUMER_RETRY_DELAYS_MS',
  'CONSUMER_RETRY_TOPIC_LABELS',
  'CONSUMER_DLQ_TOPIC',
  'CONSUMER_RETRY_CLIENT_ID',
  'KAFKA_TOPIC_PARTITIONS',
  'KAFKA_TOPIC_REPLICATION_FACTOR',
  'CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS',
  'CONSUMER_ACCOUNT_ERASURE_INTERVAL_MS',
  'JWT_DEFAULT_DURATION'
] as const;

const snapshot = new Map<string, string | undefined>();

const clearConsumerEnv = (): void => {
  for (const key of CONSUMER_KEYS) {
    delete process.env[key];
  }
};

beforeEach(() => {
  for (const key of CONSUMER_KEYS) {
    snapshot.set(key, process.env[key]);
  }
  resetConsumerConfigCache();
});

afterEach(() => {
  for (const key of CONSUMER_KEYS) {
    const value = snapshot.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  resetConsumerConfigCache();
});

describe('consumerConfig', () => {
  it('parses brokers and applies defaults', () => {
    clearConsumerEnv();
    process.env.KAFKA_BROKERS = 'broker-1:9092, broker-2:9092';

    const config = getConsumerConfig();

    expect(config.kafka.brokers).toEqual(['broker-1:9092', 'broker-2:9092']);
    expect(config.kafka.topic).toBe('agro.domain.events');
    expect(config.kafka.consumerGroupId).toBe('agro-domain-events-consumer');
    expect(config.kafka.clientId).toBe('agro-domain-events-consumer');
    expect(config.topicRetentionSeconds).toBe(604800);
  });

  it('honours explicit overrides', () => {
    clearConsumerEnv();
    process.env.KAFKA_BROKERS = 'custom-broker:9092';
    process.env.KAFKA_TOPIC = 'custom.events';
    process.env.KAFKA_CONSUMER_GROUP_ID = 'custom-group';
    process.env.KAFKA_CONSUMER_CLIENT_ID = 'custom-client';
    process.env.KAFKA_TOPIC_RETENTION_SECONDS = '1209600';

    const config = getConsumerConfig();

    expect(config).toMatchObject({
      kafka: {
        brokers: ['custom-broker:9092'],
        topic: 'custom.events',
        consumerGroupId: 'custom-group',
        clientId: 'custom-client'
      },
      topicRetentionSeconds: 1209600
    });
  });

  it('derives the default consumer group from the topic', () => {
    clearConsumerEnv();
    process.env.KAFKA_BROKERS = 'localhost:9092';
    process.env.KAFKA_TOPIC = 'agro.domain.events.test';

    expect(getConsumerConfig().kafka.consumerGroupId).toBe(
      'agro-domain-events-test-consumer'
    );
  });

  it('keeps its own client id when the shared env file names the outbox worker', () => {
    clearConsumerEnv();
    process.env.KAFKA_BROKERS = 'localhost:9092';
    process.env.KAFKA_CLIENT_ID = 'agro-outbox-worker';

    expect(getConsumerConfig().kafka.clientId).toBe(
      'agro-domain-events-consumer'
    );
  });

  it('throws an error when KAFKA_BROKERS is missing', () => {
    clearConsumerEnv();

    expect(() => getConsumerConfig()).toThrow(/KAFKA_BROKERS/);
  });

  it('throws an error when KAFKA_BROKERS contains only whitespace or delimiters', () => {
    clearConsumerEnv();
    process.env.KAFKA_BROKERS = '   ,   ';

    expect(() => getConsumerConfig()).toThrow(
      'KAFKA_BROKERS must contain at least one valid broker'
    );
  });

  describe('retry/DLQ slice', () => {
    it('applies the documented retry defaults when unset', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';

      const { retry } = getConsumerConfig();

      expect(retry.maxRetries).toBe(3);
      expect(retry.dlqTopic).toBe('agro.domain.events.dlq');
      expect(retry.clientId).toBe('agro-domain-events-consumer-producer');
      expect(retry.levels).toEqual([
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
      ]);
    });

    it('honours retry env overrides and derives topics from KAFKA_TOPIC', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';
      process.env.KAFKA_TOPIC = 'custom.events';
      process.env.CONSUMER_MAX_RETRIES = '2';
      process.env.CONSUMER_RETRY_DELAYS_MS = '1000,2000';
      process.env.CONSUMER_RETRY_TOPIC_LABELS = '1s,2s';
      process.env.CONSUMER_DLQ_TOPIC = 'custom.events.dead';
      process.env.CONSUMER_RETRY_CLIENT_ID = 'custom-producer';

      const { retry } = getConsumerConfig();

      expect(retry.maxRetries).toBe(2);
      expect(retry.dlqTopic).toBe('custom.events.dead');
      expect(retry.clientId).toBe('custom-producer');
      expect(retry.levels.map((level) => level.topic)).toEqual([
        'custom.events.retry.1s',
        'custom.events.retry.2s'
      ]);
    });

    it('rejects a delay/label count that does not match maxRetries', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';
      process.env.CONSUMER_MAX_RETRIES = '3';
      process.env.CONSUMER_RETRY_DELAYS_MS = '1000,2000';
      process.env.CONSUMER_RETRY_TOPIC_LABELS = '1s,2s';

      expect(() => getConsumerConfig()).toThrow(
        /must match the number of retry/
      );
    });

    it('rejects non-ascending retry delays', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';
      process.env.CONSUMER_MAX_RETRIES = '3';
      process.env.CONSUMER_RETRY_DELAYS_MS = '5000,5000,300000';
      process.env.CONSUMER_RETRY_TOPIC_LABELS = '5s,5s2,5m';

      expect(() => getConsumerConfig()).toThrow(/strictly ascending/);
    });

    it('rejects non-positive retry delays', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';
      process.env.CONSUMER_MAX_RETRIES = '3';
      process.env.CONSUMER_RETRY_DELAYS_MS = '0,30000,300000';
      process.env.CONSUMER_RETRY_TOPIC_LABELS = '5s,30s,5m';

      expect(() => getConsumerConfig()).toThrow(/positive integers/);
    });

    describe('against the reconciliation sweep grace period', () => {
      const useRetryLadderLasting = (ladderMs: number): void => {
        clearConsumerEnv();
        process.env.KAFKA_BROKERS = 'localhost:9092';
        process.env.CONSUMER_MAX_RETRIES = '3';
        process.env.CONSUMER_RETRY_DELAYS_MS = `1000,2000,${ladderMs - 3000}`;
        process.env.CONSUMER_RETRY_TOPIC_LABELS = '1s,2s,last';
      };

      it('rejects a retry ladder that lasts as long as the grace period, so the sweep would race its last retry', () => {
        useRetryLadderLasting(CASCADE_GRACE_PERIOD_MS);

        expect(() => getConsumerConfig()).toThrow(
          `CONSUMER_RETRY_DELAYS_MS must add up to less than the ${CASCADE_GRACE_PERIOD_MS} ms reconciliation sweep grace period, received ${CASCADE_GRACE_PERIOD_MS} ms`
        );
      });

      it('accepts a retry ladder that runs out just before the grace period', () => {
        useRetryLadderLasting(CASCADE_GRACE_PERIOD_MS - 1);

        expect(
          getConsumerConfig().retry.levels.map(({ delayMs }) => delayMs)
        ).toEqual([1000, 2000, CASCADE_GRACE_PERIOD_MS - 3001]);
      });
    });
  });

  describe('reconciliation sweep slice', () => {
    it('sweeps every five minutes by default', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';

      expect(getConsumerConfig().reconciliation).toEqual({
        sweepIntervalMs: 300000
      });
    });

    it('honours an explicit sweep interval', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';
      process.env.CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS = '60000';

      expect(getConsumerConfig().reconciliation.sweepIntervalMs).toBe(60000);
    });

    it.each(['0', '-1', 'often'])(
      'rejects a sweep interval of %s',
      (interval) => {
        clearConsumerEnv();
        process.env.KAFKA_BROKERS = 'localhost:9092';
        process.env.CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS = interval;

        expect(() => getConsumerConfig()).toThrow(
          /CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS/
        );
      }
    );
  });

  describe('account erasure slice', () => {
    it('erases every hour after a two-hour session lifetime by default', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';

      expect(getConsumerConfig().accountErasure).toEqual({
        intervalMs: 3_600_000,
        sessionLifetimeMs: 7_200_000
      });
    });

    it('honours an explicit interval and session lifetime', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';
      process.env.CONSUMER_ACCOUNT_ERASURE_INTERVAL_MS = '60000';
      process.env.JWT_DEFAULT_DURATION = '15m';

      expect(getConsumerConfig().accountErasure).toEqual({
        intervalMs: 60_000,
        sessionLifetimeMs: 900_000
      });
    });

    it.each(['0', '-1', 'hourly'])(
      'rejects an erasure interval of %s',
      (interval) => {
        clearConsumerEnv();
        process.env.KAFKA_BROKERS = 'localhost:9092';
        process.env.CONSUMER_ACCOUNT_ERASURE_INTERVAL_MS = interval;

        expect(() => getConsumerConfig()).toThrow(
          /CONSUMER_ACCOUNT_ERASURE_INTERVAL_MS/
        );
      }
    );

    it('rejects a session lifetime it could read differently from the API', () => {
      clearConsumerEnv();
      process.env.KAFKA_BROKERS = 'localhost:9092';
      process.env.JWT_DEFAULT_DURATION = '2 hours';

      expect(() => getConsumerConfig()).toThrow(/JWT_DEFAULT_DURATION/);
    });
  });
});
