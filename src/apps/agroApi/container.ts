import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  aliasTo,
  asClass,
  asFunction,
  asValue,
  createContainer,
  InjectionMode,
  type NameAndRegistrationPair
} from 'awilix';
import type { Db, MongoClient } from 'mongodb';

import { anomalyPersistenceMapper } from '../../Contexts/Agro/Anomalies/mappers/anomalyPersistenceMapper.js';
import { bedPersistenceMapper } from '../../Contexts/Agro/Beds/mappers/bedPersistenceMapper.js';
import { userBookmarksPersistenceMapper } from '../../Contexts/Agro/Bookmarks/mappers/userBookmarksPersistenceMapper.js';
import { LogEntryComposer } from '../../Contexts/Agro/CultivationLogs/application/services/LogEntryComposer.js';
import { RecordCropMoves } from '../../Contexts/Agro/CultivationLogs/application/services/RecordCropMoves.js';
import { RecordCropStarts } from '../../Contexts/Agro/CultivationLogs/application/services/RecordCropStarts.js';
import { RecordHandover } from '../../Contexts/Agro/CultivationLogs/application/services/RecordHandover.js';
import { RecordThinnings } from '../../Contexts/Agro/CultivationLogs/application/services/RecordThinnings.js';
import { cultivationLogEntryPersistenceMapper } from '../../Contexts/Agro/CultivationLogs/mappers/cultivationLogEntryPersistenceMapper.js';
import { familyPersistenceMapper } from '../../Contexts/Agro/Families/mappers/familyPersistenceMapper.js';
import { gardenInputPersistenceMapper } from '../../Contexts/Agro/GardenInputs/mappers/gardenInputPersistenceMapperImpl.js';
import { greenhousePersistenceMapper } from '../../Contexts/Agro/Greenhouses/mappers/greenhousePersistenceMapper.js';
import { locationPersistenceMapper } from '../../Contexts/Agro/Locations/mappers/locationPersistenceMapper.js';
import { MailerLocationInvitationNotifier } from '../../Contexts/Agro/LocationSharing/application/notifications/MailerLocationInvitationNotifier.js';
import { GardenAccess } from '../../Contexts/Agro/LocationSharing/application/services/GardenAccess.js';
import { CropSpatialService } from '../../Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import { MongoSownSeedReader } from '../../Contexts/Agro/PlantInstances/infrastructure/persistence/MongoSownSeedReader.js';
import { plantInstancePersistenceMapper } from '../../Contexts/Agro/PlantInstances/mappers/plantInstancePersistenceMapper.js';
import { plantLikePersistenceMapper } from '../../Contexts/Agro/PlantLikes/mappers/plantLikePersistenceMapper.js';
import { CompanionEvaluationService } from '../../Contexts/Agro/PlantRelations/domain/services/CompanionEvaluationService.js';
import { plantRelationPersistenceMapper } from '../../Contexts/Agro/PlantRelations/mappers/plantRelationPersistenceMapper.js';
import { plantPersistenceMapper } from '../../Contexts/Agro/Plants/mappers/plantPersistenceMapper.js';
import { LoggedWorkLedger } from '../../Contexts/Agro/Reminders/application/services/LoggedWorkLedger.js';
import { LoggedWorkReader } from '../../Contexts/Agro/Reminders/application/services/LoggedWorkReader.js';
import { LoggedWorkSettlement } from '../../Contexts/Agro/Reminders/application/services/LoggedWorkSettlement.js';
import { NextWateringPlanner } from '../../Contexts/Agro/Reminders/application/services/NextWateringPlanner.js';
import { PlannedWorkRecorder } from '../../Contexts/Agro/Reminders/application/services/PlannedWorkRecorder.js';
import { RecordedCompletion } from '../../Contexts/Agro/Reminders/application/services/RecordedCompletion.js';
import { ReminderReopener } from '../../Contexts/Agro/Reminders/application/services/ReminderReopener.js';
import { RemindersClosedByEntry } from '../../Contexts/Agro/Reminders/application/services/RemindersClosedByEntry.js';
import { RemindersFollowCrops } from '../../Contexts/Agro/Reminders/application/services/RemindersFollowCrops.js';
import { UntouchedFollowUps } from '../../Contexts/Agro/Reminders/application/services/UntouchedFollowUps.js';
import { reminderPersistenceMapper } from '../../Contexts/Agro/Reminders/mappers/reminderPersistenceMapper.js';
import { seedLotPersistenceMapper } from '../../Contexts/Agro/SeedLots/mappers/seedLotPersistenceMapper.js';
import { OutlookSiteWeatherReader } from '../../Contexts/Agro/shared/infrastructure/weather/OutlookSiteWeatherReader.js';
import { MailerAccountNotifier } from '../../Contexts/Auth/application/notifications/index.js';
import {
  ProviderUserResolver,
  SessionOpener,
  SessionTokenSigner,
  TermsOfUse
} from '../../Contexts/Auth/application/services/index.js';
import { MongoAccountNameReader } from '../../Contexts/Auth/infrastructure/persistence/MongoAccountNameReader.js';
import { MongoSessionCheckReader } from '../../Contexts/Auth/infrastructure/persistence/MongoSessionCheckReader.js';
import type { CacheRepository } from '../../Contexts/shared/application/cache/index.js';
import type { Mailer } from '../../Contexts/shared/application/mailer/index.js';
import { InProcessBackgroundTasks } from '../../Contexts/shared/infrastructure/background/index.js';
import { createCache } from '../../Contexts/shared/infrastructure/cache/index.js';
import {
  InMemoryEventBusAdapter,
  OutboxEventBusAdapter
} from '../../Contexts/shared/infrastructure/eventBus/index.js';
import { createMailer } from '../../Contexts/shared/infrastructure/mailer/index.js';
import { MongoOutboxRepository } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoOutboxRepository.js';
import { MongoProcessedEventsRepository } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoProcessedEventsRepository.js';
import { MongoUnitOfWork } from '../../Contexts/shared/infrastructure/persistence/mongo/MongoUnitOfWork.js';
import {
  agroMeter,
  DependencyHeartbeatGauge
} from '../../Contexts/shared/infrastructure/telemetry/index.js';
import {
  buildLogger,
  type AppLogger
} from '../../Contexts/shared/plugins/index.js';
import { OpenMeteoForecastProvider } from '../../Contexts/Weather/Forecast/infrastructure/OpenMeteoForecastProvider.js';
import { AstronomyEngineLunarEphemeris } from '../../Contexts/Weather/shared/infrastructure/AstronomyEngineLunarEphemeris.js';
import { getEnvs } from './config/plugins/envs.plugin.js';
import { COMPONENT_ROLES } from './wiring/componentRoles.js';
import type {
  AppContainer,
  ContainerCradle
} from './wiring/ContainerCradle.js';
import { registerEventSubscribers } from './wiring/eventSubscriptions.js';
import { scanComponents } from './wiring/scanComponents.js';

export type {
  AppContainer,
  ContainerCradle
} from './wiring/ContainerCradle.js';

export type ContainerDeps = {
  db: Db;
  client: MongoClient;
  sourceRoot: string;
};

const pkg = JSON.parse(
  readFileSync(resolve(process.cwd(), 'package.json'), 'utf-8')
) as { version: string };

export function buildExplicitRegistrations({
  db,
  client
}: Pick<
  ContainerDeps,
  'db' | 'client'
>): NameAndRegistrationPair<ContainerCradle> {
  const logger = buildLogger('agroApi');
  const envs = getEnvs();

  return {
    db: asValue(db),
    DBClient: asValue(client),
    appVersion: asValue(pkg.version),
    logger: asValue<AppLogger>(logger),
    bedPersistenceMapper: asValue(bedPersistenceMapper),
    familyPersistenceMapper: asValue(familyPersistenceMapper),
    anomalyPersistenceMapper: asValue(anomalyPersistenceMapper),
    gardenInputPersistenceMapper: asValue(gardenInputPersistenceMapper),
    locationPersistenceMapper: asValue(locationPersistenceMapper),
    plantPersistenceMapper: asValue(plantPersistenceMapper),
    plantInstancePersistenceMapper: asValue(plantInstancePersistenceMapper),
    userBookmarksPersistenceMapper: asValue(userBookmarksPersistenceMapper),
    plantLikePersistenceMapper: asValue(plantLikePersistenceMapper),
    plantRelationPersistenceMapper: asValue(plantRelationPersistenceMapper),
    reminderPersistenceMapper: asValue(reminderPersistenceMapper),
    seedLotPersistenceMapper: asValue(seedLotPersistenceMapper),
    greenhousePersistenceMapper: asValue(greenhousePersistenceMapper),
    cultivationLogEntryPersistenceMapper: asValue(
      cultivationLogEntryPersistenceMapper
    ),
    cropSpatialService: asClass(CropSpatialService).singleton(),
    companionEvaluationService: asClass(CompanionEvaluationService).singleton(),
    cropMoveFollower: asClass(RemindersFollowCrops).singleton(),
    cropMoveLog: asClass(RecordCropMoves).singleton(),
    handoverLog: asClass(RecordHandover).singleton(),
    cropStartLog: asClass(RecordCropStarts).singleton(),
    thinningLog: asClass(RecordThinnings).singleton(),
    logEntryComposer: asClass(LogEntryComposer).singleton(),
    processedEventsRepository: asClass(
      MongoProcessedEventsRepository
    ).singleton(),
    loggedWorkReader: asClass(LoggedWorkReader).singleton(),
    loggedWorkLedger: asClass(LoggedWorkLedger).singleton(),
    nextWateringPlanner: asClass(NextWateringPlanner).singleton(),
    loggedWorkSettlement: asClass(LoggedWorkSettlement).singleton(),
    plannedWorkRecorder: asClass(PlannedWorkRecorder).singleton(),
    reminderReopener: asClass(ReminderReopener).singleton(),
    recordedCompletion: asClass(RecordedCompletion).singleton(),
    untouchedFollowUps: asClass(UntouchedFollowUps).singleton(),
    remindersClosedByEntry: asClass(RemindersClosedByEntry).singleton(),
    entryDeletionFollower: aliasTo('remindersClosedByEntry'),
    unitOfWork: asClass(MongoUnitOfWork).singleton(),
    affectedPlantsReader: aliasTo('plantReadRepository'),
    familySummaryReader: aliasTo('familyReadRepository'),
    plantAnomalyListReader: aliasTo('plantReadRepository'),
    plantRotationTraitsReader: aliasTo('plantReadRepository'),
    plantNameReader: aliasTo('plantReadRepository'),
    plantSummaryReader: aliasTo('plantReadRepository'),
    remedySummaryReader: aliasTo('gardenInputReadRepository'),
    gardenAccess: asClass(GardenAccess).singleton(),
    locationInvitationNotifier: asClass(
      MailerLocationInvitationNotifier
    ).singleton(),
    seedLotLookup: aliasTo('seedLotRepository'),
    sownSeedReader: asClass(MongoSownSeedReader).singleton(),
    mailer: asValue<Mailer>(
      createMailer({
        nodeEnv: envs.NODE_ENV,
        settings: {
          fromAddress: envs.MAIL_FROM_ADDRESS,
          fromName: envs.MAIL_FROM_NAME,
          resendApiKey: envs.RESEND_API_KEY,
          sendTimeoutMs: envs.MAIL_SEND_TIMEOUT_MS
        },
        logger,
        appVersion: pkg.version
      })
    ),
    cacheRepository: asValue<CacheRepository>(
      createCache({
        settings: {
          enabled: envs.CACHE_ENABLED,
          redisUrl: envs.REDIS_URL,
          backendTimeoutMs: envs.CACHE_BACKEND_TIMEOUT_MS,
          fallbackTtlSeconds: envs.CACHE_FALLBACK_TTL_SECONDS,
          fallbackMaxEntries: envs.CACHE_FALLBACK_MAX_ENTRIES
        },
        logger
      })
    ),
    cacheCatalogTtlSeconds: asValue(envs.CACHE_CATALOG_TTL_SECONDS),
    backgroundTasks: asClass(InProcessBackgroundTasks).singleton(),
    inProcessEventBus: asClass(InMemoryEventBusAdapter).singleton(),
    outboxRepository: asClass(MongoOutboxRepository).singleton(),
    eventBus: asClass(OutboxEventBusAdapter).singleton(),
    accountNameReader: asClass(MongoAccountNameReader).singleton(),
    accountNotifier: asClass(MailerAccountNotifier).singleton(),
    providerUserResolver: asClass(ProviderUserResolver).singleton(),
    sessionOpener: asClass(SessionOpener).singleton(),
    sessionTokenSigner: asClass(SessionTokenSigner).singleton(),
    sessionCheckReader: asClass(MongoSessionCheckReader).singleton(),
    // Apart from `clock`: tokens and the removal of expired sessions follow the
    // real time, also when a test fixes the day of the domain.
    sessionClock: asValue(() => new Date()),
    sessionLifetimeMs: asValue(envs.SESSION_LIFETIME_MS),
    currentTermsVersion: asValue(envs.TERMS_VERSION),
    termsOfUse: asClass(TermsOfUse).singleton(),
    frontendBaseUrl: asValue(envs.FRONTEND_BASE_URL),
    googleClientId: asValue(envs.GOOGLE_CLIENT_ID),
    githubClientId: asValue(envs.GITHUB_CLIENT_ID),
    githubClientSecret: asValue(envs.GITHUB_CLIENT_SECRET),
    githubRedirectUri: asValue(envs.GITHUB_REDIRECT_URI),
    openMeteoForecastUrl: asValue(envs.OPEN_METEO_FORECAST_URL),
    weatherForecastTtlSeconds: asValue(envs.WEATHER_FORECAST_TTL_SECONDS),
    weatherForecastStaleGraceSeconds: asValue(
      envs.WEATHER_FORECAST_STALE_GRACE_SECONDS
    ),
    clock: asValue(() => new Date()),
    weatherGeohashPrecision: asValue(envs.WEATHER_GEOHASH_PRECISION),
    weatherHttpTimeoutMs: asValue(envs.WEATHER_HTTP_TIMEOUT_MS),
    weatherHistoryMaxRangeDays: asValue(envs.WEATHER_HISTORY_MAX_RANGE_DAYS),
    forecastProvider: asFunction(
      ({
        openMeteoForecastUrl,
        weatherHttpTimeoutMs,
        logger: appLogger
      }: ContainerCradle) =>
        new OpenMeteoForecastProvider({
          forecastUrl: openMeteoForecastUrl,
          timeoutMs: weatherHttpTimeoutMs,
          logger: appLogger
        })
    ).singleton(),
    lunarEphemeris: asClass(AstronomyEngineLunarEphemeris).singleton(),
    siteWeatherReader: asClass(OutlookSiteWeatherReader).scoped(),
    dependencyHeartbeatGauge: asFunction(
      () =>
        new DependencyHeartbeatGauge({
          meter: agroMeter(),
          now: Date.now,
          dependencies: ['mongodb']
        })
    ).singleton()
  };
}

export type CreateAppContainerDeps = ContainerDeps & {
  overrides?: NameAndRegistrationPair<ContainerCradle>;
};

export async function createAppContainer({
  overrides,
  ...deps
}: CreateAppContainerDeps): Promise<AppContainer> {
  const container = createContainer<ContainerCradle>({
    injectionMode: InjectionMode.PROXY,
    strict: true
  });

  container.register(buildExplicitRegistrations(deps));

  const components = await scanComponents(deps.sourceRoot, COMPONENT_ROLES);

  for (const component of components) {
    container.register({
      [component.registrationName]: asClass(component.class).setLifetime(
        component.lifetime
      )
    });
  }

  if (overrides) {
    container.register(overrides);
  }

  registerEventSubscribers(container);

  return container;
}
