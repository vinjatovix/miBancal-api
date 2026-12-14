import { context } from '@opentelemetry/api';
import { suppressTracing } from '@opentelemetry/core';
import { OpenTelemetryTransportV3 } from '@opentelemetry/winston-transport';
import type { MongoClient } from 'mongodb';
import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import 'winston-mongodb';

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

/** How long any application log entry is kept, in files and in the database. */
export const LOG_RETENTION_SECONDS = 90 * 24 * 60 * 60;

const DIRECTORY = 'logs';
const ERRORS_FILENAME = `${DIRECTORY}/error-%DATE%.log`;
const INFO_FILENAME = `${DIRECTORY}/info-%DATE%.log`;
// A day's file holds entries up to a day old when it is closed, so keeping
// 89 files means no entry outlives LOG_RETENTION_SECONDS.
const LOG_FILES_KEPT = '89d';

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

// A file transport opens its file as soon as it is built, so tests never build one.
const buildFileTransports = (): DailyRotateFile[] => [
  new DailyRotateFile({
    filename: ERRORS_FILENAME,
    level: 'error',
    utc: true,
    maxFiles: LOG_FILES_KEPT
  }),
  new DailyRotateFile({
    filename: INFO_FILENAME,
    utc: true,
    maxFiles: LOG_FILES_KEPT
  })
];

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
    return [...buildFileTransports(), ...buildOtlpTransports()];
  }

  return [
    ...buildFileTransports(),
    buildConsoleTransport(false),
    ...buildOtlpTransports()
  ];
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

// Otherwise every request trace would gain one `logs` insert per entry.
const withoutTracing = (transport: winston.transport): winston.transport => {
  const write = transport.log?.bind(transport);
  if (write) {
    transport.log = (entry, done) =>
      context.with(suppressTracing(context.active()), (): unknown =>
        write(entry, done)
      );
  }
  return transport;
};

export const buildMongoTransport = (client: MongoClient): winston.transport =>
  withoutTracing(
    new winston.transports.MongoDB({
      db: Promise.resolve(client),
      collection: DIRECTORY,
      expireAfterSeconds: LOG_RETENTION_SECONDS,
      // The client is the app's own connection: without this, removing the
      // transport or a failed collection setup would close it.
      leaveConnectionOpen: true,
      format: combine(timestamp(), json())
    })
  );

export const attachMongoTransport = (client: MongoClient): void => {
  if (getLoggerEnv().NODE_ENV === 'test') return;

  getRootLogger().add(buildMongoTransport(client));
};

export const detachMongoTransport = (): void => {
  if (!rootLoggerInstance) return;
  const transports = [...rootLoggerInstance.transports];
  for (const transport of transports) {
    if (transport instanceof winston.transports.MongoDB) {
      rootLoggerInstance.remove(transport);
    }
  }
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
