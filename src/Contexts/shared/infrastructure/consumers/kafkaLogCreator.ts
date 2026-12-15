import { type logCreator, type LogEntry, logLevel } from 'kafkajs';

import type { AppLogger } from '../../plugins/logger.plugin.js';

type Fields = Record<string, unknown>;

const CONNECTION_NAMESPACE = 'Connection';
const BROKER_RESPONSE_PREFIX = 'Response ';

// kafkajs logs a broker's error reply (a rebalance under way, a moved
// coordinator) and then rethrows it; the client retries it, and a failure it
// cannot recover from is logged again as an error by the consumer or producer.
const isRethrownBrokerResponse = (
  namespace: string,
  message: string
): boolean =>
  namespace === CONNECTION_NAMESPACE &&
  message.startsWith(BROKER_RESPONSE_PREFIX);

const levelToWrite = (
  namespace: string,
  level: logLevel,
  message: string
): logLevel =>
  level === logLevel.ERROR && isRethrownBrokerResponse(namespace, message)
    ? logLevel.WARN
    : level;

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
    const text = String(message);
    writeAt(logger, levelToWrite(namespace, level, text), text, error, {
      namespace,
      ...fields
    });
  };
