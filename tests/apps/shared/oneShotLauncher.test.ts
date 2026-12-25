import { describe, expect, it, jest } from '@jest/globals';

import {
  launchOneShotRun,
  type OneShotOutcome,
  type OneShotRunnable,
  type TerminationSignal
} from '../../../src/apps/shared/index.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';
import { createError } from '../../../src/shared/errors/index.js';

const INVALID_START = 'The run could not start: invalid configuration';

const buildLogger = (): AppLogger => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

const buildLauncherHarness = (outcome: OneShotOutcome = 'succeeded') => {
  const app = {
    runOnce: jest.fn((): Promise<OneShotOutcome> => Promise.resolve(outcome)),
    interrupt: jest.fn((_reason: string): void => undefined)
  };
  const signalHandlers = new Map<TerminationSignal, () => void>();
  const onSignal = jest.fn((signal: TerminationSignal, handler: () => void) => {
    signalHandlers.set(signal, handler);
  });
  const exit = jest.fn((_code: number): void => undefined);
  const logger = buildLogger();
  const createApp = jest.fn((): OneShotRunnable => app);

  return {
    app,
    signalHandlers,
    exit,
    logger,
    createApp,
    launch: (): Promise<void> =>
      launchOneShotRun({
        createApp,
        logger,
        invalidStartMessage: INVALID_START,
        onSignal,
        exit
      })
  };
};

describe('oneShotLauncher', () => {
  it('exits with status 0 when the run succeeds', async () => {
    const { launch, exit } = buildLauncherHarness('succeeded');

    await launch();

    expect(exit).toHaveBeenCalledWith(0);
  });

  it('exits with status 1 when the run fails', async () => {
    const { launch, exit } = buildLauncherHarness('failed');

    await launch();

    expect(exit).toHaveBeenCalledWith(1);
  });

  it.each(['SIGTERM', 'SIGINT'] as const)(
    'forwards %s received while the run is in progress',
    async (signal) => {
      const { launch, app, signalHandlers } = buildLauncherHarness();
      app.runOnce.mockImplementationOnce(() => {
        signalHandlers.get(signal)?.();
        return Promise.resolve<OneShotOutcome>('succeeded');
      });

      await launch();

      expect(app.interrupt).toHaveBeenCalledWith(signal);
    }
  );

  it('logs the error and exits with status 1 when the configuration is invalid', async () => {
    const configurationFailure = createError.internal(
      'Invalid configuration: RUN_MAX_DURATION_MS'
    );
    const { launch, createApp, exit, logger } = buildLauncherHarness();
    createApp.mockImplementationOnce(() => {
      throw configurationFailure;
    });

    await launch();

    expect(logger.error).toHaveBeenCalledWith(
      INVALID_START,
      configurationFailure
    );
    expect(exit.mock.calls).toEqual([[1]]);
  });
});
