import {
  asClass,
  asFunction,
  asValue,
  type AwilixContainer,
  createContainer,
  InjectionMode
} from 'awilix';
import type { Db, MongoClient } from 'mongodb';

import { IntervalWatchdogScheduler } from '../../Contexts/shared/infrastructure/outbox/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import { BackfillDueCells } from '../../Contexts/Weather/History/application/BackfillDueCells.js';
import type {
  WeatherArchiveProvider,
  WeatherCellRepository,
  WeatherHistoryRepository
} from '../../Contexts/Weather/History/domain/index.js';
import { OpenMeteoArchiveProvider } from '../../Contexts/Weather/History/infrastructure/OpenMeteoArchiveProvider.js';
import { MongoWeatherCellRepository } from '../../Contexts/Weather/History/infrastructure/persistence/MongoWeatherCellRepository.js';
import { MongoWeatherHistoryRepository } from '../../Contexts/Weather/History/infrastructure/persistence/MongoWeatherHistoryRepository.js';
import type { WeatherWorkerConfig } from './config/weatherWorkerConfig.js';

export type WeatherWorkerContainerCradle = {
  db: Db;
  DBClient: MongoClient;
  logger: AppLogger;
  weatherWorkerConfig: WeatherWorkerConfig;
  clock: () => Date;
  weatherArchiveProvider: WeatherArchiveProvider;
  weatherHistoryRepository: WeatherHistoryRepository;
  weatherCellRepository: WeatherCellRepository;
  backfillDueCells: BackfillDueCells;
  scheduler: IntervalWatchdogScheduler;
};

export type WeatherWorkerContainer =
  AwilixContainer<WeatherWorkerContainerCradle>;

export type CreateWeatherWorkerContainerDeps = {
  db: Db;
  client: MongoClient;
  logger: AppLogger;
  weatherWorkerConfig: WeatherWorkerConfig;
};

export function createWeatherWorkerContainer({
  db,
  client,
  logger,
  weatherWorkerConfig
}: CreateWeatherWorkerContainerDeps): WeatherWorkerContainer {
  const container = createContainer<WeatherWorkerContainerCradle>({
    injectionMode: InjectionMode.PROXY,
    strict: true
  });

  container.register({
    db: asValue(db),
    DBClient: asValue(client),
    logger: asValue(logger),
    weatherWorkerConfig: asValue(weatherWorkerConfig),
    clock: asValue(() => new Date()),
    weatherArchiveProvider: asFunction(
      ({
        weatherWorkerConfig: config,
        logger: appLogger
      }: WeatherWorkerContainerCradle) =>
        new OpenMeteoArchiveProvider({
          archiveUrl: config.archiveUrl,
          timeoutMs: config.httpTimeoutMs,
          logger: appLogger
        })
    ).singleton(),
    weatherHistoryRepository: asClass(
      MongoWeatherHistoryRepository
    ).singleton(),
    weatherCellRepository: asClass(MongoWeatherCellRepository).singleton(),
    backfillDueCells: asClass(BackfillDueCells).singleton(),
    scheduler: asClass(IntervalWatchdogScheduler).singleton()
  });

  return container;
}
