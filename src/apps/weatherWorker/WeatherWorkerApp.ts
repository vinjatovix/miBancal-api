import type { MongoClient } from 'mongodb';

import type { IntervalWatchdogScheduler } from '../../Contexts/shared/infrastructure/outbox/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import type { RefreshDueClimatologies } from '../../Contexts/Weather/Climatology/application/RefreshDueClimatologies.js';
import type { BackfillDueCells } from '../../Contexts/Weather/History/application/BackfillDueCells.js';
import {
  DBClientFactory,
  DBConfigFactory
} from '../../shared/infrastructure/persistence/index.js';
import {
  getWeatherWorkerConfig,
  type WeatherWorkerConfig
} from './config/weatherWorkerConfig.js';
import {
  createWeatherWorkerContainer,
  type CreateWeatherWorkerContainerDeps,
  type WeatherWorkerContainer
} from './container.js';

export type WeatherWorkerAppDependencies = {
  logger: AppLogger;
  connect?: () => Promise<MongoClient>;
  buildContainer?: (
    deps: CreateWeatherWorkerContainerDeps
  ) => WeatherWorkerContainer;
  weatherWorkerConfig?: WeatherWorkerConfig;
};

export class WeatherWorkerApp {
  private readonly logger: AppLogger;
  private readonly connect: () => Promise<MongoClient>;
  private readonly buildContainer: (
    deps: CreateWeatherWorkerContainerDeps
  ) => WeatherWorkerContainer;
  private readonly weatherWorkerConfig: WeatherWorkerConfig;

  private client?: MongoClient;
  private scheduler?: IntervalWatchdogScheduler;
  private backfillDueCells?: BackfillDueCells;
  private refreshDueClimatologies?: RefreshDueClimatologies;
  private running = false;

  constructor({
    logger,
    connect,
    buildContainer,
    weatherWorkerConfig
  }: WeatherWorkerAppDependencies) {
    this.logger = logger;
    this.connect =
      connect ??
      (() =>
        DBClientFactory.createClient(
          'weatherWorker',
          DBConfigFactory.createConfig()
        ));
    this.buildContainer = buildContainer ?? createWeatherWorkerContainer;
    this.weatherWorkerConfig = weatherWorkerConfig ?? getWeatherWorkerConfig();
  }

  public async start(): Promise<void> {
    this.client = await this.connect();
    const container = this.buildContainer({
      db: this.client.db(),
      client: this.client,
      logger: this.logger,
      weatherWorkerConfig: this.weatherWorkerConfig
    });
    this.backfillDueCells = container.resolve('backfillDueCells');
    this.refreshDueClimatologies = container.resolve('refreshDueClimatologies');
    this.scheduler = container.resolve('scheduler');

    this.logger.info(
      `Weather worker started; backfilling ERA5 history every ${this.weatherWorkerConfig.backfillIntervalMs} ms`
    );
    this.scheduler.start(this.weatherWorkerConfig.backfillIntervalMs, () =>
      this.tick()
    );
    this.tick();
  }

  public async stop(): Promise<void> {
    if (this.scheduler) {
      this.scheduler.stop();
      this.logger.info('Weather worker scheduler stopped');
    }

    if (this.client) {
      await this.client.close();
      this.logger.info('Weather worker database connection closed');
    }
  }

  private tick(): void {
    if (this.running) {
      this.logger.info('Weather worker run still in progress; tick skipped');
      return;
    }
    this.running = true;
    void this.run().finally(() => {
      this.running = false;
    });
  }

  private async run(): Promise<void> {
    try {
      await this.backfillDueCells?.execute();
    } catch (error: unknown) {
      this.logger.error('Weather backfill tick failed', error);
    }
    try {
      await this.refreshDueClimatologies?.execute();
    } catch (error: unknown) {
      this.logger.error('Weather climatology refresh failed', error);
    }
  }
}
