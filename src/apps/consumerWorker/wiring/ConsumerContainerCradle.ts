import type { AwilixContainer } from 'awilix';
import type { Admin, Consumer, Kafka, Producer } from 'kafkajs';
import type { Db, MongoClient } from 'mongodb';

import type { BedRepository } from '../../../Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import type { CultivationLogEntryRepository } from '../../../Contexts/Agro/CultivationLogs/domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { GreenhouseRepository } from '../../../Contexts/Agro/Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { DeleteContentsOnLocationDeletedConsumer } from '../../../Contexts/Agro/Locations/application/consumers/DeleteContentsOnLocationDeletedConsumer.js';
import type { DeletedLocationReader } from '../../../Contexts/Agro/Locations/application/queries/index.js';
import type { DeletedLocationSweeper } from '../../../Contexts/Agro/Locations/application/services/index.js';
import type { LocationContentsCascade } from '../../../Contexts/Agro/Locations/application/services/LocationContentsCascade.js';
import type { RemoveCropsOnBedDeletedConsumer } from '../../../Contexts/Agro/PlantInstances/application/consumers/RemoveCropsOnBedDeletedConsumer.js';
import type { OrphanedCropReader } from '../../../Contexts/Agro/PlantInstances/application/queries/index.js';
import type { OrphanedCropSweeper } from '../../../Contexts/Agro/PlantInstances/application/services/OrphanedCropSweeper.js';
import type { PlantInstanceRepository } from '../../../Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { PlantLikeRepository } from '../../../Contexts/Agro/PlantLikes/domain/repositories/interfaces/PlantLikeRepository.js';
import type { PlantLikesCounterConsumer } from '../../../Contexts/Agro/Plants/application/consumers/PlantLikesCounterConsumer.js';
import type { PlantLikesCounterRepository } from '../../../Contexts/Agro/Plants/domain/repositories/interfaces/PlantLikesCounterRepository.js';
import type { PlantRepository } from '../../../Contexts/Agro/Plants/domain/repositories/interfaces/PlantRepository.js';
import type { AlignRemindersOnCropTransplantedConsumer } from '../../../Contexts/Agro/Reminders/application/consumers/AlignRemindersOnCropTransplantedConsumer.js';
import type { DismissRemindersOnBedDeletedConsumer } from '../../../Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedDeletedConsumer.js';
import type { DismissRemindersOnBedEmptiedConsumer } from '../../../Contexts/Agro/Reminders/application/consumers/DismissRemindersOnBedEmptiedConsumer.js';
import type { DismissRemindersOnCropRemovedConsumer } from '../../../Contexts/Agro/Reminders/application/consumers/DismissRemindersOnCropRemovedConsumer.js';
import type { UpdateRemindersOnWorkLoggedConsumer } from '../../../Contexts/Agro/Reminders/application/consumers/UpdateRemindersOnWorkLoggedConsumer.js';
import type { LoggedWorkLedger } from '../../../Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import type { LoggedWorkReader } from '../../../Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import type { LoggedWorkSettlement } from '../../../Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import type { NextWateringPlanner } from '../../../Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import type { RemindersFollowCrops } from '../../../Contexts/Agro/Reminders/application/services/RemindersFollowCrops.js';
import type { ReminderRepository } from '../../../Contexts/Agro/Reminders/domain/repositories/interfaces/ReminderRepository.js';
import type { AuthRepository } from '../../../Contexts/Auth/domain/repositories/interfaces/AuthRepository.js';
import type { EraseDueAccounts } from '../../../Contexts/PersonalData/application/index.js';
import type {
  AuthorEraser,
  OwnedRecordsEraser
} from '../../../Contexts/PersonalData/domain/index.js';
import type {
  ConsumerDispatcher,
  ConsumerFailureMetrics,
  ConsumerGroupMetrics,
  DelayGate,
  FailureClassifier,
  MessagePublisher,
  RetryConfig,
  RetryContext,
  RetryPolicy,
  RetryRouter
} from '../../../Contexts/shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../Contexts/shared/application/interfaces/index.js';
import type { OutboxRepository } from '../../../Contexts/shared/application/outbox/index.js';
import type { ProcessedEventsRepository } from '../../../Contexts/shared/domain/events/index.js';
import type { DependencyHeartbeatGauge } from '../../../Contexts/shared/infrastructure/telemetry/index.js';
import type { AppLogger } from '../../../Contexts/shared/plugins/index.js';
import type { ConsumerConfig } from '../config/consumerConfig.js';
import type { ReconciliationSweeps } from '../ReconciliationSweeps.js';

export type ConsumerContainerCradle = {
  db: Db;
  DBClient: MongoClient;
  logger: AppLogger;
  consumerConfig: ConsumerConfig;
  kafka: Kafka;
  kafkaConsumer: Consumer;
  retry: RetryConfig;
  retryKafka: Kafka;
  kafkaRetryProducer: Producer;
  kafkaRetryAdmin: Admin;
  retryTopicPartitions: number;
  retryReplicationFactor: number;
  messagePublisher: MessagePublisher;
  retryPolicy: RetryPolicy;
  failureClassifier: FailureClassifier;
  retryContext: RetryContext;
  delayGate: DelayGate;
  retryRouter: RetryRouter;
  consumerFailureMetrics: ConsumerFailureMetrics;
  consumerGroupMetrics: ConsumerGroupMetrics;
  dependencyHeartbeatGauge: DependencyHeartbeatGauge;
  processedEventsRepository: ProcessedEventsRepository;
  plantLikesCounterRepository: PlantLikesCounterRepository;
  plantLikeRepository: PlantLikeRepository;
  plantRepository: PlantRepository;
  orphanedCropReader: OrphanedCropReader;
  plantInstanceRepository: PlantInstanceRepository;
  bedRepository: BedRepository;
  greenhouseRepository: GreenhouseRepository;
  reminderRepository: ReminderRepository;
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  clock: () => Date;
  outboxRepository: OutboxRepository;
  unitOfWork: UnitOfWork;
  plantLikesCounterConsumer: PlantLikesCounterConsumer;
  removeCropsOnBedDeletedConsumer: RemoveCropsOnBedDeletedConsumer;
  dismissRemindersOnCropRemovedConsumer: DismissRemindersOnCropRemovedConsumer;
  dismissRemindersOnBedDeletedConsumer: DismissRemindersOnBedDeletedConsumer;
  dismissRemindersOnBedEmptiedConsumer: DismissRemindersOnBedEmptiedConsumer;
  remindersFollowCrops: RemindersFollowCrops;
  alignRemindersOnCropTransplantedConsumer: AlignRemindersOnCropTransplantedConsumer;
  loggedWorkReader: LoggedWorkReader;
  loggedWorkLedger: LoggedWorkLedger;
  nextWateringPlanner: NextWateringPlanner;
  loggedWorkSettlement: LoggedWorkSettlement;
  updateRemindersOnWorkLoggedConsumer: UpdateRemindersOnWorkLoggedConsumer;
  locationContentsCascade: LocationContentsCascade;
  deleteContentsOnLocationDeletedConsumer: DeleteContentsOnLocationDeletedConsumer;
  orphanedCropSweeper: OrphanedCropSweeper;
  deletedLocationReader: DeletedLocationReader;
  deletedLocationSweeper: DeletedLocationSweeper;
  reconciliationSweeps: ReconciliationSweeps;
  authRepository: AuthRepository;
  ownedRecordsEraser: OwnedRecordsEraser;
  authorEraser: AuthorEraser;
  sessionLifetimeMs: number;
  eraseDueAccounts: EraseDueAccounts;
  consumerDispatcher: ConsumerDispatcher;
};

export type ConsumerContainer = AwilixContainer<ConsumerContainerCradle>;

export type CreateConsumerContainerDeps = {
  db: Db;
  client: MongoClient;
  logger: AppLogger;
  consumerConfig: ConsumerConfig;
};
