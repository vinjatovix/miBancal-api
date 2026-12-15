import { setTimeout as sleep } from 'node:timers/promises';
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
import { RefreshDueClimatologies } from '../../Contexts/Weather/Climatology/application/RefreshDueClimatologies.js';
import type { CellClimatologyRepository } from '../../Contexts/Weather/Climatology/domain/index.js';
import { MongoCellClimatologyRepository } from '../../Contexts/Weather/Climatology/infrastructure/persistence/MongoCellClimatologyRepository.js';
import { ArchiveSpendingGate } from '../../Contexts/Weather/History/application/ArchiveSpendingGate.js';
import { BackfillDueCells } from '../../Contexts/Weather/History/application/BackfillDueCells.js';
import type {
  ArchiveBudgetLimits,
  ArchiveSpendingRepository,
  WeatherArchiveProvider,
  WeatherCellRepository,
  WeatherHistoryRepository
} from '../../Contexts/Weather/History/domain/index.js';
import { OpenMeteoArchiveProvider } from '../../Contexts/Weather/History/infrastructure/OpenMeteoArchiveProvider.js';
import { MongoArchiveSpendingRepository } from '../../Contexts/Weather/History/infrastructure/persistence/MongoArchiveSpendingRepository.js';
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
  archiveSpendingRepository: ArchiveSpendingRepository;
  sleep: (ms: number) => Promise<void>;
  archiveBudgetLimits: ArchiveBudgetLimits;
  archiveChunkDays: number;
  archiveSpendingGate: ArchiveSpendingGate;
  backfillDueCells: BackfillDueCells;
  cellClimatologyRepository: CellClimatologyRepository;
  refreshDueClimatologies: RefreshDueClimatologies;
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
    archiveSpendingRepository: asClass(
      MongoArchiveSpendingRepository
    ).singleton(),
    sleep: asValue((ms: number): Promise<void> => sleep(ms)),
    archiveBudgetLimits: asValue(weatherWorkerConfig.archiveBudget),
    archiveChunkDays: asValue(weatherWorkerConfig.archiveChunkDays),
    archiveSpendingGate: asClass(ArchiveSpendingGate).singleton(),
    backfillDueCells: asClass(BackfillDueCells).singleton(),
    cellClimatologyRepository: asClass(
      MongoCellClimatologyRepository
    ).singleton(),
    refreshDueClimatologies: asClass(RefreshDueClimatologies).singleton(),
    scheduler: asClass(IntervalWatchdogScheduler).singleton()
  });

  return container;
}
