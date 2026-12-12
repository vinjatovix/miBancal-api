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

export type WeatherRunOutcome = 'succeeded' | 'failed';

type WeatherRunStep = 'backfill' | 'climatologyRefresh';

type OneShotSettlement =
  { kind: 'completed'; healthy: boolean } | { kind: 'stopped'; reason: string };

const WEATHER_RUN_STEPS: readonly WeatherRunStep[] = [
  'backfill',
  'climatologyRefresh'
];

const STEP_FAILURE_MESSAGES: Record<WeatherRunStep, string> = {
  backfill: 'Weather backfill tick failed',
  climatologyRefresh: 'Weather climatology refresh failed'
};

const MS_PER_SECOND = 1000;

const RUN_ENDED = 'Weather one-shot run ended';

export class WeatherWorkerApp {
  private readonly logger: AppLogger;
  private readonly connect: () => Promise<MongoClient>;
  private readonly buildContainer: (
    deps: CreateWeatherWorkerContainerDeps
  ) => WeatherWorkerContainer;
  private readonly weatherWorkerConfig: WeatherWorkerConfig;

  private client?: MongoClient | undefined;
  private scheduler?: IntervalWatchdogScheduler;
  private backfillDueCells?: BackfillDueCells;
  private refreshDueClimatologies?: RefreshDueClimatologies;
  private running = false;
  private stopReason?: string;
  private settleStop: (reason: string) => void = () => undefined;
  private readonly stopped = new Promise<string>((resolve) => {
    this.settleStop = resolve;
  });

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

  public async runOnce(): Promise<WeatherRunOutcome> {
    this.logger.info('Weather one-shot run started');
    const startedAt = Date.now();
    const maxDurationTimer = this.armMaxDurationTimer();

    const outcome = await this.runUntilDoneOrStopped();

    clearTimeout(maxDurationTimer);
    this.logRunEnd(outcome, startedAt);
    return outcome;
  }

  public interrupt(reason: string): void {
    this.requestStop(`received ${reason}`);
  }

  private requestStop(reason: string): void {
    if (this.stopReason !== undefined) return;
    this.stopReason = reason;
    this.settleStop(reason);
  }

  private armMaxDurationTimer(): NodeJS.Timeout {
    const { runMaxDurationMs } = this.weatherWorkerConfig;
    return setTimeout(() => {
      this.requestStop(
        `reached the maximum run duration of ${runMaxDurationMs} ms`
      );
    }, runMaxDurationMs);
  }

  private async runUntilDoneOrStopped(): Promise<WeatherRunOutcome> {
    const work = this.connectAndRunSteps().then(
      (healthy): OneShotSettlement => ({ kind: 'completed', healthy })
    );
    const stop = this.stopped.then((reason): OneShotSettlement => ({
      kind: 'stopped',
      reason
    }));

    const settlement = await Promise.race([work, stop]);

    if (settlement.kind === 'stopped') {
      this.logger.warn('Weather one-shot run stopped', undefined, {
        reason: settlement.reason
      });
      await this.closeOneShotConnection();
      return 'failed';
    }

    const closed = await this.closeOneShotConnection();
    return settlement.healthy && closed ? 'succeeded' : 'failed';
  }

  private async connectAndRunSteps(): Promise<boolean> {
    try {
      const client = await this.connectForOneShot();
      if (!client) return false;
      if (this.stopReason !== undefined) {
        await this.closeClient(client);
        return false;
      }
      this.prepareOneShotUseCases(client);
      const failedSteps = await this.runSteps();
      return failedSteps.length === 0;
    } catch (error: unknown) {
      this.logger.error('Weather one-shot run failed unexpectedly', error);
      return false;
    }
  }

  private async connectForOneShot(): Promise<MongoClient | undefined> {
    try {
      return await this.connect();
    } catch (error: unknown) {
      this.logger.error(
        'Weather one-shot run could not connect to the database',
        error
      );
      return undefined;
    }
  }

  private prepareOneShotUseCases(client: MongoClient): void {
    this.client = client;
    const container = this.buildContainer({
      db: client.db(),
      client,
      logger: this.logger,
      weatherWorkerConfig: this.weatherWorkerConfig
    });
    this.backfillDueCells = container.resolve('backfillDueCells');
    this.refreshDueClimatologies = container.resolve('refreshDueClimatologies');
  }

  private async closeOneShotConnection(): Promise<boolean> {
    const client = this.client;
    this.client = undefined;
    if (!client) return true;
    return this.closeClient(client);
  }

  private async closeClient(client: MongoClient): Promise<boolean> {
    try {
      await client.close();
      return true;
    } catch (error: unknown) {
      this.logger.error(
        'Weather one-shot run could not close the database connection',
        error
      );
      return false;
    }
  }

  private logRunEnd(outcome: WeatherRunOutcome, startedAt: number): void {
    const fields = {
      outcome,
      durationSeconds: Number(
        ((Date.now() - startedAt) / MS_PER_SECOND).toFixed(1)
      )
    };
    if (outcome === 'succeeded') {
      this.logger.info(RUN_ENDED, fields);
    } else {
      this.logger.error(RUN_ENDED, undefined, fields);
    }
  }

  private tick(): void {
    if (this.running) {
      this.logger.info('Weather worker run still in progress; tick skipped');
      return;
    }
    this.running = true;
    void this.runSteps().finally(() => {
      this.running = false;
    });
  }

  private async runSteps(): Promise<WeatherRunStep[]> {
    const failedSteps: WeatherRunStep[] = [];
    for (const step of WEATHER_RUN_STEPS) {
      if (this.stopReason !== undefined) break;
      const succeeded = await this.runStep(step);
      if (!succeeded) failedSteps.push(step);
    }
    return failedSteps;
  }

  private async runStep(step: WeatherRunStep): Promise<boolean> {
    try {
      await this.useCaseFor(step)?.execute();
      return true;
    } catch (error: unknown) {
      this.logger.error(STEP_FAILURE_MESSAGES[step], error);
      return false;
    }
  }

  private useCaseFor(
    step: WeatherRunStep
  ): BackfillDueCells | RefreshDueClimatologies | undefined {
    const useCases: Record<
      WeatherRunStep,
      BackfillDueCells | RefreshDueClimatologies | undefined
    > = {
      backfill: this.backfillDueCells,
      climatologyRefresh: this.refreshDueClimatologies
    };
    return useCases[step];
  }
}
