import { stopTelemetry } from '../../Contexts/shared/infrastructure/telemetry/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import { maskRecord } from '../../Contexts/shared/plugins/masking/maskValue.js';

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

const FALLBACK_SERVICE = 'fatalErrors';

const errorText = (error: unknown): unknown =>
  error instanceof Error ? (error.stack ?? error.message) : error;

const writeFallbackLine = (message: string, error: unknown): void => {
  try {
    // eslint-disable-next-line no-console -- last resort when the logger itself threw
    console.error(
      JSON.stringify({
        level: 'error',
        service: FALLBACK_SERVICE,
        timestamp: new Date().toISOString(),
        ...maskRecord({ message, error: errorText(error) })
      })
    );
  } catch {
    // Nothing is left to report with; the process still has to exit.
  }
};

const logQuietly = (
  logger: AppLogger,
  message: string,
  error: unknown
): void => {
  try {
    logger.error(message, error);
  } catch {
    writeFallbackLine(message, error);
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
