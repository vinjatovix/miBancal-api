import { stopTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import type { ExitOnFatalError, TerminationSignal } from '../shared/index.js';
import { type AbortableWait, waitUnlessAborted } from './abortableWait.js';
import { closeWithin } from './closeWithin.js';
import type { OnDefinitiveStop } from './KafkaReading.js';

// Every exit after a definitive stop spends one restart of the platform, whose
// limit is 300: with 3 minutes between exits, 12 hours spend 240 at most.
const RESTART_WAIT_MS = 180_000;

const TERMINATION_SIGNALS: readonly TerminationSignal[] = ['SIGTERM', 'SIGINT'];

export type ConsumerWorkerRunnable = {
  start(): Promise<void>;
  stop(): Promise<void>;
};

export type ConsumerWorkerLauncherDependencies = {
  createApp: (onDefinitiveStop: OnDefinitiveStop) => ConsumerWorkerRunnable;
  logger: AppLogger;
  onSignal: (signal: TerminationSignal, handler: () => void) => void;
  exitOnFatalError: ExitOnFatalError;
  flush?: () => Promise<void>;
  exit?: (code: number) => void;
  wait?: AbortableWait;
};

type Ending = { exitCode: number; failureMessage: string };

class ConsumerWorkerLauncher {
  private readonly createApp: ConsumerWorkerLauncherDependencies['createApp'];
  private readonly logger: AppLogger;
  private readonly onSignal: ConsumerWorkerLauncherDependencies['onSignal'];
  private readonly exitOnFatalError: ExitOnFatalError;
  private readonly flush: () => Promise<void>;
  private readonly exit: (code: number) => void;
  private readonly wait: AbortableWait;

  private readonly restartWait = new AbortController();
  private closing = false;

  constructor({
    createApp,
    logger,
    onSignal,
    exitOnFatalError,
    flush = stopTelemetry,
    exit = (code: number) => process.exit(code),
    wait = waitUnlessAborted
  }: ConsumerWorkerLauncherDependencies) {
    this.createApp = createApp;
    this.logger = logger;
    this.onSignal = onSignal;
    this.exitOnFatalError = exitOnFatalError;
    this.flush = flush;
    this.exit = exit;
    this.wait = wait;
  }

  async launch(): Promise<void> {
    try {
      const app = this.createApp((error) => {
        void this.restartAfterWait(app, error);
      });
      for (const signal of TERMINATION_SIGNALS) {
        this.onSignal(signal, () => {
          void this.shutDown(app, signal);
        });
      }
      await app.start();
    } catch (error: unknown) {
      if (!this.takeClosing()) return;
      await this.exitOnFatalError('Error starting the consumer worker', error);
    }
  }

  private async restartAfterWait(
    app: ConsumerWorkerRunnable,
    error: unknown
  ): Promise<void> {
    if (this.closing) return;
    this.logger.error(
      'Kafka consumer stopped for good; the worker will restart',
      error,
      { waitMs: RESTART_WAIT_MS }
    );

    await this.wait(RESTART_WAIT_MS, this.restartWait.signal);
    if (!this.takeClosing()) return;
    await this.end(app, {
      exitCode: 1,
      failureMessage: 'Error closing the consumer worker'
    });
  }

  private async shutDown(
    app: ConsumerWorkerRunnable,
    signal: TerminationSignal
  ): Promise<void> {
    if (!this.takeClosing()) return;
    this.restartWait.abort();
    this.logger.info('Shutting down the consumer worker', { signal });

    await this.end(app, {
      exitCode: 0,
      failureMessage: 'Error during consumer worker shutdown'
    });
  }

  private takeClosing(): boolean {
    if (this.closing) return false;
    this.closing = true;
    return true;
  }

  private async end(
    app: ConsumerWorkerRunnable,
    { exitCode, failureMessage }: Ending
  ): Promise<void> {
    let finalCode = exitCode;
    try {
      await closeWithin(() => app.stop());
    } catch (error: unknown) {
      this.logger.error(failureMessage, error);
      finalCode = 1;
    }
    await this.flush();
    this.exit(finalCode);
  }
}

export const launchConsumerWorker = (
  dependencies: ConsumerWorkerLauncherDependencies
): Promise<void> => new ConsumerWorkerLauncher(dependencies).launch();
