import type { AppLogger } from '../../Contexts/shared/plugins/index.js';

export type OneShotOutcome = 'succeeded' | 'failed';

export type OneShotRunnable = {
  runOnce(): Promise<OneShotOutcome>;
  interrupt(reason: string): void;
};

export type TerminationSignal = 'SIGTERM' | 'SIGINT';

export type OneShotLauncherDependencies = {
  createApp: () => OneShotRunnable;
  logger: AppLogger;
  invalidStartMessage: string;
  onSignal: (signal: TerminationSignal, handler: () => void) => void;
  exit: (code: number) => void;
};

const TERMINATION_SIGNALS: readonly TerminationSignal[] = ['SIGTERM', 'SIGINT'];

const createRunnable = ({
  createApp,
  logger,
  invalidStartMessage
}: OneShotLauncherDependencies): OneShotRunnable | undefined => {
  try {
    return createApp();
  } catch (error: unknown) {
    logger.error(invalidStartMessage, error);
    return undefined;
  }
};

export async function launchOneShotRun(
  dependencies: OneShotLauncherDependencies
): Promise<void> {
  const { onSignal, exit } = dependencies;
  const app = createRunnable(dependencies);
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
