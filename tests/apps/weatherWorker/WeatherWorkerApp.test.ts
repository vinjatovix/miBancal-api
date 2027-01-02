import type { MongoClient } from 'mongodb';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type {
  CreateWeatherWorkerContainerDeps,
  WeatherWorkerContainer
} from '../../../src/apps/weatherWorker/container.js';
import { WeatherWorkerApp } from '../../../src/apps/weatherWorker/WeatherWorkerApp.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';

const buildLogger = (): AppLogger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

const DEFAULT_CONFIG = {
  backfillIntervalMs: 21_600_000,
  archiveUrl: 'https://archive-api.open-meteo.com/v1/archive',
  httpTimeoutMs: 10_000,
  archiveChunkDays: 90,
  archiveBudget: { perMinute: 300, perHour: 2_500, perDay: 5_000 },
  runMaxDurationMs: 18_000_000
};

const SHORT_RUN_LIMIT_MS = 60_000;

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

const pendingRun = () => {
  let finish: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return { promise, finish: () => finish() };
};

const failingLater = () => {
  let fail: (error: Error) => void = (_error: Error) => undefined;
  const promise = new Promise<void>((_resolve, reject) => {
    fail = reject;
  });
  return { promise, fail: (error: Error) => fail(error) };
};

const deferredConnection = () => {
  let deliver: (client: MongoClient) => void = (_client: MongoClient) =>
    undefined;
  const promise = new Promise<MongoClient>((resolve) => {
    deliver = resolve;
  });
  return { promise, deliver: (client: MongoClient) => deliver(client) };
};

const neverSettles = (): Promise<void> => new Promise<void>(() => undefined);

const buildHarness = (
  runBackfill: () => Promise<void> = () => Promise.resolve(),
  runMaxDurationMs: number = DEFAULT_CONFIG.runMaxDurationMs
) => {
  let tickCallback: (() => void) | undefined;

  const scheduler = {
    start: vi.fn((_interval: number, cb: () => void) => {
      tickCallback = cb;
    }),
    stop: vi.fn()
  };

  const order: string[] = [];
  const backfillDueCells = {
    execute: vi.fn(() => {
      order.push('backfill');
      return runBackfill();
    })
  };
  const refreshDueClimatologies = {
    execute: vi.fn((): Promise<void> => {
      order.push('refresh');
      return Promise.resolve();
    })
  };

  const close = vi.fn((): Promise<void> => Promise.resolve());
  const db = vi.fn().mockReturnValue({});
  const client = { db, close } as unknown as MongoClient;

  const connect = vi.fn((): Promise<MongoClient> => Promise.resolve(client));

  const resolve = vi.fn((name: string) => {
    if (name === 'backfillDueCells') return backfillDueCells;
    if (name === 'refreshDueClimatologies') {
      return refreshDueClimatologies;
    }
    if (name === 'scheduler') return scheduler;
    return undefined;
  });

  const containerDeps: CreateWeatherWorkerContainerDeps[] = [];
  const buildContainer = vi.fn(
    (deps: CreateWeatherWorkerContainerDeps): WeatherWorkerContainer => {
      containerDeps.push(deps);
      return { resolve } as unknown as WeatherWorkerContainer;
    }
  );

  const logger = buildLogger();
  const app = new WeatherWorkerApp({
    logger,
    connect,
    buildContainer,
    weatherWorkerConfig: { ...DEFAULT_CONFIG, runMaxDurationMs }
  });

  return {
    app,
    scheduler,
    backfillDueCells,
    refreshDueClimatologies,
    order,
    client,
    close,
    connect,
    buildContainer,
    containerDeps,
    resolve,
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
    await flushPromises();
    invokeTick();

    expect(backfillDueCells.execute).toHaveBeenCalledTimes(2);
  });

  it('logs an error when a backfill tick rejects without unhandled rejection', async () => {
    const tickFailure = new Error('Archive API offline');
    const { app, logger } = buildHarness(() => Promise.reject(tickFailure));

    await app.start();
    await new Promise((resolve) => setImmediate(resolve));

    expect(logger.error).toHaveBeenCalledWith(
      'Weather backfill tick failed',
      tickFailure
    );
  });

  it('skips a tick that fires while the previous run is still going', async () => {
    const run = pendingRun();
    const { app, backfillDueCells, logger, invokeTick } = buildHarness(
      () => run.promise
    );

    await app.start();
    invokeTick();

    expect(backfillDueCells.execute).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      'Weather worker run still in progress; tick skipped'
    );
    run.finish();
    await flushPromises();
  });

  it('runs the next tick normally once the previous run has ended', async () => {
    const run = pendingRun();
    const { app, backfillDueCells, invokeTick } = buildHarness(
      () => run.promise
    );

    await app.start();
    run.finish();
    await flushPromises();
    invokeTick();

    expect(backfillDueCells.execute).toHaveBeenCalledTimes(2);
  });

  it('refreshes the typical temperatures after the backfill in the same run', async () => {
    const { app, order, logger } = buildHarness();

    await app.start();
    await flushPromises();

    expect(order).toEqual(['backfill', 'refresh']);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('refreshes the typical temperatures even when the backfill rejects', async () => {
    const { app, refreshDueClimatologies } = buildHarness(() =>
      Promise.reject(new Error('Archive API offline'))
    );

    await app.start();
    await flushPromises();

    expect(refreshDueClimatologies.execute).toHaveBeenCalledTimes(1);
  });

  it('logs an error when the refresh of the typical temperatures rejects', async () => {
    const refreshFailure = new Error('Climatology store offline');
    const { app, refreshDueClimatologies, logger } = buildHarness();
    refreshDueClimatologies.execute.mockImplementationOnce(() =>
      Promise.reject(refreshFailure)
    );

    await app.start();
    await flushPromises();

    expect(logger.error).toHaveBeenCalledWith(
      'Weather climatology refresh failed',
      refreshFailure
    );
  });

  it('frees the next tick after a run that rejects', async () => {
    const { app, backfillDueCells, invokeTick } = buildHarness(() =>
      Promise.reject(new Error('Archive API offline'))
    );

    await app.start();
    await flushPromises();
    invokeTick();

    expect(backfillDueCells.execute).toHaveBeenCalledTimes(2);
  });
});

describe('WeatherWorkerApp one-shot run', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs the backfill then the climatology refresh once and closes the connection, reporting success', async () => {
    const { app, order, close } = buildHarness();

    const outcome = await app.runOnce();

    expect(order).toEqual(['backfill', 'refresh']);
    expect(close).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('succeeded');
  });

  it('still refreshes the climatologies and closes the connection when the backfill fails, reporting failure', async () => {
    const backfillFailure = new Error('Archive API offline');
    const { app, refreshDueClimatologies, close, logger } = buildHarness(() =>
      Promise.reject(backfillFailure)
    );

    const outcome = await app.runOnce();

    expect(logger.error).toHaveBeenCalledWith(
      'Weather backfill tick failed',
      backfillFailure
    );
    expect(refreshDueClimatologies.execute).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('failed');
  });

  it('closes the connection and reports failure when the climatology refresh fails', async () => {
    const refreshFailure = new Error('Climatology store offline');
    const { app, refreshDueClimatologies, close, logger } = buildHarness();
    refreshDueClimatologies.execute.mockImplementationOnce(() =>
      Promise.reject(refreshFailure)
    );

    const outcome = await app.runOnce();

    expect(logger.error).toHaveBeenCalledWith(
      'Weather climatology refresh failed',
      refreshFailure
    );
    expect(close).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('failed');
  });

  it('runs no step and reports failure when the database cannot be reached', async () => {
    const connectionFailure = new Error('Mongo unreachable');
    const {
      app,
      connect,
      buildContainer,
      backfillDueCells,
      refreshDueClimatologies,
      close,
      logger
    } = buildHarness();
    connect.mockImplementationOnce(() => Promise.reject(connectionFailure));

    const outcome = await app.runOnce();

    expect(buildContainer).not.toHaveBeenCalled();
    expect(backfillDueCells.execute).not.toHaveBeenCalled();
    expect(refreshDueClimatologies.execute).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('could not connect'),
      connectionFailure
    );
    expect(outcome).toBe('failed');
  });

  it('closes the connection and reports failure when building the run components fails', async () => {
    const buildFailure = new Error('Container wiring broken');
    const { app, buildContainer, backfillDueCells, close, logger } =
      buildHarness();
    buildContainer.mockImplementationOnce(() => {
      throw buildFailure;
    });

    const outcome = await app.runOnce();

    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('failed unexpectedly'),
      buildFailure
    );
    expect(backfillDueCells.execute).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('failed');
  });

  it('never starts the periodic schedule', async () => {
    const { app, resolve, scheduler } = buildHarness();

    await app.runOnce();

    expect(resolve).not.toHaveBeenCalledWith('scheduler');
    expect(scheduler.start).not.toHaveBeenCalled();
  });

  it('reports failure when closing the connection fails', async () => {
    const closeFailure = new Error('Socket already gone');
    const { app, close, logger } = buildHarness();
    close.mockImplementationOnce(() => Promise.reject(closeFailure));

    const outcome = await app.runOnce();

    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('could not close'),
      closeFailure
    );
    expect(outcome).toBe('failed');
  });

  it('logs the start and a successful end with its duration', async () => {
    const { app, logger } = buildHarness();

    await app.runOnce();

    expect(logger.info).toHaveBeenCalledWith('Weather one-shot run started');
    expect(logger.info).toHaveBeenCalledWith('Weather one-shot run ended', {
      outcome: 'succeeded',
      durationSeconds: expect.any(Number) as unknown
    });
  });

  it('logs a failed end at error level', async () => {
    const { app, logger } = buildHarness(() =>
      Promise.reject(new Error('Archive API offline'))
    );

    await app.runOnce();

    expect(logger.error).toHaveBeenCalledWith(
      'Weather one-shot run ended',
      undefined,
      { outcome: 'failed', durationSeconds: expect.any(Number) as unknown }
    );
  });

  it('stops at the maximum run duration, closes the connection at once and reports failure', async () => {
    vi.useFakeTimers({ toNotFake: ['setImmediate'] });
    const { app, close, refreshDueClimatologies, logger } = buildHarness(
      neverSettles,
      SHORT_RUN_LIMIT_MS
    );

    const run = app.runOnce();
    await vi.advanceTimersByTimeAsync(SHORT_RUN_LIMIT_MS);
    const outcome = await run;

    expect(logger.warn).toHaveBeenCalledWith(
      'Weather one-shot run stopped',
      undefined,
      { reason: expect.stringContaining('maximum run duration') as unknown }
    );
    expect(close).toHaveBeenCalledTimes(1);
    expect(refreshDueClimatologies.execute).not.toHaveBeenCalled();
    expect(outcome).toBe('failed');
  });

  it('clears the maximum duration timer when the run ends normally', async () => {
    vi.useFakeTimers({ toNotFake: ['setImmediate'] });
    const { app } = buildHarness(undefined, SHORT_RUN_LIMIT_MS);

    await app.runOnce();

    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts no further step when the step in progress fails after the run was stopped', async () => {
    vi.useFakeTimers({ toNotFake: ['setImmediate'] });
    const backfill = failingLater();
    const { app, refreshDueClimatologies } = buildHarness(
      () => backfill.promise,
      SHORT_RUN_LIMIT_MS
    );

    const run = app.runOnce();
    await vi.advanceTimersByTimeAsync(SHORT_RUN_LIMIT_MS);
    await run;
    backfill.fail(new Error('Connection closed'));
    await flushPromises();

    expect(refreshDueClimatologies.execute).not.toHaveBeenCalled();
  });

  it('stops on interrupt without waiting for the step in progress', async () => {
    const { app, close, logger } = buildHarness(neverSettles);

    const run = app.runOnce();
    await flushPromises();
    app.interrupt('SIGTERM');
    const outcome = await run;

    expect(logger.warn).toHaveBeenCalledWith(
      'Weather one-shot run stopped',
      undefined,
      { reason: expect.stringContaining('SIGTERM') as unknown }
    );
    expect(close).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('failed');
  });

  it('closes the connection only once on repeated interrupts', async () => {
    const { app, close, logger } = buildHarness(neverSettles);

    const run = app.runOnce();
    await flushPromises();
    app.interrupt('SIGTERM');
    app.interrupt('SIGINT');
    await run;

    expect(close).toHaveBeenCalledTimes(1);
    expect(vi.mocked(logger.warn).mock.calls).toEqual([
      [
        'Weather one-shot run stopped',
        undefined,
        { reason: expect.stringContaining('SIGTERM') as unknown }
      ]
    ]);
  });

  it('closes a connection that arrives after an interrupt', async () => {
    const connection = deferredConnection();
    const { app, connect, client, close, buildContainer } = buildHarness();
    connect.mockImplementationOnce(() => connection.promise);

    const run = app.runOnce();
    app.interrupt('SIGTERM');
    const outcome = await run;
    connection.deliver(client);
    await flushPromises();

    expect(buildContainer).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('failed');
  });
});
