import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import type { WeatherWorkerApp } from './WeatherWorkerApp.js';

export type OneShotRunnable = Pick<WeatherWorkerApp, 'runOnce' | 'interrupt'>;

export type TerminationSignal = 'SIGTERM' | 'SIGINT';

export type OneShotLauncherDependencies = {
  createApp: () => OneShotRunnable;
  logger: AppLogger;
  onSignal: (signal: TerminationSignal, handler: () => void) => void;
  exit: (code: number) => void;
};

const TERMINATION_SIGNALS: readonly TerminationSignal[] = ['SIGTERM', 'SIGINT'];

const createRunnable = (
  createApp: () => OneShotRunnable,
  logger: AppLogger
): OneShotRunnable | undefined => {
  try {
    return createApp();
  } catch (error: unknown) {
    logger.error(
      'Weather one-shot run could not start: invalid configuration',
      error
    );
    return undefined;
  }
};

export async function launchOneShotRun({
  createApp,
  logger,
  onSignal,
  exit
}: OneShotLauncherDependencies): Promise<void> {
  const app = createRunnable(createApp, logger);
  if (!app) {
    exit(1);
    return;
  }

  for (const signal of TERMINATION_SIGNALS) {
    onSignal(signal, () => app.interrupt(signal));
  }

  const outcome = await app.runOnce();
  exit(outcome === 'succeeded' ? 0 : 1);
}
