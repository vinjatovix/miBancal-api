import { EventEmitter } from 'node:events';

import type { MongoClient } from 'mongodb';

import type {
  CreateWorkerContainerDeps,
  WorkerContainer
} from '../../../src/apps/outboxWorker/container.js';
import { OutboxWorkerApp } from '../../../src/apps/outboxWorker/OutboxWorkerApp.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';
import { settle } from '../../Contexts/shared/application/outbox/__fixtures__/manualScheduler.js';
import { buildFakeHeartbeatGauge } from '../../Contexts/shared/infrastructure/telemetry/__fixtures__/fakeHeartbeatGauge.js';

const buildLogger = (): AppLogger => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

const WORKER_CONFIG = {
  OUTBOX_WORKER_FALLBACK_BATCH_SIZE: 100,
  OUTBOX_WORKER_RECONNECT_INITIAL_MS: 500,
  OUTBOX_WORKER_RECONNECT_MAX_MS: 5000,
  OUTBOX_WORKER_SWEEP_INTERVAL_MS: 30000,
  OUTBOX_WORKER_SWEEP_MARGIN_MS: 10000,
  OUTBOX_WORKER_WATCHDOG_INTERVAL_MS: 5000,
  OUTBOX_WORKER_STALL_TIMEOUT_MS: 30000,
  watchdog: {
    intervalMs: 5000,
    stallTimeoutMs: 30000
  },
  kafka: {
    brokers: ['localhost:9092'],
    topic: 'agro.domain.events',
    clientId: 'agro-outbox-worker-test',
    acks: 'all',
    topicPartitions: 6,
    replicationFactor: 1,
    producerRetries: 5,
    producerRetryBackoffMs: 300
  }
};

const buildHarness = () => {
  const tailer = {
    start: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    stop: jest.fn<Promise<void>, []>().mockResolvedValue(undefined)
  };

  const watchdog = {
    start: jest.fn<void, []>(),
    stop: jest.fn<void, []>()
  };

  const sweeper = {
    start: jest.fn<void, []>(),
    stop: jest.fn<Promise<void>, []>().mockResolvedValue(undefined)
  };

  const lagGauge = {
    start: jest.fn<void, []>(),
    stop: jest.fn<void, []>()
  };

  const eventForwarder = {
    forward: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    connect: jest.fn<Promise<void>, []>().mockResolvedValue(undefined),
    disconnect: jest.fn<Promise<void>, []>().mockResolvedValue(undefined)
  };

  const heartbeatGauge = buildFakeHeartbeatGauge();

  const close = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
  const db = jest.fn().mockReturnValue({});
  const clientEvents = new EventEmitter();
  const client = Object.assign(clientEvents, {
    db,
    close
  }) as unknown as MongoClient;

  const connect = jest.fn<Promise<MongoClient>, []>().mockResolvedValue(client);

  const containerDeps: CreateWorkerContainerDeps[] = [];
  const buildContainer = jest.fn(
    (deps: CreateWorkerContainerDeps): WorkerContainer => {
      containerDeps.push(deps);
      return {
        resolve: jest.fn().mockImplementation((name: string) => {
          if (name === 'outboxTailer') return tailer;
          if (name === 'watchdog') return watchdog;
          if (name === 'pendingEventSweeper') return sweeper;
          if (name === 'eventForwarder') return eventForwarder;
          if (name === 'outboxLagGauge') return lagGauge;
          if (name === 'dependencyHeartbeatGauge') return heartbeatGauge;
          return undefined;
        })
      } as unknown as WorkerContainer;
    }
  );

  const app = new OutboxWorkerApp({
    logger: buildLogger(),
    connect,
    buildContainer,
    workerConfig: WORKER_CONFIG
  });

  return {
    app,
    tailer,
    watchdog,
    sweeper,
    lagGauge,
    heartbeatGauge,
    clientEvents,
    eventForwarder,
    client,
    close,
    connect,
    buildContainer,
    containerDeps
  };
};

describe('OutboxWorkerApp', () => {
  it('connects, builds the container, starts the tailer and arms the watchdog', async () => {
    const { app, tailer, watchdog, connect, buildContainer } = buildHarness();

    await app.start();

    expect(connect).toHaveBeenCalledTimes(1);
    expect(buildContainer).toHaveBeenCalledTimes(1);
    expect(tailer.start).toHaveBeenCalledTimes(1);
    expect(watchdog.start).toHaveBeenCalledTimes(1);
    const tailerOrder = tailer.start.mock.invocationCallOrder[0] ?? Infinity;
    const watchdogOrder =
      watchdog.start.mock.invocationCallOrder[0] ?? Infinity;
    expect(tailerOrder).toBeLessThan(watchdogOrder);
  });

  it('connects the Kafka forwarder (producer + topic ensure) before starting the tailer', async () => {
    const { app, tailer, eventForwarder } = buildHarness();

    await app.start();

    expect(eventForwarder.connect).toHaveBeenCalledTimes(1);
    const connectOrder =
      eventForwarder.connect.mock.invocationCallOrder[0] ?? Infinity;
    const tailerOrder = tailer.start.mock.invocationCallOrder[0] ?? Infinity;
    expect(connectOrder).toBeLessThan(tailerOrder);
  });

  it('wires no HTTP/Express dependency into the container', async () => {
    const { app, containerDeps } = buildHarness();

    await app.start();

    expect(
      Object.keys(containerDeps[0] ?? {}).sort((a, b) => a.localeCompare(b))
    ).toEqual(['client', 'db', 'logger', 'workerConfig']);
  });

  it('starts the search after connecting the Kafka forwarder', async () => {
    const { app, sweeper, eventForwarder } = buildHarness();
    const steps: string[] = [];
    eventForwarder.connect.mockImplementation(async () => {
      await settle();
      steps.push('Kafka connected');
    });
    sweeper.start.mockImplementation(() => {
      steps.push('search started');
    });

    await app.start();

    expect(steps).toEqual(['Kafka connected', 'search started']);
  });

  it('stops the watchdog, the search and the live reader, disconnects Kafka, and closes Mongo, each once the previous one ended', async () => {
    const { app, tailer, watchdog, sweeper, eventForwarder, close } =
      buildHarness();
    const stopped: string[] = [];
    const record = (name: string) => async (): Promise<void> => {
      stopped.push(`${name} stopping`);
      await settle();
      stopped.push(`${name} stopped`);
    };
    watchdog.stop.mockImplementation(() => {
      stopped.push('watchdog');
    });
    sweeper.stop.mockImplementation(record('search'));
    tailer.stop.mockImplementation(record('live reader'));
    eventForwarder.disconnect.mockImplementation(record('Kafka'));
    close.mockImplementation(record('MongoDB'));

    await app.start();
    await app.stop();

    expect(stopped).toEqual([
      'watchdog',
      'search stopping',
      'search stopped',
      'live reader stopping',
      'live reader stopped',
      'Kafka stopping',
      'Kafka stopped',
      'MongoDB stopping',
      'MongoDB stopped'
    ]);
  });

  it('starts measuring the outbox lag once connected and the container is built', async () => {
    const { app, lagGauge, connect, buildContainer } = buildHarness();

    await app.start();

    expect(lagGauge.start).toHaveBeenCalledTimes(1);
    const connectOrder = connect.mock.invocationCallOrder[0] ?? Infinity;
    const buildOrder = buildContainer.mock.invocationCallOrder[0] ?? Infinity;
    const gaugeOrder = lagGauge.start.mock.invocationCallOrder[0] ?? -Infinity;
    expect(connectOrder).toBeLessThan(gaugeOrder);
    expect(buildOrder).toBeLessThan(gaugeOrder);
  });

  it('stops measuring the outbox lag before closing the database connection', async () => {
    const { app, lagGauge, close } = buildHarness();

    await app.start();
    await app.stop();

    expect(lagGauge.stop).toHaveBeenCalledTimes(1);
    const gaugeStopOrder =
      lagGauge.stop.mock.invocationCallOrder[0] ?? Infinity;
    const closeOrder = close.mock.invocationCallOrder[0] ?? -Infinity;
    expect(gaugeStopOrder).toBeLessThan(closeOrder);
  });

  it('records a MongoDB heartbeat for each successful server heartbeat', async () => {
    const { app, heartbeatGauge, clientEvents } = buildHarness();
    await app.start();

    clientEvents.emit('serverHeartbeatSucceeded');

    expect(heartbeatGauge.start).toHaveBeenCalledTimes(1);
    expect(heartbeatGauge.heartbeat.mock.calls).toEqual([['mongodb']]);
  });

  it('stops measuring the heartbeats when it stops', async () => {
    const { app, heartbeatGauge } = buildHarness();
    await app.start();

    await app.stop();

    expect(heartbeatGauge.stop).toHaveBeenCalledTimes(1);
  });

  it('stops cleanly when starting failed before the lag gauge was resolved', async () => {
    const { app, lagGauge, connect } = buildHarness();
    connect.mockRejectedValueOnce(new TypeError('connect ECONNREFUSED'));

    await expect(app.start()).rejects.toThrow(TypeError);

    await expect(app.stop()).resolves.toBeUndefined();
    expect(lagGauge.stop).not.toHaveBeenCalled();
  });

  it('is a no-op on stop when never started', async () => {
    const { app, tailer, watchdog, close } = buildHarness();

    await expect(app.stop()).resolves.toBeUndefined();
    expect(watchdog.stop).not.toHaveBeenCalled();
    expect(tailer.stop).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
});
