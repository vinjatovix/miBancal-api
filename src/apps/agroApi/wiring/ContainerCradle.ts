import type { AwilixContainer } from 'awilix';
import type { Db, MongoClient } from 'mongodb';

import type {
  AffectedPlantsReader,
  AnomalyReadRepository,
  RemedySummaryReader
} from '../../../Contexts/Agro/Anomalies/application/queries/index.js';
import type {
  CreateAnomaly,
  DeleteAnomaly,
  GetAnomalyBySlug,
  ListAnomalies,
  UpdateAnomaly
} from '../../../Contexts/Agro/Anomalies/application/useCases/index.js';
import type { MongoAnomalyRepository } from '../../../Contexts/Agro/Anomalies/infrastructure/persistence/MongoAnomalyRepository.js';
import type { AnomalyPersistenceMapper } from '../../../Contexts/Agro/Anomalies/mappers/interfaces/AnomalyPersistenceMapper.js';
import type {
  CopyBed,
  CreateBed,
  DeleteBed,
  GetBedById,
  HandOverBed,
  ListUserBeds,
  UpdateBed
} from '../../../Contexts/Agro/Beds/application/useCases/index.js';
import type { MongoBedRepository } from '../../../Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import type { BedPersistenceMapper } from '../../../Contexts/Agro/Beds/mappers/interfaces/BedPersistenceMapper.js';
import type {
  AddPlantBookmark,
  CheckPlantBookmark,
  GetUserBookmarks,
  RemovePlantBookmark
} from '../../../Contexts/Agro/Bookmarks/application/useCases/index.js';
import type { MongoUserBookmarksRepository } from '../../../Contexts/Agro/Bookmarks/infrastructure/persistence/MongoUserBookmarksRepository.js';
import type { UserBookmarksPersistenceMapper } from '../../../Contexts/Agro/Bookmarks/mappers/interfaces/UserBookmarksPersistenceMapper.js';
import type { EntryDeletionFollower } from '../../../Contexts/Agro/CultivationLogs/application/interfaces/EntryDeletionFollower.js';
import type { LogEntryComposer } from '../../../Contexts/Agro/CultivationLogs/application/services/LogEntryComposer.js';
import type {
  DeleteCultivationLogEntry,
  GetCultivationLogEntryById,
  ListCultivationLogEntries,
  RecordCultivationLogEntry
} from '../../../Contexts/Agro/CultivationLogs/application/useCases/index.js';
import type { MongoCultivationLogEntryRepository } from '../../../Contexts/Agro/CultivationLogs/infrastructure/persistence/MongoCultivationLogEntryRepository.js';
import type { CultivationLogEntryPersistenceMapper } from '../../../Contexts/Agro/CultivationLogs/mappers/interfaces/CultivationLogEntryPersistenceMapper.js';
import type { FamilyReadRepository } from '../../../Contexts/Agro/Families/application/queries/index.js';
import type {
  CreateFamily,
  GetFamilyById,
  GetFamilyBySlug,
  ListFamilies,
  UpdateFamily
} from '../../../Contexts/Agro/Families/application/useCases/index.js';
import type { MongoFamilyRepository } from '../../../Contexts/Agro/Families/infrastructure/persistence/MongoFamilyRepository.js';
import type { FamilyPersistenceMapper } from '../../../Contexts/Agro/Families/mappers/interfaces/FamilyPersistenceMapper.js';
import type { GardenInputReadRepository } from '../../../Contexts/Agro/GardenInputs/application/queries/index.js';
import type {
  CreateGardenInput,
  DeleteGardenInput,
  GetGardenInputByIdOrSlug,
  ListGardenInputs,
  UpdateGardenInput
} from '../../../Contexts/Agro/GardenInputs/application/useCases/index.js';
import type { MongoGardenInputRepository } from '../../../Contexts/Agro/GardenInputs/infrastructure/persistence/MongoGardenInputRepository.js';
import type { GardenInputPersistenceMapper } from '../../../Contexts/Agro/GardenInputs/mappers/interfaces/GardenInputPersistenceMapper.js';
import type {
  CreateGreenhouse,
  DeleteGreenhouse,
  GetGreenhouse,
  ListGreenhouses,
  UpdateGreenhouse
} from '../../../Contexts/Agro/Greenhouses/application/useCases/index.js';
import type { MongoGreenhouseRepository } from '../../../Contexts/Agro/Greenhouses/infrastructure/persistence/MongoGreenhouseRepository.js';
import type { GreenhousePersistenceMapper } from '../../../Contexts/Agro/Greenhouses/mappers/interfaces/GreenhousePersistenceMapper.js';
import type {
  CreateLocation,
  DeleteLocation,
  GetAnomalyAlertSummary,
  GetLocationAnomalyOutlook,
  GetLocationById,
  GetLocationLayout,
  ListUserLocations,
  UpdateLocation,
  UpdateLocationLayout
} from '../../../Contexts/Agro/Locations/application/useCases/index.js';
import type { MongoLocationRepository } from '../../../Contexts/Agro/Locations/infrastructure/persistence/MongoLocationRepository.js';
import type { LocationPersistenceMapper } from '../../../Contexts/Agro/Locations/mappers/interfaces/LocationPersistenceMapper.js';
import type { LocationInvitationNotifier } from '../../../Contexts/Agro/LocationSharing/application/notifications/LocationInvitationNotifier.js';
import type { GardenAccess } from '../../../Contexts/Agro/LocationSharing/application/services/GardenAccess.js';
import type { AcceptLocationInvitation } from '../../../Contexts/Agro/LocationSharing/application/useCases/AcceptLocationInvitation.js';
import type { DeclineLocationInvitation } from '../../../Contexts/Agro/LocationSharing/application/useCases/DeclineLocationInvitation.js';
import type { InviteToLocation } from '../../../Contexts/Agro/LocationSharing/application/useCases/InviteToLocation.js';
import type { LeaveLocation } from '../../../Contexts/Agro/LocationSharing/application/useCases/LeaveLocation.js';
import type { ListInvitedEmails } from '../../../Contexts/Agro/LocationSharing/application/useCases/ListInvitedEmails.js';
import type { ListLocationEditors } from '../../../Contexts/Agro/LocationSharing/application/useCases/ListLocationEditors.js';
import type { ListReceivedInvitations } from '../../../Contexts/Agro/LocationSharing/application/useCases/ListReceivedInvitations.js';
import type { RevokeLocationEditor } from '../../../Contexts/Agro/LocationSharing/application/useCases/RevokeLocationEditor.js';
import type { WithdrawInvitedEmail } from '../../../Contexts/Agro/LocationSharing/application/useCases/WithdrawInvitedEmail.js';
import type { MongoInvitationQuotaRepository } from '../../../Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitationQuotaRepository.js';
import type { MongoInvitedEmailRepository } from '../../../Contexts/Agro/LocationSharing/infrastructure/persistence/MongoInvitedEmailRepository.js';
import type { MongoLocationAccessRepository } from '../../../Contexts/Agro/LocationSharing/infrastructure/persistence/MongoLocationAccessRepository.js';
import type { CropMoveFollower } from '../../../Contexts/Agro/PlantInstances/application/interfaces/CropMoveFollower.js';
import type { CropMoveLog } from '../../../Contexts/Agro/PlantInstances/application/interfaces/CropMoveLog.js';
import type { CropStartLog } from '../../../Contexts/Agro/PlantInstances/application/interfaces/CropStartLog.js';
import type { HandoverLog } from '../../../Contexts/Agro/PlantInstances/application/interfaces/HandoverLog.js';
import type { ThinningLog } from '../../../Contexts/Agro/PlantInstances/application/interfaces/ThinningLog.js';
import type {
  PlantAnomalyListReader,
  PlantRotationTraitsReader,
  SeedLotLookup
} from '../../../Contexts/Agro/PlantInstances/application/queries/index.js';
import type {
  ComputeThermalProgress,
  GetPlantInstanceById,
  HandOverPlantInstances,
  ListCropHistory,
  ListLocationLivingCrops,
  ListPlantInstances,
  PlacePlantInstance,
  PlacePlantInstanceBatch,
  RemovePlantInstance,
  RemovePlantInstanceBatch,
  TransplantPlantInstances,
  UpdatePlantInstance,
  UpdatePlantInstanceBatch
} from '../../../Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { CropSpatialService } from '../../../Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { MongoPlantInstanceRepository } from '../../../Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import type { PlantInstancePersistenceMapper } from '../../../Contexts/Agro/PlantInstances/mappers/interfaces/PlantInstancePersistenceMapper.js';
import type {
  CheckPlantLike,
  LikePlant,
  UnlikePlant
} from '../../../Contexts/Agro/PlantLikes/application/useCases/index.js';
import type { MongoPlantLikeRepository } from '../../../Contexts/Agro/PlantLikes/infrastructure/persistence/MongoPlantLikeRepository.js';
import type { PlantLikePersistenceMapper } from '../../../Contexts/Agro/PlantLikes/mappers/interfaces/PlantLikePersistenceMapper.js';
import type {
  FamilySummaryReader as PlantRelationFamilySummaryReader,
  PlantRelationReadRepository,
  PlantSummaryReader
} from '../../../Contexts/Agro/PlantRelations/application/queries/index.js';
import type {
  CreatePlantRelation,
  DeletePlantRelation,
  GetPlantRelationById,
  ListPlantRelations,
  UpdatePlantRelation
} from '../../../Contexts/Agro/PlantRelations/application/useCases/index.js';
import type { CompanionEvaluationService } from '../../../Contexts/Agro/PlantRelations/domain/services/CompanionEvaluationService.js';
import type { PlantRelationQueryMapper } from '../../../Contexts/Agro/PlantRelations/infrastructure/persistence/mappers/PlantRelationQueryMapper.js';
import type { MongoPlantRelationRepository } from '../../../Contexts/Agro/PlantRelations/infrastructure/persistence/MongoPlantRelationRepository.js';
import type { PlantRelationPersistenceMapper } from '../../../Contexts/Agro/PlantRelations/mappers/interfaces/PlantRelationPersistenceMapper.js';
import type {
  FamilySummaryReader,
  PlantReadRepository
} from '../../../Contexts/Agro/Plants/application/queries/index.js';
import type {
  CreatePlant,
  DeletePlant,
  GetPlant,
  ListPlants,
  UpdatePlant
} from '../../../Contexts/Agro/Plants/application/useCases/index.js';
import type { PlantQueryMapper } from '../../../Contexts/Agro/Plants/infrastructure/persistence/mongo/mappers/PlantQueryMapper.js';
import type { MongoPlantLikesCounterRepository } from '../../../Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import type { MongoPlantRepository } from '../../../Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantRepository.js';
import type { PlantPersistenceMapper } from '../../../Contexts/Agro/Plants/mappers/interfaces/PlantPersistenceMapper.js';
import type { LoggedWorkLedger } from '../../../Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import type { LoggedWorkReader } from '../../../Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import type { LoggedWorkSettlement } from '../../../Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import type { NextWateringPlanner } from '../../../Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import type { PlannedWorkRecorder } from '../../../Contexts/Agro/Reminders/application/services/PlannedWorkRecorder.js';
import type { RecordedCompletion } from '../../../Contexts/Agro/Reminders/application/services/RecordedCompletion.js';
import type { ReminderReopener } from '../../../Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import type { RemindersClosedByEntry } from '../../../Contexts/Agro/Reminders/application/services/RemindersClosedByEntry.js';
import type { UntouchedFollowUps } from '../../../Contexts/Agro/Reminders/application/services/UntouchedFollowUps.js';
import type {
  CompleteReminder,
  CorrectReminderCompletion,
  CreateReminder,
  DeleteReminder,
  GetReminderById,
  GetReminderCompletion,
  ListUserReminders,
  PreviewEntryDeletion,
  UndoReminderCompletion,
  UpdateReminder
} from '../../../Contexts/Agro/Reminders/application/useCases/index.js';
import type { MongoReminderRepository } from '../../../Contexts/Agro/Reminders/infrastructure/persistence/MongoReminderRepository.js';
import type { ReminderPersistenceMapper } from '../../../Contexts/Agro/Reminders/mappers/interfaces/ReminderPersistenceMapper.js';
import type { SownSeedReader } from '../../../Contexts/Agro/SeedLots/application/queries/index.js';
import type {
  CreateSeedLot,
  DeleteSeedLot,
  GetSeedLotById,
  GetSeedLotGerminationRatio,
  ListSeedLots,
  UpdateSeedLot
} from '../../../Contexts/Agro/SeedLots/application/useCases/index.js';
import type { MongoSeedLotRepository } from '../../../Contexts/Agro/SeedLots/infrastructure/persistence/MongoSeedLotRepository.js';
import type { SeedLotPersistenceMapper } from '../../../Contexts/Agro/SeedLots/mappers/interfaces/SeedLotPersistenceMapper.js';
import type { SiteWeatherReader } from '../../../Contexts/Agro/shared/application/weather/index.js';
import type { AccountNotifier } from '../../../Contexts/Auth/application/notifications/index.js';
import type { AccountNameReader } from '../../../Contexts/Auth/application/queries/AccountNameReader.js';
import type { SessionCheckReader } from '../../../Contexts/Auth/application/queries/SessionCheckReader.js';
import type {
  ProviderUserResolver,
  SessionOpener,
  SessionTokenSigner,
  TermsOfUse
} from '../../../Contexts/Auth/application/services/index.js';
import type {
  ActivateAccount,
  AuthenticateSession,
  AuthenticateWithGithub,
  AuthenticateWithGoogle,
  ChangeUserRoles,
  ForgotPassword,
  GetUserProfile,
  LoginUserLocal,
  LookupUser,
  RefreshToken,
  RegisterUserLocal,
  RequestAccountDeletion,
  ResetPassword,
  SignOut,
  SignOutAll,
  UpdatePasswordLocal,
  UpdateUserProfile
} from '../../../Contexts/Auth/application/useCases/index.js';
import type { MongoAuthRepository } from '../../../Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import type { MongoUserSessionRepository } from '../../../Contexts/Auth/infrastructure/persistence/MongoUserSessionRepository.js';
import type { CheckHealth } from '../../../Contexts/health/application/useCases/CheckHealth.js';
import type {
  ExportPersonalData,
  PlantNameReader
} from '../../../Contexts/PersonalData/application/index.js';
import type { BackgroundTasks } from '../../../Contexts/shared/application/background/index.js';
import type { CacheRepository } from '../../../Contexts/shared/application/cache/index.js';
import type { EventBus } from '../../../Contexts/shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../Contexts/shared/application/interfaces/index.js';
import type { Mailer } from '../../../Contexts/shared/application/mailer/index.js';
import type { OutboxRepository } from '../../../Contexts/shared/application/outbox/index.js';
import type { ProcessedEventsRepository } from '../../../Contexts/shared/domain/events/index.js';
import type { DependencyHeartbeatGauge } from '../../../Contexts/shared/infrastructure/telemetry/index.js';
import type {
  AppLogger,
  EncrypterTool,
  GithubIdentityProviderTool,
  GoogleIdTokenVerifierTool,
  OneTimeTokenTool
} from '../../../Contexts/shared/plugins/index.js';
import type { GetCellClimatology } from '../../../Contexts/Weather/Climatology/application/useCases/GetCellClimatology.js';
import type { CellClimatologyRepository } from '../../../Contexts/Weather/Climatology/domain/index.js';
import type { GetForecast } from '../../../Contexts/Weather/Forecast/application/useCases/GetForecast.js';
import type { ResolveCellForecast } from '../../../Contexts/Weather/Forecast/application/useCases/ResolveCellForecast.js';
import type { ForecastProvider } from '../../../Contexts/Weather/Forecast/domain/index.js';
import type { QueryHistory } from '../../../Contexts/Weather/History/application/useCases/QueryHistory.js';
import type { RegisterRequestedCell } from '../../../Contexts/Weather/History/application/useCases/RegisterRequestedCell.js';
import type {
  ArchiveSpendingRepository,
  WeatherCellRepository,
  WeatherHistoryRepository
} from '../../../Contexts/Weather/History/domain/index.js';
import type { GetWeatherOutlook } from '../../../Contexts/Weather/Outlook/application/useCases/GetWeatherOutlook.js';
import type { LunarEphemeris } from '../../../Contexts/Weather/shared/domain/index.js';
import type { DBEnvironmentArranger } from '../../../shared/infrastructure/persistence/index.js';
import type {
  CreateAnomalyController,
  DeleteAnomalyController,
  GetAllAnomaliesController,
  GetAnomalyBySlugController,
  UpdateAnomalyController
} from '../controllers/Anomalies/index.js';
import type { GetAnomalyAlertSummaryController } from '../controllers/AnomalyAlerts/index.js';
import type {
  ActivateAccountController,
  AuthenticateWithGithubController,
  AuthenticateWithGoogleController,
  ForgotPasswordController,
  LoginUserLocalController,
  RefreshTokenController,
  RegisterUserLocalController,
  ResetPasswordController,
  SignOutAllController,
  SignOutController,
  UpdatePasswordLocalController
} from '../controllers/Auth/index.js';
import type {
  CopyBedController,
  CreateBedController,
  DeleteBedController,
  GetBedByIdController,
  GetUserBedsController,
  HandOverBedController,
  UpdateBedController
} from '../controllers/Beds/index.js';
import type {
  AddPlantBookmarkController,
  CheckPlantBookmarkController,
  GetUserBookmarksController,
  RemovePlantBookmarkController
} from '../controllers/Bookmarks/index.js';
import type {
  DeleteCultivationLogEntryController,
  GetCultivationLogEntryByIdController,
  ListCultivationLogEntriesController,
  PreviewEntryDeletionController,
  RecordCultivationLogEntryController
} from '../controllers/CultivationLogEntries/index.js';
import type {
  CreateFamilyController,
  GetAllFamiliesController,
  GetFamilyBySlugController,
  UpdateFamilyController
} from '../controllers/Families/index.js';
import type {
  CreateGardenInputController,
  DeleteGardenInputController,
  GetGardenInputByIdOrSlugController,
  ListGardenInputsController,
  UpdateGardenInputController
} from '../controllers/GardenInputs/index.js';
import type {
  CreateGreenhouseController,
  DeleteGreenhouseController,
  GetGreenhouseController,
  ListGreenhousesController,
  UpdateGreenhouseController
} from '../controllers/Greenhouses/index.js';
import type { HealthController } from '../controllers/health/HealthController.js';
import type {
  CreateLocationController,
  DeleteLocationController,
  GetLocationAnomalyOutlookController,
  GetLocationByIdController,
  GetUserLocationsController,
  LocationLayoutPatchController,
  LocationLayoutGetController,
  UpdateLocationController
} from '../controllers/Locations/index.js';
import type {
  AcceptLocationInvitationController,
  DeclineLocationInvitationController,
  InviteToLocationController,
  LeaveLocationController,
  ListInvitedEmailsController,
  ListLocationEditorsController,
  ListReceivedInvitationsController,
  RevokeLocationEditorController,
  WithdrawInvitedEmailController
} from '../controllers/LocationSharing/index.js';
import type {
  GetPlantInstanceByIdController,
  HandOverPlantInstancesController,
  ListCropHistoryController,
  ListPlantInstancesController,
  PlacePlantInstanceController,
  PlacePlantInstanceBatchController,
  RemovePlantInstanceController,
  RemovePlantInstanceBatchController,
  TransplantPlantInstancesController,
  UpdatePlantInstanceController,
  UpdatePlantInstanceBatchController
} from '../controllers/PlantInstances/index.js';
import type {
  CheckPlantLikeController,
  LikePlantController,
  UnlikePlantController
} from '../controllers/PlantLikes/index.js';
import type {
  CreatePlantRelationController,
  DeletePlantRelationController,
  GetPlantRelationByIdController,
  ListPlantRelationsController,
  UpdatePlantRelationController
} from '../controllers/PlantRelations/index.js';
import type {
  CreatePlantController,
  DeletePlantController,
  GetAllPlantsController,
  GetPlantByIdController,
  UpdatePlantController
} from '../controllers/Plants/index.js';
import type {
  CompleteReminderController,
  CorrectReminderCompletionController,
  CreateReminderController,
  DeleteReminderController,
  GetReminderByIdController,
  GetReminderCompletionController,
  ListRemindersController,
  UndoReminderCompletionController,
  UpdateReminderController
} from '../controllers/Reminders/index.js';
import type {
  CreateSeedLotController,
  DeleteSeedLotController,
  GetSeedLotByIdController,
  GetSeedLotGerminationRatioController,
  ListSeedLotsController,
  UpdateSeedLotController
} from '../controllers/SeedLots/index.js';
import type {
  ChangeUserRolesController,
  ExportPersonalDataController,
  GetUserProfileController,
  LookupUserController,
  RequestAccountDeletionController,
  UpdateUserProfileController
} from '../controllers/Users/index.js';
import type {
  GetForecastController,
  GetHistoryController
} from '../controllers/Weather/index.js';

export type ContainerCradle = {
  db: Db;
  DBClient: MongoClient;
  appVersion: string;
  logger: AppLogger;
  bedPersistenceMapper: BedPersistenceMapper;
  familyPersistenceMapper: FamilyPersistenceMapper;
  anomalyPersistenceMapper: AnomalyPersistenceMapper;
  gardenInputPersistenceMapper: GardenInputPersistenceMapper;
  locationPersistenceMapper: LocationPersistenceMapper;
  plantPersistenceMapper: PlantPersistenceMapper;
  plantInstancePersistenceMapper: PlantInstancePersistenceMapper;
  userBookmarksPersistenceMapper: UserBookmarksPersistenceMapper;
  plantLikePersistenceMapper: PlantLikePersistenceMapper;
  plantRelationPersistenceMapper: PlantRelationPersistenceMapper;
  reminderPersistenceMapper: ReminderPersistenceMapper;
  seedLotPersistenceMapper: SeedLotPersistenceMapper;
  greenhousePersistenceMapper: GreenhousePersistenceMapper;
  cultivationLogEntryPersistenceMapper: CultivationLogEntryPersistenceMapper;
  cropSpatialService: CropSpatialService;
  companionEvaluationService: CompanionEvaluationService;
  cropMoveFollower: CropMoveFollower;
  cropMoveLog: CropMoveLog;
  handoverLog: HandoverLog;
  cropStartLog: CropStartLog;
  thinningLog: ThinningLog;
  logEntryComposer: LogEntryComposer;
  processedEventsRepository: ProcessedEventsRepository;
  loggedWorkReader: LoggedWorkReader;
  loggedWorkLedger: LoggedWorkLedger;
  nextWateringPlanner: NextWateringPlanner;
  loggedWorkSettlement: LoggedWorkSettlement;
  plannedWorkRecorder: PlannedWorkRecorder;
  reminderReopener: ReminderReopener;
  recordedCompletion: RecordedCompletion;
  untouchedFollowUps: UntouchedFollowUps;
  remindersClosedByEntry: RemindersClosedByEntry;
  entryDeletionFollower: EntryDeletionFollower;
  unitOfWork: UnitOfWork;
  affectedPlantsReader: AffectedPlantsReader;
  familySummaryReader: FamilySummaryReader & PlantRelationFamilySummaryReader;
  plantAnomalyListReader: PlantAnomalyListReader;
  plantRotationTraitsReader: PlantRotationTraitsReader;
  plantNameReader: PlantNameReader;
  plantSummaryReader: PlantSummaryReader;
  remedySummaryReader: RemedySummaryReader;
  mailer: Mailer;
  cacheRepository: CacheRepository;
  cacheCatalogTtlSeconds: number;
  backgroundTasks: BackgroundTasks;
  eventBus: EventBus;
  inProcessEventBus: EventBus;
  outboxRepository: OutboxRepository;
  accountNotifier: AccountNotifier;
  providerUserResolver: ProviderUserResolver;
  sessionOpener: SessionOpener;
  sessionTokenSigner: SessionTokenSigner;
  sessionCheckReader: SessionCheckReader;
  sessionClock: () => Date;
  sessionLifetimeMs: number;
  currentTermsVersion: string;
  termsOfUse: TermsOfUse;
  frontendBaseUrl: string;
  googleClientId: string;
  githubClientId: string;
  githubClientSecret: string;
  githubRedirectUri: string;
  openMeteoForecastUrl: string;
  weatherForecastTtlSeconds: number;
  weatherForecastStaleGraceSeconds: number;
  clock: () => Date;
  weatherGeohashPrecision: number;
  weatherHttpTimeoutMs: number;
  weatherHistoryMaxRangeDays: number;
  forecastProvider: ForecastProvider;
  lunarEphemeris: LunarEphemeris;
  siteWeatherReader: SiteWeatherReader;
  dependencyHeartbeatGauge: DependencyHeartbeatGauge;
  weatherHistoryRepository: WeatherHistoryRepository;
  weatherCellRepository: WeatherCellRepository;
  archiveSpendingRepository: ArchiveSpendingRepository;
  cellClimatologyRepository: CellClimatologyRepository;

  environmentArranger: DBEnvironmentArranger;
  encrypter: EncrypterTool;
  googleIdTokenVerifier: GoogleIdTokenVerifierTool;
  githubIdentityProvider: GithubIdentityProviderTool;
  oneTimeToken: OneTimeTokenTool;
  authRepository: MongoAuthRepository;
  userSessionRepository: MongoUserSessionRepository;
  familyRepository: MongoFamilyRepository;
  familyReadRepository: FamilyReadRepository;
  anomalyRepository: MongoAnomalyRepository;
  anomalyReadRepository: AnomalyReadRepository;
  gardenInputRepository: MongoGardenInputRepository;
  gardenInputReadRepository: GardenInputReadRepository;
  locationRepository: MongoLocationRepository;
  locationAccessRepository: MongoLocationAccessRepository;
  invitedEmailRepository: MongoInvitedEmailRepository;
  invitationQuotaRepository: MongoInvitationQuotaRepository;
  gardenAccess: GardenAccess;
  locationInvitationNotifier: LocationInvitationNotifier;
  accountNameReader: AccountNameReader;
  plantRepository: MongoPlantRepository;
  plantReadRepository: PlantReadRepository;
  bedRepository: MongoBedRepository;
  plantInstanceRepository: MongoPlantInstanceRepository;
  userBookmarksRepository: MongoUserBookmarksRepository;
  plantLikeRepository: MongoPlantLikeRepository;
  plantLikesCounterRepository: MongoPlantLikesCounterRepository;
  plantRelationRepository: MongoPlantRelationRepository;
  reminderRepository: MongoReminderRepository;
  seedLotRepository: MongoSeedLotRepository;
  greenhouseRepository: MongoGreenhouseRepository;
  cultivationLogEntryRepository: MongoCultivationLogEntryRepository;
  seedLotLookup: SeedLotLookup;
  sownSeedReader: SownSeedReader;
  plantRelationReadRepository: PlantRelationReadRepository;
  plantRelationQueryMapper: PlantRelationQueryMapper;
  plantQueryMapper: PlantQueryMapper;

  checkHealth: CheckHealth;
  registerUserLocal: RegisterUserLocal;
  authenticateSession: AuthenticateSession;
  loginUserLocal: LoginUserLocal;
  signOut: SignOut;
  signOutAll: SignOutAll;
  authenticateWithGoogle: AuthenticateWithGoogle;
  authenticateWithGithub: AuthenticateWithGithub;
  activateAccount: ActivateAccount;
  forgotPassword: ForgotPassword;
  resetPassword: ResetPassword;
  refreshToken: RefreshToken;
  updatePasswordLocal: UpdatePasswordLocal;
  changeUserRoles: ChangeUserRoles;
  exportPersonalData: ExportPersonalData;
  getUserProfile: GetUserProfile;
  lookupUser: LookupUser;
  requestAccountDeletion: RequestAccountDeletion;
  updateUserProfile: UpdateUserProfile;
  createFamily: CreateFamily;
  getFamilyById: GetFamilyById;
  getFamilyBySlug: GetFamilyBySlug;
  listFamilies: ListFamilies;
  updateFamily: UpdateFamily;
  getAnomalyBySlug: GetAnomalyBySlug;
  listAnomalies: ListAnomalies;
  createAnomaly: CreateAnomaly;
  updateAnomaly: UpdateAnomaly;
  deleteAnomaly: DeleteAnomaly;
  getGardenInputByIdOrSlug: GetGardenInputByIdOrSlug;
  listGardenInputs: ListGardenInputs;
  createGardenInput: CreateGardenInput;
  updateGardenInput: UpdateGardenInput;
  deleteGardenInput: DeleteGardenInput;
  createLocation: CreateLocation;
  listUserLocations: ListUserLocations;
  getLocationById: GetLocationById;
  getLocationLayout: GetLocationLayout;
  getLocationAnomalyOutlook: GetLocationAnomalyOutlook;
  getAnomalyAlertSummary: GetAnomalyAlertSummary;
  updateLocation: UpdateLocation;
  updateLocationLayout: UpdateLocationLayout;
  deleteLocation: DeleteLocation;
  completeReminder: CompleteReminder;
  correctReminderCompletion: CorrectReminderCompletion;
  createReminder: CreateReminder;
  recordCultivationLogEntry: RecordCultivationLogEntry;
  deleteCultivationLogEntry: DeleteCultivationLogEntry;
  getCultivationLogEntryById: GetCultivationLogEntryById;
  listCultivationLogEntries: ListCultivationLogEntries;
  createGreenhouse: CreateGreenhouse;
  listGreenhouses: ListGreenhouses;
  getGreenhouse: GetGreenhouse;
  updateGreenhouse: UpdateGreenhouse;
  deleteGreenhouse: DeleteGreenhouse;
  acceptLocationInvitation: AcceptLocationInvitation;
  declineLocationInvitation: DeclineLocationInvitation;
  inviteToLocation: InviteToLocation;
  listInvitedEmails: ListInvitedEmails;
  leaveLocation: LeaveLocation;
  listLocationEditors: ListLocationEditors;
  revokeLocationEditor: RevokeLocationEditor;
  withdrawInvitedEmail: WithdrawInvitedEmail;
  listReceivedInvitations: ListReceivedInvitations;
  createSeedLot: CreateSeedLot;
  listSeedLots: ListSeedLots;
  getSeedLotById: GetSeedLotById;
  updateSeedLot: UpdateSeedLot;
  deleteSeedLot: DeleteSeedLot;
  getSeedLotGerminationRatio: GetSeedLotGerminationRatio;
  getReminderById: GetReminderById;
  getReminderCompletion: GetReminderCompletion;
  previewEntryDeletion: PreviewEntryDeletion;
  undoReminderCompletion: UndoReminderCompletion;
  listUserReminders: ListUserReminders;
  updateReminder: UpdateReminder;
  deleteReminder: DeleteReminder;
  createPlant: CreatePlant;
  getPlant: GetPlant;
  listPlants: ListPlants;
  updatePlant: UpdatePlant;
  deletePlant: DeletePlant;
  createBed: CreateBed;
  copyBed: CopyBed;
  listUserBeds: ListUserBeds;
  getBedById: GetBedById;
  updateBed: UpdateBed;
  deleteBed: DeleteBed;
  handOverBed: HandOverBed;
  placePlantInstance: PlacePlantInstance;
  placePlantInstanceBatch: PlacePlantInstanceBatch;
  computeThermalProgress: ComputeThermalProgress;
  getPlantInstanceById: GetPlantInstanceById;
  listCropHistory: ListCropHistory;
  listLocationLivingCrops: ListLocationLivingCrops;
  listPlantInstances: ListPlantInstances;
  updatePlantInstance: UpdatePlantInstance;
  updatePlantInstanceBatch: UpdatePlantInstanceBatch;
  removePlantInstance: RemovePlantInstance;
  removePlantInstanceBatch: RemovePlantInstanceBatch;
  transplantPlantInstances: TransplantPlantInstances;
  handOverPlantInstances: HandOverPlantInstances;
  addPlantBookmark: AddPlantBookmark;
  removePlantBookmark: RemovePlantBookmark;
  getUserBookmarks: GetUserBookmarks;
  checkPlantBookmark: CheckPlantBookmark;
  likePlant: LikePlant;
  unlikePlant: UnlikePlant;
  checkPlantLike: CheckPlantLike;
  createPlantRelation: CreatePlantRelation;
  getPlantRelationById: GetPlantRelationById;
  listPlantRelations: ListPlantRelations;
  updatePlantRelation: UpdatePlantRelation;
  deletePlantRelation: DeletePlantRelation;
  getForecast: GetForecast;
  resolveCellForecast: ResolveCellForecast;
  getWeatherOutlook: GetWeatherOutlook;
  getCellClimatology: GetCellClimatology;
  queryHistory: QueryHistory;
  registerRequestedCell: RegisterRequestedCell;

  healthController: HealthController;
  registerUserLocalController: RegisterUserLocalController;
  loginUserLocalController: LoginUserLocalController;
  signOutController: SignOutController;
  signOutAllController: SignOutAllController;
  authenticateWithGoogleController: AuthenticateWithGoogleController;
  authenticateWithGithubController: AuthenticateWithGithubController;
  activateAccountController: ActivateAccountController;
  forgotPasswordController: ForgotPasswordController;
  resetPasswordController: ResetPasswordController;
  refreshTokenController: RefreshTokenController;
  updatePasswordLocalController: UpdatePasswordLocalController;
  changeUserRolesController: ChangeUserRolesController;
  exportPersonalDataController: ExportPersonalDataController;
  getUserProfileController: GetUserProfileController;
  lookupUserController: LookupUserController;
  requestAccountDeletionController: RequestAccountDeletionController;
  updateUserProfileController: UpdateUserProfileController;
  createFamilyController: CreateFamilyController;
  getAllFamiliesController: GetAllFamiliesController;
  getFamilyBySlugController: GetFamilyBySlugController;
  updateFamilyController: UpdateFamilyController;
  getAnomalyBySlugController: GetAnomalyBySlugController;
  getAllAnomaliesController: GetAllAnomaliesController;
  createAnomalyController: CreateAnomalyController;
  updateAnomalyController: UpdateAnomalyController;
  deleteAnomalyController: DeleteAnomalyController;
  getGardenInputByIdOrSlugController: GetGardenInputByIdOrSlugController;
  listGardenInputsController: ListGardenInputsController;
  createGardenInputController: CreateGardenInputController;
  updateGardenInputController: UpdateGardenInputController;
  deleteGardenInputController: DeleteGardenInputController;
  createLocationController: CreateLocationController;
  getUserLocationsController: GetUserLocationsController;
  getLocationByIdController: GetLocationByIdController;
  locationLayoutGetController: LocationLayoutGetController;
  getLocationAnomalyOutlookController: GetLocationAnomalyOutlookController;
  getAnomalyAlertSummaryController: GetAnomalyAlertSummaryController;
  updateLocationController: UpdateLocationController;
  locationLayoutPatchController: LocationLayoutPatchController;
  deleteLocationController: DeleteLocationController;
  completeReminderController: CompleteReminderController;
  correctReminderCompletionController: CorrectReminderCompletionController;
  createReminderController: CreateReminderController;
  createGreenhouseController: CreateGreenhouseController;
  listGreenhousesController: ListGreenhousesController;
  getGreenhouseController: GetGreenhouseController;
  updateGreenhouseController: UpdateGreenhouseController;
  deleteGreenhouseController: DeleteGreenhouseController;
  acceptLocationInvitationController: AcceptLocationInvitationController;
  declineLocationInvitationController: DeclineLocationInvitationController;
  inviteToLocationController: InviteToLocationController;
  listInvitedEmailsController: ListInvitedEmailsController;
  leaveLocationController: LeaveLocationController;
  listLocationEditorsController: ListLocationEditorsController;
  revokeLocationEditorController: RevokeLocationEditorController;
  withdrawInvitedEmailController: WithdrawInvitedEmailController;
  listReceivedInvitationsController: ListReceivedInvitationsController;
  createSeedLotController: CreateSeedLotController;
  listSeedLotsController: ListSeedLotsController;
  getSeedLotByIdController: GetSeedLotByIdController;
  updateSeedLotController: UpdateSeedLotController;
  deleteSeedLotController: DeleteSeedLotController;
  getSeedLotGerminationRatioController: GetSeedLotGerminationRatioController;
  getReminderByIdController: GetReminderByIdController;
  getReminderCompletionController: GetReminderCompletionController;
  undoReminderCompletionController: UndoReminderCompletionController;
  listRemindersController: ListRemindersController;
  updateReminderController: UpdateReminderController;
  deleteReminderController: DeleteReminderController;
  recordCultivationLogEntryController: RecordCultivationLogEntryController;
  listCultivationLogEntriesController: ListCultivationLogEntriesController;
  getCultivationLogEntryByIdController: GetCultivationLogEntryByIdController;
  deleteCultivationLogEntryController: DeleteCultivationLogEntryController;
  previewEntryDeletionController: PreviewEntryDeletionController;
  createPlantController: CreatePlantController;
  getAllPlantsController: GetAllPlantsController;
  getPlantByIdController: GetPlantByIdController;
  updatePlantController: UpdatePlantController;
  deletePlantController: DeletePlantController;
  createBedController: CreateBedController;
  copyBedController: CopyBedController;
  getUserBedsController: GetUserBedsController;
  getBedByIdController: GetBedByIdController;
  updateBedController: UpdateBedController;
  deleteBedController: DeleteBedController;
  handOverBedController: HandOverBedController;
  createPlantRelationController: CreatePlantRelationController;
  getPlantRelationByIdController: GetPlantRelationByIdController;
  listPlantRelationsController: ListPlantRelationsController;
  updatePlantRelationController: UpdatePlantRelationController;
  deletePlantRelationController: DeletePlantRelationController;
  placePlantInstanceController: PlacePlantInstanceController;
  placePlantInstanceBatchController: PlacePlantInstanceBatchController;
  getPlantInstanceByIdController: GetPlantInstanceByIdController;
  listCropHistoryController: ListCropHistoryController;
  listPlantInstancesController: ListPlantInstancesController;
  updatePlantInstanceController: UpdatePlantInstanceController;
  updatePlantInstanceBatchController: UpdatePlantInstanceBatchController;
  removePlantInstanceController: RemovePlantInstanceController;
  removePlantInstanceBatchController: RemovePlantInstanceBatchController;
  transplantPlantInstancesController: TransplantPlantInstancesController;
  handOverPlantInstancesController: HandOverPlantInstancesController;
  addPlantBookmarkController: AddPlantBookmarkController;
  removePlantBookmarkController: RemovePlantBookmarkController;
  getUserBookmarksController: GetUserBookmarksController;
  checkPlantBookmarkController: CheckPlantBookmarkController;
  likePlantController: LikePlantController;
  unlikePlantController: UnlikePlantController;
  checkPlantLikeController: CheckPlantLikeController;
  getForecastController: GetForecastController;
  getHistoryController: GetHistoryController;
};

export type AppContainer = AwilixContainer<ContainerCradle>;
