import winston from 'winston';

import { RAW_ERROR, TELEMETRY_ATTRIBUTES } from './telemetryFields.js';

type Entry = winston.Logform.TransformableInfo;

const FALLBACK_LOGGER_NAME = 'app';

export const loggerName = (service: unknown): string => {
  if (typeof service === 'string') return service;
  if (service) return JSON.stringify(service);
  return FALLBACK_LOGGER_NAME;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const toJsonText = (value: unknown): string => {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

// The OTLP transport turns an Error into exception.type, .message and
// .stacktrace, and a text into exception.message; anything else must be text.
const toExceptionValue = (rawError: unknown): unknown =>
  rawError instanceof Error || typeof rawError === 'string'
    ? rawError
    : toJsonText(rawError);

const moveServiceToComponent = (entry: Entry): void => {
  entry.component = loggerName(entry.service);
  delete entry.service;
};

const replaceErrorWithRawError = (entry: Entry): void => {
  const rawError = entry[RAW_ERROR];
  if (rawError === undefined) {
    delete entry.error;
    return;
  }
  entry.error = toExceptionValue(rawError);
};

const spreadTelemetryAttributes = (entry: Entry): void => {
  const attributes = entry[TELEMETRY_ATTRIBUTES];
  if (isRecord(attributes)) Object.assign(entry, attributes);
};

export const otlpEntryFormat = (): winston.Logform.Format =>
  winston.format((entry) => {
    moveServiceToComponent(entry);
    delete entry.timestamp;
    replaceErrorWithRawError(entry);
    spreadTelemetryAttributes(entry);
    return entry;
  })();
