import {
  asClass,
  asFunction,
  asValue,
  createContainer,
  InjectionMode
} from 'awilix';
import { Kafka } from 'kafkajs';

import type { BedRepository } from '../../Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { MongoBedRepository } from '../../Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { bedPersistenceMapper } from '../../Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import type { CultivationLogEntryRepository } from '../../Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { MongoCultivationLogEntryRepository } from '../../Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import { cultivationLogEntryPersistenceMapper } from '../../Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import type { GreenhouseRepository } from '../../Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import { MongoGreenhouseRepository } from '../../Contexts/Agro/Greenhouses/infrastructure/persistence/MongoGreenhouseRepository.js';
import { greenhousePersistenceMapper } from '../../Contexts/Agro/Greenhouses/mappers/greenhousePersistenceMapper.js';
import { DeleteContentsOnLocationDeletedConsumer } from '../../Contexts/Agro/Locations/application/consumers/DeleteContentsOnLocationDeletedConsumer.js';
import { DeletedLocationSweeper } from '../../Contexts/Agro/Locations/application/services/DeletedLocationSweeper.js';
import { LocationContentsCascade } from '../../Contexts/Agro/Locations/application/services/LocationContentsCascade.js';
import { MongoDeletedLocationReader } from '../../Contexts/Agro/Locations/infrastructure/persistence/MongoDeletedLocationReader.js';
import { RemoveCropsOnBedDeletedConsumer } from '../../Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import { OrphanedCropSweeper } from '../../Contexts/Agro/PlantInstances/application/services/OrphanedCropSweeper.js';
import type { PlantInstanceRepository } from '../../Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { MongoOrphanedCropReader } from '../../Contexts/Agro/PlantInstances/infrastructure/persistence/MongoOrphanedCropReader.js';
import { MongoPlantInstanceRepository } from '../../Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { plantInstancePersistenceMapper } from '../../Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import type { PlantLikeRepository } from '../../Contexts/Agro/PlantLikes/domain/repositories/interfaces/PlantLikeRepository.js';
import { MongoPlantLikeRepository } from '../../Contexts/Agro/PlantLikes/infrastructure/persistence/MongoPlantLikeRepository.js';
import { plantLikePersistenceMapper } from '../../Contexts/Agro/PlantLikes/mappers/plantLikePersistenceMapper.js';
import { PlantLikesCounterConsumer } from '../../Contexts/Agro/Plants/application/consumers/PlantLikesCounterConsumer.js';
import type { PlantRepository } from '../../Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import { PlantQueryMapper } from '../../Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import { MongoPlantLikesCounterRepository } from '../../Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import { MongoPlantRepository } from '../../Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import { plantPersistenceMapper } from '../../Contexts/Agro/Plants/mappers/plantPersistenceMapper.js';
import { AlignRemindersOnCropTransplantedConsumer } from '../../Contexts/Agro/Reminders/application/consumers/AlignRemindersOnCropTransplantedConsumer.js';
import { DismissRemindersOnBedDeletedConsumer } from '../../Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import { DismissRemindersOnBedEmptiedConsumer } from '../../Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import { DismissRemindersOnCropRemovedConsumer } from '../../Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import { UpdateRemindersOnWorkLoggedConsumer } from '../../Contexts/Agro/Reminders/application/consumers/UpdateRemindersOnWorkLoggedConsumer.js';
import { LoggedWorkLedger } from '../../Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { LoggedWorkSettlement } from '../../Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import { RemindersFollowCrops } from '../../Contexts/Agro/Reminders/application/services/RemindersFollowCrops.js';
import type { ReminderRepository } from '../../Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import { MongoReminderRepository } from '../../Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import { reminderPersistenceMapper } from '../../Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { MongoAuthRepository } from '../../Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { EraseDueAccounts } from '../../Contexts/PersonalData/application/index.js';
import {
  MongoAuthorEraser,
  MongoOwnedRecordsEraser
} from '../../Contexts/PersonalData/infrastructure/index.js';
import {
  DelayGate,
  FailureClassifier,
  RetryContext,
  RetryPolicy,
  RetryRouter
} from '../../Contexts/shared/application/consumers/index.js';
import { KafkaMessagePublisher } from '../../Contexts/shared/infrastructure/consumers/index.js';
import { kafkaLogCreator } from '../../Contexts/shared/infrastructure/consumers/kafkaLogCreator.js';
import { MongoOutboxRepository } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoOutboxRepository.js';
import { MongoProcessedEventsRepository } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import {
  agroMeter,
  DependencyHeartbeatGauge,
  OtelConsumerFailureMetrics,
  OtelConsumerGroupMetrics
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import { ReconciliationSweeps } from './ReconciliationSweeps.js';
import type {
  ConsumerContainer,
  ConsumerContainerCradle,
  CreateConsumerContainerDeps
} from './wiring/ConsumerContainerCradle.js';
import {
  buildConsumerDispatcher,
  consumedEventNames
} from './wiring/consumerRegistry.js';

export type {
  ConsumerContainer,
  ConsumerContainerCradle,
  CreateConsumerContainerDeps
} from './wiring/ConsumerContainerCradle.js';

export function createConsumerContainer({
  db,
  client,
  logger,
  consumerConfig
}: CreateConsumerContainerDeps): ConsumerContainer {
  const container = createContainer<ConsumerContainerCradle>({
    injectionMode: InjectionMode.PROXY,
    strict: true
  });

  container.register({
    db: asValue(db),
    DBClient: asValue(client),
    logger: asValue(logger),
    consumerConfig: asValue(consumerConfig),
    kafka: asFunction(
      ({
        consumerConfig: config,
        logger: appLogger
      }: ConsumerContainerCradle) =>
        new Kafka({
          clientId: config.kafka.clientId,
          brokers: config.kafka.brokers,
          logCreator: kafkaLogCreator(appLogger)
        })
    ).singleton(),
    kafkaConsumer: asFunction(
      ({ kafka, consumerConfig: config }: ConsumerContainerCradle) =>
        kafka.consumer({ groupId: config.kafka.consumerGroupId })
    ).singleton(),
    retry: asFunction(
      ({ consumerConfig: config }: ConsumerContainerCradle) => config.retry
    ).singleton(),
    retryKafka: asFunction(
      ({
        consumerConfig: config,
        logger: appLogger
      }: ConsumerContainerCradle) =>
        new Kafka({
          clientId: config.retry.clientId,
          brokers: config.kafka.brokers,
          logCreator: kafkaLogCreator(appLogger)
        })
    ).singleton(),
    kafkaRetryProducer: asFunction(
      ({ retryKafka: retryClient }: ConsumerContainerCradle) =>
        retryClient.producer()
    ).singleton(),
    kafkaRetryAdmin: asFunction(
      ({ retryKafka: retryClient }: ConsumerContainerCradle) =>
        retryClient.admin()
    ).singleton(),
    retryTopicPartitions: asFunction(
      ({ consumerConfig: config }: ConsumerContainerCradle) =>
        config.retry.topicPartitions
    ).singleton(),
    retryReplicationFactor: asFunction(
      ({ consumerConfig: config }: ConsumerContainerCradle) =>
        config.retry.replicationFactor
    ).singleton(),
    messagePublisher: asClass(KafkaMessagePublisher).singleton(),
    retryPolicy: asClass(RetryPolicy).singleton(),
    failureClassifier: asClass(FailureClassifier).singleton(),
    retryContext: asClass(RetryContext).singleton(),
    delayGate: asClass(DelayGate).singleton(),
    retryRouter: asClass(RetryRouter).singleton(),
    consumerFailureMetrics: asFunction(
      ({ consumerConfig: config }: ConsumerContainerCradle) =>
        new OtelConsumerFailureMetrics({
          meter: agroMeter(),
          eventNames: consumedEventNames(container),
          retryLevels: config.retry.levels.map((level) => level.label)
        })
    ).singleton(),
    consumerGroupMetrics: asFunction(
      () => new OtelConsumerGroupMetrics({ meter: agroMeter() })
    ).singleton(),
    dependencyHeartbeatGauge: asFunction(
      () =>
        new DependencyHeartbeatGauge({
          meter: agroMeter(),
          now: Date.now,
          dependencies: ['mongodb', 'kafka']
        })
    ).singleton(),
    processedEventsRepository: asClass(
      MongoProcessedEventsRepository
    ).singleton(),
    plantLikesCounterRepository: asClass(
      MongoPlantLikesCounterRepository
    ).singleton(),
    plantLikeRepository: asFunction(
      ({ db: database }: ConsumerContainerCradle): PlantLikeRepository =>
        new MongoPlantLikeRepository({
          db: database,
          plantLikePersistenceMapper
        })
    ).singleton(),
    plantRepository: asFunction(
      ({ db: database }: ConsumerContainerCradle): PlantRepository =>
        new MongoPlantRepository({
          db: database,
          plantPersistenceMapper,
          plantQueryMapper: new PlantQueryMapper()
        })
    ).singleton(),
    orphanedCropReader: asClass(MongoOrphanedCropReader).singleton(),
    plantInstanceRepository: asFunction(
      ({ db: database }: ConsumerContainerCradle): PlantInstanceRepository =>
        new MongoPlantInstanceRepository({
          db: database,
          plantInstancePersistenceMapper
        })
    ).singleton(),
    bedRepository: asFunction(
      ({ db: database }: ConsumerContainerCradle): BedRepository =>
        new MongoBedRepository({ db: database, bedPersistenceMapper })
    ).singleton(),
    greenhouseRepository: asFunction(
      ({ db: database }: ConsumerContainerCradle): GreenhouseRepository =>
        new MongoGreenhouseRepository({
          db: database,
          greenhousePersistenceMapper
        })
    ).singleton(),
    reminderRepository: asFunction(
      ({ db: database }: ConsumerContainerCradle): ReminderRepository =>
        new MongoReminderRepository({
          db: database,
          reminderPersistenceMapper
        })
    ).singleton(),
    cultivationLogEntryRepository: asFunction(
      ({
        db: database
      }: ConsumerContainerCradle): CultivationLogEntryRepository =>
        new MongoCultivationLogEntryRepository({
          db: database,
          cultivationLogEntryPersistenceMapper
        })
    ).singleton(),
    clock: asValue(() => new Date()),
    outboxRepository: asClass(MongoOutboxRepository).singleton(),
    unitOfWork: asClass(MongoUnitOfWork).singleton(),
    plantLikesCounterConsumer: asClass(PlantLikesCounterConsumer).singleton(),
    removeCropsOnBedDeletedConsumer: asClass(
      RemoveCropsOnBedDeletedConsumer
    ).singleton(),
    dismissRemindersOnCropRemovedConsumer: asClass(
      DismissRemindersOnCropRemovedConsumer
    ).singleton(),
    dismissRemindersOnBedDeletedConsumer: asClass(
      DismissRemindersOnBedDeletedConsumer
    ).singleton(),
    dismissRemindersOnBedEmptiedConsumer: asClass(
      DismissRemindersOnBedEmptiedConsumer
    ).singleton(),
    remindersFollowCrops: asClass(RemindersFollowCrops).singleton(),
    alignRemindersOnCropTransplantedConsumer: asClass(
      AlignRemindersOnCropTransplantedConsumer
    ).singleton(),
    loggedWorkReader: asClass(LoggedWorkReader).singleton(),
    loggedWorkLedger: asClass(LoggedWorkLedger).singleton(),
    nextWateringPlanner: asClass(NextWateringPlanner).singleton(),
    loggedWorkSettlement: asClass(LoggedWorkSettlement).singleton(),
    updateRemindersOnWorkLoggedConsumer: asClass(
      UpdateRemindersOnWorkLoggedConsumer
    ).singleton(),
    locationContentsCascade: asClass(LocationContentsCascade).singleton(),
    deleteContentsOnLocationDeletedConsumer: asClass(
      DeleteContentsOnLocationDeletedConsumer
    ).singleton(),
    orphanedCropSweeper: asClass(OrphanedCropSweeper).singleton(),
    deletedLocationReader: asClass(MongoDeletedLocationReader).singleton(),
    deletedLocationSweeper: asClass(DeletedLocationSweeper).singleton(),
    reconciliationSweeps: asClass(ReconciliationSweeps).singleton(),
    authRepository: asClass(MongoAuthRepository).singleton(),
    ownedRecordsEraser: asClass(MongoOwnedRecordsEraser).singleton(),
    authorEraser: asClass(MongoAuthorEraser).singleton(),
    sessionLifetimeMs: asFunction(
      ({ consumerConfig: config }: ConsumerContainerCradle) =>
        config.accountErasure.sessionLifetimeMs
    ).singleton(),
    eraseDueAccounts: asClass(EraseDueAccounts).singleton(),
    consumerDispatcher: asFunction(() =>
      buildConsumerDispatcher(container)
    ).singleton()
  });

  return container;
}
