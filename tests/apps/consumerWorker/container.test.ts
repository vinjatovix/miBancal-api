import type { MongoClient } from 'mongodb';

import { createConsumerContainer } from '../../../src/apps/consumerWorker/container.js';
import { RemoveCropsOnBedDeletedConsumer } from '../../../src/Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import { OrphanedCropSweeper } from '../../../src/Contexts/Agro/PlantInstances/application/services/OrphanedCropSweeper.js';
import { MongoOrphanedCropReader } from '../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoOrphanedCropReader.js';
import { MongoPlantInstanceRepository } from '../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { PlantLikesCounterConsumer } from '../../../src/Contexts/Agro/Plants/application/consumers/PlantLikesCounterConsumer.js';
import { MongoPlantLikesCounterRepository } from '../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import { MongoPlantRepository } from '../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import { MongoReminderRepository } from '../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import {
  ConsumerDispatcher,
  DelayGate,
  FailureClassifier,
  RetryContext,
  RetryPolicy,
  RetryRouter
} from '../../../src/Contexts/shared/application/consumers/index.js';
import { KafkaMessagePublisher } from '../../../src/Contexts/shared/infrastructure/consumers/index.js';
import { MongoProcessedEventsRepository } from '../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';

describe('createConsumerContainer', () => {
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  const collection = jest.fn().mockReturnValue({});
  const db = { collection } as unknown as Parameters<
    typeof createConsumerContainer
  >[0]['db'];
  const client = {
    db: jest.fn().mockReturnValue(db)
  } as unknown as MongoClient;

  const consumerConfig = {
    kafka: {
      brokers: ['localhost:9092'],
      topic: 'agro.domain.events',
      consumerGroupId: 'test-group',
      clientId: 'test-client'
    },
    topicRetentionSeconds: 604800,
    retry: {
      maxRetries: 3,
      levels: [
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
      ],
      dlqTopic: 'agro.domain.events.dlq',
      clientId: 'agro-domain-events-consumer-producer',
      topicPartitions: 6,
      replicationFactor: 1
    },
    reconciliation: {
      sweepIntervalMs: 300000
    }
  };

  it('registers and resolves all expected services in the cradle', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(container.resolve('db')).toBe(db);
    expect(container.resolve('DBClient')).toBe(client);
    expect(container.resolve('logger')).toBe(logger);
    expect(container.resolve('consumerConfig')).toBe(consumerConfig);
    expect(container.resolve('kafka')).toBeDefined();
    expect(container.resolve('kafkaConsumer')).toBeDefined();
    expect(container.resolve('processedEventsRepository')).toBeInstanceOf(
      MongoProcessedEventsRepository
    );
    expect(container.resolve('plantLikesCounterRepository')).toBeInstanceOf(
      MongoPlantLikesCounterRepository
    );
    expect(container.resolve('plantRepository')).toBeInstanceOf(
      MongoPlantRepository
    );
    expect(container.resolve('unitOfWork')).toBeInstanceOf(MongoUnitOfWork);
    expect(container.resolve('plantLikesCounterConsumer')).toBeInstanceOf(
      PlantLikesCounterConsumer
    );
    expect(container.resolve('consumerDispatcher')).toBeInstanceOf(
      ConsumerDispatcher
    );
  });

  it('registers the bed deletion crop cascade and its reconciliation sweep with their reader and repository', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(container.resolve('orphanedCropReader')).toBeInstanceOf(
      MongoOrphanedCropReader
    );
    expect(container.hasRegistration('bedRepository')).toBe(false);
    expect(container.resolve('plantInstanceRepository')).toBeInstanceOf(
      MongoPlantInstanceRepository
    );
    expect(container.resolve('removeCropsOnBedDeletedConsumer')).toBeInstanceOf(
      RemoveCropsOnBedDeletedConsumer
    );
    expect(container.resolve('orphanedCropSweeper')).toBeInstanceOf(
      OrphanedCropSweeper
    );
  });

  it('wires the crop cascade consumer into the resolved consumerDispatcher for bed deletions', async () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    const cropCascadeConsumer =
      container.resolve<RemoveCropsOnBedDeletedConsumer>(
        'removeCropsOnBedDeletedConsumer'
      );
    const handleSpy = jest
      .spyOn(cropCascadeConsumer, 'handle')
      .mockResolvedValue(undefined);

    await container.resolve<ConsumerDispatcher>('consumerDispatcher').dispatch({
      eventId: '019318a0-0000-7000-8000-000000000000',
      eventName: 'bed.deleted',
      aggregateId: '00000000-0000-4000-8000-000000000000',
      occurredAt: new Date().toISOString(),
      payload: {}
    });

    expect(handleSpy).toHaveBeenCalledTimes(1);
    expect(handleSpy).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'bed.deleted' })
    );
  });

  it('registers the crop removal reminder dismissal with its repository and clock', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(container.resolve('reminderRepository')).toBeInstanceOf(
      MongoReminderRepository
    );
    expect(container.resolve('clock')()).toBeInstanceOf(Date);
    expect(
      container.resolve('dismissRemindersOnCropRemovedConsumer')
    ).toBeInstanceOf(DismissRemindersOnCropRemovedConsumer);
  });

  it('wires the reminder dismissal consumer into the resolved consumerDispatcher for crop removals', async () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    const reminderDismissalConsumer =
      container.resolve<DismissRemindersOnCropRemovedConsumer>(
        'dismissRemindersOnCropRemovedConsumer'
      );
    const handleSpy = jest
      .spyOn(reminderDismissalConsumer, 'handle')
      .mockResolvedValue(undefined);

    await container.resolve<ConsumerDispatcher>('consumerDispatcher').dispatch({
      eventId: '019318a0-0000-7000-8000-000000000001',
      eventName: 'plant-instance.removed',
      aggregateId: '00000000-0000-4000-8000-000000000001',
      occurredAt: new Date().toISOString(),
      payload: {}
    });

    expect(handleSpy).toHaveBeenCalledTimes(1);
    expect(handleSpy).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.removed' })
    );
  });

  it('registers and resolves the retry/DLQ routing components', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(container.resolve('retry')).toBe(consumerConfig.retry);
    expect(container.resolve('retryKafka')).toBeDefined();
    expect(container.resolve('kafkaRetryProducer')).toBeDefined();
    expect(container.resolve('kafkaRetryAdmin')).toBeDefined();
    expect(container.resolve('messagePublisher')).toBeInstanceOf(
      KafkaMessagePublisher
    );
    expect(container.resolve('retryPolicy')).toBeInstanceOf(RetryPolicy);
    expect(container.resolve('failureClassifier')).toBeInstanceOf(
      FailureClassifier
    );
    expect(container.resolve('retryContext')).toBeInstanceOf(RetryContext);
    expect(container.resolve('delayGate')).toBeInstanceOf(DelayGate);
    expect(container.resolve('retryRouter')).toBeInstanceOf(RetryRouter);
  });

  it('wires plantLikesCounterConsumer into the resolved consumerDispatcher', async () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    const plantLikesCounterConsumer =
      container.resolve<PlantLikesCounterConsumer>('plantLikesCounterConsumer');
    const handleSpy = jest
      .spyOn(plantLikesCounterConsumer, 'handle')
      .mockResolvedValue(undefined);

    const dispatcher =
      container.resolve<ConsumerDispatcher>('consumerDispatcher');
    await dispatcher.dispatch({
      eventId: '019318a0-0000-7000-8000-000000000000',
      eventName: 'plant.liked',
      aggregateId: '00000000-0000-4000-8000-000000000000',
      occurredAt: new Date().toISOString(),
      payload: {}
    });

    expect(handleSpy).toHaveBeenCalledTimes(1);
    expect(handleSpy).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant.liked' })
    );
  });
});
