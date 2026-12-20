import { setTimeout as delay } from 'node:timers/promises';

import { REQUEST_COMPLETED } from '../../../../../../src/apps/agroApi/middlewares/requestLogger.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';

export type RequestLogEntry = Readonly<Record<string, unknown>>;

export interface RequestLogRecorder {
  readonly logger: AppLogger;
  clear: () => void;
  entryFor: (method: string, path: string) => Promise<RequestLogEntry>;
}

const POLL_INTERVAL_MS = 10;
const POLL_ATTEMPTS = 50;

const isEntryFor = (
  entry: RequestLogEntry,
  method: string,
  path: string
): boolean =>
  entry['http.request.method'] === method && entry['url.path'] === path;

/**
 * Wraps the suite's logger and keeps every request log entry, so steps can
 * read what the real server logged. The entry is written when the answer
 * finishes, which can land just after the client has read it.
 */
export const recordRequestLog = (inner: AppLogger): RequestLogRecorder => {
  const entries: RequestLogEntry[] = [];

  const logger: AppLogger = {
    debug: (message, meta) => {
      inner.debug(message, meta);
    },
    info: (message, meta) => {
      if (message === REQUEST_COMPLETED && meta) {
        entries.push(meta);
      }
      inner.info(message, meta);
    },
    warn: (message, error, meta) => {
      inner.warn(message, error, meta);
    },
    error: (message, error, meta) => {
      inner.error(message, error, meta);
    }
  };

  const entryFor = async (
    method: string,
    path: string
  ): Promise<RequestLogEntry> => {
    for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
      const found = entries.findLast((entry) =>
        isEntryFor(entry, method, path)
      );
      if (found) {
        return found;
      }
      await delay(POLL_INTERVAL_MS);
    }

    throw new TypeError(`No request log entry for ${method} ${path}`);
  };

  return {
    logger,
    clear: () => {
      entries.length = 0;
    },
    entryFor
  };
};
