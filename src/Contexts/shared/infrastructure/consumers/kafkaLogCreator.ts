import { type logCreator, type LogEntry, logLevel } from 'kafkajs';

import type { AppLogger } from '../../plugins/logger.plugin.js';

type Fields = Record<string, unknown>;

const writeAt = (
  logger: AppLogger,
  level: logLevel,
  message: string,
  error: unknown,
  meta: Fields
): void => {
  if (level === logLevel.ERROR) return logger.error(message, error, meta);
  if (level === logLevel.WARN) return logger.warn(message, error, meta);
  const withError = error === undefined ? meta : { ...meta, error };
  if (level === logLevel.DEBUG) return logger.debug(message, withError);
  return logger.info(message, withError);
};

export const kafkaLogCreator =
  (logger: AppLogger): logCreator =>
  () =>
  ({ namespace, level, log }: LogEntry): void => {
    // The logger stamps its own time; the library's would only repeat it.
    const { message, error, timestamp: _timestamp, ...fields } = log;
    writeAt(logger, level, String(message), error, { namespace, ...fields });
  };
