import winston from 'winston';

import { RAW_ERROR } from '../telemetryFields.js';
import { maskArguments, maskField, maskValue } from './maskValue.js';

type Entry = winston.Logform.TransformableInfo;

export const MASKING_FAILED = 'Log entry withheld: masking failed';

// Winston's own keys, named here because `triple-beam` is not a dependency.
const LEVEL = Symbol.for('level');
const SPLAT = Symbol.for('splat');

const symbolFields = (entry: Entry): Record<symbol, unknown> =>
  Object.fromEntries(
    Object.getOwnPropertySymbols(entry).map((key) => [key, entry[key]])
  );

const maskedSymbols = (entry: Entry): Record<symbol, unknown> => {
  const fields = symbolFields(entry);
  if (RAW_ERROR in fields) fields[RAW_ERROR] = maskValue(fields[RAW_ERROR]);
  const splat = fields[SPLAT];
  if (Array.isArray(splat)) fields[SPLAT] = maskArguments(splat);

  return fields;
};

// A new object every time: winston may hand over the caller's own.
const masked = (entry: Entry): Entry => ({
  ...Object.fromEntries(
    Object.keys(entry).map((key) => [key, maskField(key, entry[key])])
  ),
  ...maskedSymbols(entry),
  level: entry.level,
  message: maskField('message', entry.message)
});

const withheld = (entry: Entry): Entry => ({
  [LEVEL]: entry[LEVEL],
  level: entry.level,
  service: typeof entry.service === 'string' ? entry.service : undefined,
  message: MASKING_FAILED
});

export const maskLogEntry = (): winston.Logform.Format =>
  winston.format((entry) => {
    try {
      return masked(entry);
    } catch {
      return withheld(entry);
    }
  })();
