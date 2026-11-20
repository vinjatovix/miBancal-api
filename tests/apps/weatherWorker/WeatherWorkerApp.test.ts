import { describe, expect, it, jest } from '@jest/globals';
import type { MongoClient } from 'mongodb';

import type {
  CreateWeatherWorkerContainerDeps,
  WeatherWorkerContainer
} from '../../../src/apps/weatherWorker/container.js';
import { WeatherWorkerApp } from '../../../src/apps/weatherWorker/WeatherWorkerApp.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';

const buildLogger = (): AppLogger => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

const DEFAULT_CONFIG = {
  backfillIntervalMs: 21_600_000,
  archiveUrl: 'https://archive-api.open-meteo.com/v1/archive',
  httpTimeoutMs: 10_000
};

const buildHarness = (backfillPromise: Promise<void> = Promise.resolve()) => {
  let tickCallback: (() => void) | undefined;

  const scheduler = {
    start: jest.fn((_interval: number, cb: () => void) => {
      tickCallback = cb;
    }),
    stop: jest.fn()
  };

  const backfillDueCells = {
    execute: jest.fn((): Promise<void> => backfillPromise)
  };

  const close = jest.fn((): Promise<void> => Promise.resolve());
  const db = jest.fn().mockReturnValue({});
  const client = { db, close } as unknown as MongoClient;

  const connect = jest.fn((): Promise<MongoClient> => Promise.resolve(client));

  const containerDeps: CreateWeatherWorkerContainerDeps[] = [];
  const buildContainer = jest.fn(
    (deps: CreateWeatherWorkerContainerDeps): WeatherWorkerContainer => {
      containerDeps.push(deps);
      return {
        resolve: jest.fn((name: string) => {
          if (name === 'backfillDueCells') return backfillDueCells;
          if (name === 'scheduler') return scheduler;
          return undefined;
        })
      } as unknown as WeatherWorkerContainer;
    }
  );

  const logger = buildLogger();
  const app = new WeatherWorkerApp({
    logger,
    connect,
    buildContainer,
    weatherWorkerConfig: DEFAULT_CONFIG
  });

  return {
    app,
    scheduler,
    backfillDueCells,
    client,
    close,
    connect,
    buildContainer,
    containerDeps,
    logger,
    invokeTick: () => tickCallback?.()
  };
};

describe('WeatherWorkerApp', () => {
  it('connects, builds the container, starts the scheduler and runs initial tick', async () => {
    const { app, scheduler, backfillDueCells, connect, buildContainer } =
      buildHarness();

    await app.start();

    expect(connect).toHaveBeenCalledTimes(1);
    expect(buildContainer).toHaveBeenCalledTimes(1);
    expect(scheduler.start).toHaveBeenCalledWith(
      DEFAULT_CONFIG.backfillIntervalMs,
      expect.any(Function)
    );
    expect(backfillDueCells.execute).toHaveBeenCalledTimes(1);
  });

  it('stops the scheduler and closes the database connection on stop', async () => {
    const { app, scheduler, close } = buildHarness();

    await app.start();
    await app.stop();

    expect(scheduler.stop).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('ticks the backfill use case when the scheduler invokes its callback', async () => {
    const { app, backfillDueCells, invokeTick } = buildHarness();

    await app.start();
    invokeTick();

    expect(backfillDueCells.execute).toHaveBeenCalledTimes(2);
  });

  it('logs an error when a backfill tick rejects without unhandled rejection', async () => {
    const tickFailure = new Error('Archive API offline');
    const { app, logger } = buildHarness(Promise.reject(tickFailure));

    await app.start();
    await new Promise((resolve) => setImmediate(resolve));

    expect(logger.error).toHaveBeenCalledWith(
      'Weather backfill tick failed',
      tickFailure
    );
  });
});
