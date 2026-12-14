import { stopTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import { maskArguments } from '../../Contexts/shared/plugins/masking/maskValue.js';

export type FatalErrorDeps = {
  logger: AppLogger;
  flush?: () => Promise<void>;
  exit?: (code: number) => void;
};

export type ExitOnFatalError = (
  message: string,
  error: unknown
) => Promise<void>;

type ProcessEvents = {
  on(event: 'uncaughtException', listener: (error: Error) => void): unknown;
  on(event: 'unhandledRejection', listener: (reason: unknown) => void): unknown;
};

const logQuietly = (
  logger: AppLogger,
  message: string,
  error: unknown
): void => {
  try {
    logger.error(message, error);
  } catch {
    // Already on standard error; a failing logger must not keep the process alive.
  }
};

export const createFatalErrorExit = ({
  logger,
  flush = stopTelemetry,
  exit = (code: number) => process.exit(code)
}: FatalErrorDeps): ExitOnFatalError => {
  let exiting = false;

  return async (message, error) => {
    if (exiting) return;
    exiting = true;

    // The production logger writes no console, and standard error is what the
    // host's log viewer shows; it also works when the logger itself failed.
    console.error(`${message}:`, ...maskArguments([error]));
    logQuietly(logger, message, error);
    await flush();
    exit(1);
  };
};

export const installCrashGuards = (
  exitOnFatalError: ExitOnFatalError,
  events: ProcessEvents = process
): void => {
  events.on('uncaughtException', (error) => {
    void exitOnFatalError('Uncaught exception', error);
  });
  events.on('unhandledRejection', (reason) => {
    void exitOnFatalError('Unhandled promise rejection', reason);
  });
};
