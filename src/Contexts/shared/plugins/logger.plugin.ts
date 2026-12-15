import { OpenTelemetryTransportV3 } from '@opentelemetry/winston-transport';
import winston from 'winston';

// Not the telemetry barrel: its metric adapters depend on the logger.
import { isLogExportEnabled } from '../infrastructure/telemetry/telemetryEnv.js';
import { formatConsoleLine } from './consoleLineFormat.js';
import { getLoggerEnv } from './loggerEnv.js';
import { maskLogEntry } from './masking/maskLogEntry.js';
import { otlpEntryFormat } from './otlpEntryFormat.js';
import { RAW_ERROR } from './telemetryFields.js';

export interface AppLogger {
  debug: (message: string, meta?: Record<string, unknown>) => void;
  info: (message: string, meta?: Record<string, unknown>) => void;
  warn: (
    message: string,
    error?: unknown,
    meta?: Record<string, unknown>
  ) => void;
  error: (
    message: string,
    error?: unknown,
    meta?: Record<string, unknown>
  ) => void;
}

const { combine, timestamp, json } = winston.format;

const buildConsoleTransport = (
  silent: boolean
): winston.transports.ConsoleTransportInstance =>
  new winston.transports.Console({
    silent,
    format: winston.format.combine(
      winston.format.colorize({ all: true }),
      winston.format.printf(formatConsoleLine)
    )
  });

// Every level goes to standard output: Railway reads the severity from
// `level`, and the root format has already masked the entry.
const buildJsonConsoleTransport =
  (): winston.transports.ConsoleTransportInstance =>
    new winston.transports.Console({ format: json() });

const buildOtlpTransports = (): winston.transport[] =>
  isLogExportEnabled(process.env)
    ? [new OpenTelemetryTransportV3({ format: otlpEntryFormat() })]
    : [];

const buildTransports = (): winston.transport[] => {
  const envs = getLoggerEnv();
  if (envs.NODE_ENV === 'test') {
    return [buildConsoleTransport(!envs.TEST_LOGS)];
  }

  if (envs.NODE_ENV === 'production') {
    return [buildJsonConsoleTransport(), ...buildOtlpTransports()];
  }

  return [buildConsoleTransport(false), ...buildOtlpTransports()];
};

export const rootFormat = (): winston.Logform.Format =>
  combine(maskLogEntry(), timestamp(), json());

let rootLoggerInstance: winston.Logger | undefined;

const getRootLogger = (): winston.Logger => {
  rootLoggerInstance ??= winston.createLogger({
    level: 'info',
    format: rootFormat(),
    transports: buildTransports()
  });
  return rootLoggerInstance;
};

export const buildLogger = (service: string): AppLogger => {
  return {
    debug: (message: string, meta?: Record<string, unknown>) => {
      getRootLogger().debug({ service, message, ...meta });
    },

    info: (message: string, meta?: Record<string, unknown>) => {
      getRootLogger().info({ service, message, ...meta });
    },

    warn: (
      message: string,
      error?: unknown,
      meta?: Record<string, unknown>
    ) => {
      getRootLogger().warn({
        service,
        message,
        error: error instanceof Error ? error.stack : error,
        [RAW_ERROR]: error,
        ...meta
      });
    },

    error: (
      message: string,
      error?: unknown,
      meta?: Record<string, unknown>
    ) => {
      getRootLogger().error({
        service,
        message,
        error: error instanceof Error ? error.stack : error,
        [RAW_ERROR]: error,
        ...meta
      });
    }
  };
};
