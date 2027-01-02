import type { MockInstance } from 'vitest';

import { CLOSE_LIMIT_MS } from '../../../src/apps/consumerWorker/closeWithin.js';
import {
  type ConsumerWorkerRunnable,
  launchConsumerWorker
} from '../../../src/apps/consumerWorker/consumerWorkerLauncher.js';
import type { OnDefinitiveStop } from '../../../src/apps/consumerWorker/KafkaReading.js';
import type { TerminationSignal } from '../../../src/apps/shared/index.js';
import { stopTelemetry } from '../../../src/Contexts/shared/infrastructure/telemetry/stopTelemetry.js';
import { createError } from '../../../src/shared/errors/index.js';
import { fakeLogger } from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import { buildControlledWait } from './__fixtures__/controlledWait.js';
import { deferred } from './__fixtures__/deferred.js';

vi.mock(
  '../../../src/Contexts/shared/infrastructure/telemetry/stopTelemetry.js',
  () => ({ stopTelemetry: vi.fn(() => Promise.resolve()) })
);

const STOPPED_FOR_GOOD =
  'Kafka consumer stopped for good; the worker will restart';
const SHUTTING_DOWN = 'Shutting down the consumer worker';
const START_FAILED = 'Error starting the consumer worker';

const settle = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};

const buildHarness = () => {
  const app = {
    start: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    stop: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  };
  const createApp = vi.fn(
    (_onDefinitiveStop: OnDefinitiveStop): ConsumerWorkerRunnable => app
  );
  const signalHandlers = new Map<TerminationSignal, () => void>();
  const exit = vi.fn<(...args: [number]) => void>();
  const flush = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const exitOnFatalError = vi
    .fn<(...args: [string, unknown]) => Promise<void>>()
    .mockResolvedValue(undefined);
  const logger = fakeLogger();
  const controlledWait = buildControlledWait();

  return {
    app,
    createApp,
    exit,
    flush,
    exitOnFatalError,
    logger,
    controlledWait,
    stopForGood: (error: unknown) => createApp.mock.calls[0]?.[0](error),
    receive: (signal: TerminationSignal) => signalHandlers.get(signal)?.(),
    launch: (): Promise<void> =>
      launchConsumerWorker({
        createApp,
        logger,
        onSignal: (signal, handler) => signalHandlers.set(signal, handler),
        exitOnFatalError,
        flush,
        exit,
        wait: controlledWait.wait
      }),
    launchWithDefaults: (): Promise<void> =>
      launchConsumerWorker({
        createApp,
        logger,
        onSignal: (signal, handler) => signalHandlers.set(signal, handler),
        exitOnFatalError
      })
  };
};

describe('consumerWorkerLauncher', () => {
  const failure = createError.test('broker gone');

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('after a definitive stop', () => {
    it('logs the cause at once and closes nothing during the 3 minutes', async () => {
      const { launch, stopForGood, logger, controlledWait, app, exit } =
        buildHarness();
      await launch();

      stopForGood(failure);
      await settle();

      expect(logger.error.mock.calls).toEqual([
        [STOPPED_FOR_GOOD, failure, { waitMs: 180_000 }]
      ]);
      expect(controlledWait.delays()).toEqual([180_000]);
      expect(app.stop).not.toHaveBeenCalled();
      expect(exit).not.toHaveBeenCalled();
    });

    it('then closes, sends the telemetry and exits as failed, in that order', async () => {
      const { launch, stopForGood, controlledWait, app, flush, exit } =
        buildHarness();
      const closed = deferred();
      const flushed = deferred();
      app.stop.mockReturnValueOnce(closed.promise);
      flush.mockReturnValueOnce(flushed.promise);
      await launch();
      stopForGood(failure);

      controlledWait.end();
      await settle();
      expect(app.stop).toHaveBeenCalledTimes(1);
      expect(flush).not.toHaveBeenCalled();
      closed.resolve();
      await settle();
      expect(flush).toHaveBeenCalledTimes(1);
      expect(exit).not.toHaveBeenCalled();
      flushed.resolve();
      await settle();

      expect(exit.mock.calls).toEqual([[1]]);
    });

    it('exits as failed when the close fails', async () => {
      const { launch, stopForGood, controlledWait, app, logger, exit } =
        buildHarness();
      const closeFailure = createError.test('cannot close');
      app.stop.mockRejectedValueOnce(closeFailure);
      await launch();
      stopForGood(failure);

      controlledWait.end();
      await settle();

      expect(logger.error).toHaveBeenLastCalledWith(
        'Error closing the consumer worker',
        closeFailure
      );
      expect(exit.mock.calls).toEqual([[1]]);
    });

    it('exits as failed when the close does not end within 15 seconds', async () => {
      const { launch, stopForGood, controlledWait, app, logger, exit } =
        buildHarness();
      app.stop.mockReturnValueOnce(deferred().promise);
      await launch();
      stopForGood(failure);
      controlledWait.end();

      await vi.advanceTimersByTimeAsync(CLOSE_LIMIT_MS - 1);
      expect(exit).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);

      expect(logger.error).toHaveBeenLastCalledWith(
        'Error closing the consumer worker',
        expect.objectContaining({ name: 'InternalServerError' })
      );
      expect(exit.mock.calls).toEqual([[1]]);
    });

    it('ends the wait and exits well when a signal arrives during it', async () => {
      const { launch, stopForGood, receive, controlledWait, app, exit } =
        buildHarness();
      await launch();
      stopForGood(failure);
      await settle();
      const [, waitSignal] = controlledWait.wait.mock.calls[0] ?? [];
      expect(waitSignal?.aborted).toBe(false);

      receive('SIGTERM');
      await settle();

      expect(waitSignal?.aborted).toBe(true);
      expect(app.stop).toHaveBeenCalledTimes(1);
      expect(exit.mock.calls).toEqual([[0]]);
    });

    it('still exits as failed when a signal arrives during the close', async () => {
      const {
        launch,
        stopForGood,
        receive,
        controlledWait,
        app,
        exit,
        logger
      } = buildHarness();
      const closed = deferred();
      app.stop.mockReturnValueOnce(closed.promise);
      await launch();
      stopForGood(failure);
      controlledWait.end();
      await settle();

      receive('SIGTERM');
      closed.resolve();
      await settle();

      expect(app.stop).toHaveBeenCalledTimes(1);
      expect(exit.mock.calls).toEqual([[1]]);
      expect(logger.info).not.toHaveBeenCalled();
    });
  });

  describe('after a signal', () => {
    it.each(['SIGTERM', 'SIGINT'] as const)(
      'closes without waiting and exits well on %s',
      async (signal) => {
        const { launch, receive, logger, controlledWait, app, flush, exit } =
          buildHarness();
        await launch();

        receive(signal);
        await settle();

        expect(logger.info).toHaveBeenCalledWith(SHUTTING_DOWN, { signal });
        expect(controlledWait.wait).not.toHaveBeenCalled();
        expect(app.stop).toHaveBeenCalledTimes(1);
        expect(flush).toHaveBeenCalledTimes(1);
        expect(exit.mock.calls).toEqual([[0]]);
      }
    );

    it('exits as failed when the close fails', async () => {
      const { launch, receive, app, logger, exit } = buildHarness();
      app.stop.mockRejectedValueOnce(failure);
      await launch();

      receive('SIGTERM');
      await settle();

      expect(logger.error.mock.calls).toEqual([
        ['Error during consumer worker shutdown', failure]
      ]);
      expect(exit.mock.calls).toEqual([[1]]);
    });

    it('exits as failed when the close does not end within 15 seconds', async () => {
      const { launch, receive, app, logger, exit } = buildHarness();
      app.stop.mockReturnValueOnce(deferred().promise);
      await launch();

      receive('SIGTERM');
      await vi.advanceTimersByTimeAsync(CLOSE_LIMIT_MS);

      expect(logger.error).toHaveBeenCalledWith(
        'Error during consumer worker shutdown',
        expect.objectContaining({ name: 'InternalServerError' })
      );
      expect(exit.mock.calls).toEqual([[1]]);
    });

    it('ignores a second signal and a definitive stop that arrive later', async () => {
      const { launch, receive, stopForGood, app, logger, exit } =
        buildHarness();
      const closed = deferred();
      app.stop.mockReturnValueOnce(closed.promise);
      await launch();
      receive('SIGTERM');

      receive('SIGINT');
      stopForGood(failure);
      closed.resolve();
      await settle();

      expect(app.stop).toHaveBeenCalledTimes(1);
      expect(logger.info).toHaveBeenCalledTimes(1);
      expect(logger.error).not.toHaveBeenCalled();
      expect(exit.mock.calls).toEqual([[0]]);
    });
  });

  describe('with the wait, the telemetry and the exit of the process', () => {
    let exitProcess: MockInstance;

    beforeEach(() => {
      vi.mocked(stopTelemetry).mockClear();
      exitProcess = vi
        .spyOn(process, 'exit')
        .mockImplementation(() => undefined as never);
    });

    afterEach(() => {
      exitProcess.mockRestore();
    });

    it('stays open after a definitive stop until a signal ends the wait', async () => {
      const { launchWithDefaults, stopForGood, receive, app } = buildHarness();
      await launchWithDefaults();

      stopForGood(failure);
      await settle();
      expect(app.stop).not.toHaveBeenCalled();
      expect(exitProcess).not.toHaveBeenCalled();
      receive('SIGTERM');
      await settle();

      expect(app.stop).toHaveBeenCalledTimes(1);
      expect(exitProcess.mock.calls).toEqual([[0]]);
    });

    it('sends the telemetry and ends the process as failed when the close fails', async () => {
      const { launchWithDefaults, receive, app } = buildHarness();
      app.stop.mockRejectedValueOnce(failure);
      await launchWithDefaults();

      receive('SIGTERM');
      await settle();

      expect(stopTelemetry).toHaveBeenCalledTimes(1);
      expect(exitProcess.mock.calls).toEqual([[1]]);
    });
  });

  describe('while the worker starts', () => {
    it('leaves a failed start to the fatal exit, with no wait and no close', async () => {
      const { launch, app, exitOnFatalError, controlledWait } = buildHarness();
      app.start.mockRejectedValueOnce(failure);

      await launch();

      expect(exitOnFatalError.mock.calls).toEqual([[START_FAILED, failure]]);
      expect(controlledWait.wait).not.toHaveBeenCalled();
      expect(app.stop).not.toHaveBeenCalled();
    });

    it('leaves an app that cannot be created to the fatal exit', async () => {
      const { launch, createApp, exitOnFatalError, app } = buildHarness();
      createApp.mockImplementationOnce(() => {
        throw failure;
      });

      await launch();

      expect(exitOnFatalError.mock.calls).toEqual([[START_FAILED, failure]]);
      expect(app.start).not.toHaveBeenCalled();
    });

    it('exits well on a signal, even if the start fails after it', async () => {
      const { launch, receive, app, exitOnFatalError, exit } = buildHarness();
      const starting = deferred();
      app.start.mockReturnValueOnce(starting.promise);
      const launched = launch();

      receive('SIGTERM');
      starting.reject(failure);
      await launched;
      await settle();

      expect(app.stop).toHaveBeenCalledTimes(1);
      expect(exit.mock.calls).toEqual([[0]]);
      expect(exitOnFatalError).not.toHaveBeenCalled();
    });
  });
});
