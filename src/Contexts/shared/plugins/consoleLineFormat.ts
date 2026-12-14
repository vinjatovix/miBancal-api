import type winston from 'winston';

import { loggerName } from './otlpEntryFormat.js';
import { LOCAL_CONSOLE_TEXT } from './telemetryFields.js';

type Entry = winston.Logform.TransformableInfo;

const ENTRY_KEYS = new Set([
  'level',
  'message',
  'service',
  'timestamp',
  'error'
]);
const WHITESPACE = /\s/;

const toText = (value: unknown): string => {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

const fieldValue = (value: unknown): string =>
  typeof value === 'string' && !WHITESPACE.test(value) ? value : toText(value);

const fieldsOf = (entry: Entry): string =>
  Object.entries(entry)
    .filter(([key, value]) => !ENTRY_KEYS.has(key) && value !== undefined)
    .map(([key, value]) => ` ${key}=${fieldValue(value)}`)
    .join('');

const errorOf = (entry: Entry): string => {
  if (entry.error === undefined) return '';
  return `\n${typeof entry.error === 'string' ? entry.error : toText(entry.error)}`;
};

const localTextOf = (entry: Entry): string => {
  const text = entry[LOCAL_CONSOLE_TEXT];
  return typeof text === 'string' ? `\n${text}` : '';
};

export const formatConsoleLine = (entry: Entry): string =>
  `[${entry.level}] ${loggerName(entry.service)} - ${String(entry.timestamp)} : ${String(entry.message)}` +
  fieldsOf(entry) +
  errorOf(entry) +
  localTextOf(entry);
