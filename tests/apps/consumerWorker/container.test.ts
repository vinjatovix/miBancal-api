import { metrics } from '@opentelemetry/api';
import type { Kafka } from 'kafkajs';
import type { MongoClient } from 'mongodb';

import { createConsumerContainer } from '../../../src/apps/consumerWorker/container.js';
import { ReconciliationSweeps } from '../../../src/apps/consumerWorker/ReconciliationSweeps.js';
import { MongoBedRepository } from '../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { MongoCultivationLogEntryRepository } from '../../../src/Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { MongoGreenhouseRepository } from '../../../src/Contexts/Agro/Greenhouses/infrastructure/persistence/MongoGreenhouseRepository.js';
import { DeleteContentsOnLocationDeletedConsumer } from '../../../src/Contexts/Agro/Locations/application/consumers/DeleteContentsOnLocationDeletedConsumer.js';
import { DeletedLocationSweeper } from '../../../src/Contexts/Agro/Locations/application/services/DeletedLocationSweeper.js';
import { LocationContentsCascade } from '../../../src/Contexts/Agro/Locations/application/services/LocationContentsCascade.js';
import { MongoDeletedLocationReader } from '../../../src/Contexts/Agro/Locations/infrastructure/persistence/MongoDeletedLocationReader.js';
import { RemoveCropsOnBedDeletedConsumer } from '../../../src/Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import { OrphanedCropSweeper } from '../../../src/Contexts/Agro/PlantInstances/application/services/OrphanedCropSweeper.js';
import { MongoOrphanedCropReader } from '../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoOrphanedCropReader.js';
import { MongoPlantInstanceRepository } from '../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { MongoPlantLikeRepository } from '../../../src/Contexts/Agro/PlantLikes/infrastructure/persistence/MongoPlantLikeRepository.js';
import { PlantLikesCounterConsumer } from '../../../src/Contexts/Agro/Plants/application/consumers/PlantLikesCounterConsumer.js';
import { MongoPlantLikesCounterRepository } from '../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import { MongoPlantRepository } from '../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { AlignRemindersOnCropTransplantedConsumer } from '../../../src/Contexts/Agro/Reminders/application/consumers/AlignRemindersOnCropTransplantedConsumer.js';
import { DismissRemindersOnBedDeletedConsumer } from '../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import { DismissRemindersOnBedEmptiedConsumer } from '../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../../src/Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import { UpdateRemindersOnWorkLoggedConsumer } from '../../../src/Contexts/Agro/Reminders/application/consumers/UpdateRemindersOnWorkLoggedConsumer.js';
import { LoggedWorkLedger } from '../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { LoggedWorkSettlement } from '../../../src/Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../../src/Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import { MongoReminderRepository } from '../../../src/Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { MongoAuthRepository } from '../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { EraseDueAccounts } from '../../../src/Contexts/PersonalData/application/index.js';
import {
  MongoAuthorEraser,
  MongoOwnedRecordsEraser
} from '../../../src/Contexts/PersonalData/infrastructure/index.js';
import {
  ConsumerDispatcher,
  ConsumerDispatchFailure,
  DelayGate,
  type DomainEventConsumer,
  FailureClassifier,
  RetryContext,
  RetryPolicy,
  RetryRouter
} from '../../../src/Contexts/shared/application/consumers/index.js';
import { KafkaMessagePublisher } from '../../../src/Contexts/shared/infrastructure/consumers/index.js';
import { MongoOutboxRepository } from '../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxRepository.js';
import { MongoProcessedEventsRepository } from '../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';
import { fakeLogger } from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import {
  buildInMemoryMeter,
  type CollectedValuePoint,
  type InMemoryMeter,
  isHistogramPoint
} from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/inMemoryMetrics.js';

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
    topicRetentionSeconds: 1209600,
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
    },
    accountErasure: {
      intervalMs: 3_600_000,
      sessionLifetimeMs: 5_400_000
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
    expect(container.resolve('plantLikeRepository')).toBeInstanceOf(
      MongoPlantLikeRepository
    );
    expect(container.resolve('plantRepository')).toBeInstanceOf(
      MongoPlantRepository
    );
    expect(container.resolve('greenhouseRepository')).toBeInstanceOf(
      MongoGreenhouseRepository
    );
    expect(container.resolve('outboxRepository')).toBeInstanceOf(
      MongoOutboxRepository
    );
    expect(container.resolve('unitOfWork')).toBeInstanceOf(MongoUnitOfWork);
    expect(container.resolve('plantLikesCounterConsumer')).toBeInstanceOf(
      PlantLikesCounterConsumer
    );
    expect(container.resolve('locationContentsCascade')).toBeInstanceOf(
      LocationContentsCascade
    );
    expect(
      container.resolve('deleteContentsOnLocationDeletedConsumer')
    ).toBeInstanceOf(DeleteContentsOnLocationDeletedConsumer);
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
    expect(container.resolve('plantInstanceRepository')).toBeInstanceOf(
      MongoPlantInstanceRepository
    );
    expect(container.resolve('removeCropsOnBedDeletedConsumer')).toBeInstanceOf(
      RemoveCropsOnBedDeletedConsumer
    );
    expect(container.resolve('orphanedCropSweeper')).toBeInstanceOf(
      OrphanedCropSweeper
    );
    expect(container.resolve('deletedLocationReader')).toBeInstanceOf(
      MongoDeletedLocationReader
    );
    expect(container.resolve('deletedLocationSweeper')).toBeInstanceOf(
      DeletedLocationSweeper
    );
    expect(container.resolve('reconciliationSweeps')).toBeInstanceOf(
      ReconciliationSweeps
    );
  });

  it('registers the account erasure with the accounts, the held records, the author names and the configured session lifetime', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(container.resolve('authRepository')).toBeInstanceOf(
      MongoAuthRepository
    );
    expect(container.resolve('ownedRecordsEraser')).toBeInstanceOf(
      MongoOwnedRecordsEraser
    );
    expect(container.resolve('authorEraser')).toBeInstanceOf(MongoAuthorEraser);
    expect(container.resolve('sessionLifetimeMs')).toBe(
      consumerConfig.accountErasure.sessionLifetimeMs
    );
    expect(container.resolve('eraseDueAccounts')).toBeInstanceOf(
      EraseDueAccounts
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
    expect(
      container.resolve('alignRemindersOnCropTransplantedConsumer')
    ).toBeInstanceOf(AlignRemindersOnCropTransplantedConsumer);
  });

  it('routes plant-instance.removed to both crop and bed emptying reminder dismissal consumers', async () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    const cropRemovedConsumer = container.resolve<DomainEventConsumer>(
      'dismissRemindersOnCropRemovedConsumer'
    );
    const bedEmptiedConsumer = container.resolve<DomainEventConsumer>(
      'dismissRemindersOnBedEmptiedConsumer'
    );
    const cropSpy = jest
      .spyOn(cropRemovedConsumer, 'handle')
      .mockResolvedValue(undefined);
    const bedSpy = jest
      .spyOn(bedEmptiedConsumer, 'handle')
      .mockResolvedValue(undefined);

    await container.resolve<ConsumerDispatcher>('consumerDispatcher').dispatch({
      eventId: '019318a0-0000-7000-8000-000000000001',
      eventName: 'plant-instance.removed',
      aggregateId: '00000000-0000-4000-8000-000000000001',
      occurredAt: new Date().toISOString(),
      payload: {}
    });

    expect(cropSpy).toHaveBeenCalledTimes(1);
    expect(cropSpy).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.removed' })
    );
    expect(bedSpy).toHaveBeenCalledTimes(1);
    expect(bedSpy).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.removed' })
    );
  });

  it('routes plant-instance.transplanted to bed emptying reminder dismissal and to reminder alignment, and not to crop removal', async () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    const cropRemovedConsumer = container.resolve<DomainEventConsumer>(
      'dismissRemindersOnCropRemovedConsumer'
    );
    const bedEmptiedConsumer = container.resolve<DomainEventConsumer>(
      'dismissRemindersOnBedEmptiedConsumer'
    );
    const alignmentConsumer = container.resolve<DomainEventConsumer>(
      'alignRemindersOnCropTransplantedConsumer'
    );
    const alignmentSpy = jest
      .spyOn(alignmentConsumer, 'handle')
      .mockResolvedValue(undefined);
    const cropSpy = jest
      .spyOn(cropRemovedConsumer, 'handle')
      .mockResolvedValue(undefined);
    const bedSpy = jest
      .spyOn(bedEmptiedConsumer, 'handle')
      .mockResolvedValue(undefined);

    await container.resolve<ConsumerDispatcher>('consumerDispatcher').dispatch({
      eventId: '019318a0-0000-7000-8000-000000000001',
      eventName: 'plant-instance.transplanted',
      aggregateId: '00000000-0000-4000-8000-000000000001',
      occurredAt: new Date().toISOString(),
      payload: {}
    });

    expect(bedSpy).toHaveBeenCalledTimes(1);
    expect(bedSpy).toHaveBeenCalledWith(
      expect.objectContaining({ eventName: 'plant-instance.transplanted' })
    );
    expect(alignmentSpy).toHaveBeenCalledTimes(1);
    expect(cropSpy).not.toHaveBeenCalled();
  });

  it('registers the bed emptying reminder dismissal with the bed repository', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(container.resolve('bedRepository')).toBeInstanceOf(
      MongoBedRepository
    );
    expect(
      container.resolve('dismissRemindersOnBedEmptiedConsumer')
    ).toBeInstanceOf(DismissRemindersOnBedEmptiedConsumer);
  });

  it('registers the bed deletion reminder dismissal', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(
      container.resolve('dismissRemindersOnBedDeletedConsumer')
    ).toBeInstanceOf(DismissRemindersOnBedDeletedConsumer);
  });

  it('registers the reminder update on logged work with the log and its services', () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    expect(container.resolve('cultivationLogEntryRepository')).toBeInstanceOf(
      MongoCultivationLogEntryRepository
    );
    expect(container.resolve('loggedWorkReader')).toBeInstanceOf(
      LoggedWorkReader
    );
    expect(container.resolve('loggedWorkLedger')).toBeInstanceOf(
      LoggedWorkLedger
    );
    expect(container.resolve('nextWateringPlanner')).toBeInstanceOf(
      NextWateringPlanner
    );
    expect(container.resolve('loggedWorkSettlement')).toBeInstanceOf(
      LoggedWorkSettlement
    );
    expect(
      container.resolve('updateRemindersOnWorkLoggedConsumer')
    ).toBeInstanceOf(UpdateRemindersOnWorkLoggedConsumer);
  });

  it('wires both bed deletion consumers into the resolved consumerDispatcher', async () => {
    const container = createConsumerContainer({
      db,
      client,
      logger,
      consumerConfig
    });

    const handlers = [
      container.resolve<RemoveCropsOnBedDeletedConsumer>(
        'removeCropsOnBedDeletedConsumer'
      ),
      container.resolve<DismissRemindersOnBedDeletedConsumer>(
        'dismissRemindersOnBedDeletedConsumer'
      )
    ].map((consumer) =>
      jest.spyOn(consumer, 'handle').mockResolvedValue(undefined)
    );

    await container.resolve<ConsumerDispatcher>('consumerDispatcher').dispatch({
      eventId: '019318a0-0000-7000-8000-000000000002',
      eventName: 'bed.deleted',
      aggregateId: '00000000-0000-4000-8000-000000000002',
      occurredAt: new Date().toISOString(),
      payload: {}
    });

    for (const handle of handlers) {
      expect(handle).toHaveBeenCalledTimes(1);
      expect(handle).toHaveBeenCalledWith(
        expect.objectContaining({ eventName: 'bed.deleted' })
      );
    }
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

  it.each(['kafka', 'retryKafka'])(
    'routes what the %s client logs through the process logger',
    (name) => {
      const processLogger = fakeLogger();
      const container = createConsumerContainer({
        db,
        client,
        logger: processLogger,
        consumerConfig
      });

      container.resolve<Kafka>(name).logger().error('Group coordinator lost');

      expect(processLogger.error).toHaveBeenCalledWith(
        'Group coordinator lost',
        undefined,
        expect.any(Object)
      );
    }
  );

  describe('retry counts', () => {
    const RETRY_METRIC = 'agro.consumer.retry.messages';
    const CONSUMED_EVENT_NAMES = [
      'plant.liked',
      'plant.unliked',
      'bed.deleted',
      'plant-instance.removed',
      'plant-instance.transplanted',
      'cultivation-log-entry.recorded',
      'location.deleted'
    ];
    let inMemory: InMemoryMeter;

    beforeEach(() => {
      inMemory = buildInMemoryMeter();
      metrics.setGlobalMeterProvider(inMemory.provider);
    });

    afterEach(() => {
      metrics.disable();
    });

    const retrySeries = async (): Promise<CollectedValuePoint[]> => {
      const metric = await inMemory.collectMetric(RETRY_METRIC);
      return (metric?.points ?? []).filter(
        (point): point is CollectedValuePoint => !isHistogramPoint(point)
      );
    };

    const retrySeriesPoint = (
      eventName: string,
      level: string,
      value: number
    ): CollectedValuePoint => ({
      attributes: { 'agro.event.name': eventName, 'agro.retry.level': level },
      value
    });

    const buildRetryableRoute = (
      eventName: string
    ): Parameters<RetryRouter['route']>[0] => {
      const aggregateId = '00000000-0000-4000-8000-000000000000';
      return {
        sourceTopic: consumerConfig.kafka.topic,
        key: aggregateId,
        value: Buffer.from('{}'),
        headers: {},
        attempt: 0,
        corrupt: false,
        failure: new ConsumerDispatchFailure([
          {
            consumer: 'plant-likes-counter',
            error: new TypeError('mongo timeout')
          }
        ]),
        envelope: {
          eventId: '019318a0-0000-7000-8000-000000000000',
          eventName,
          aggregateId,
          occurredAt: new Date().toISOString(),
          payload: {}
        },
        now: new Date()
      };
    };

    it('starts at zero for exactly the consumed event names and the configured retry levels', async () => {
      const container = createConsumerContainer({
        db,
        client,
        logger,
        consumerConfig
      });

      container.resolve('retryRouter');

      const expected = CONSUMED_EVENT_NAMES.flatMap((eventName) =>
        consumerConfig.retry.levels.map(({ label }) =>
          retrySeriesPoint(eventName, label, 0)
        )
      );
      const series = await retrySeries();
      expect(series).toHaveLength(expected.length);
      expect(series).toEqual(expect.arrayContaining(expected));
    });

    it('counts a retry the resolved router publishes under its event name and level', async () => {
      const container = createConsumerContainer({
        db,
        client,
        logger,
        consumerConfig
      });
      jest
        .spyOn(
          container.resolve<KafkaMessagePublisher>('messagePublisher'),
          'send'
        )
        .mockResolvedValue(undefined);

      await container
        .resolve<RetryRouter>('retryRouter')
        .route(buildRetryableRoute('plant.liked'));

      expect(await retrySeries()).toContainEqual(
        retrySeriesPoint('plant.liked', '5s', 1)
      );
    });
  });
});
