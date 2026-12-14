import type { Attributes } from '@opentelemetry/api';

import { classifyField, REDACTED, truncateCell } from './fieldRules.js';
import { maskText } from './maskText.js';

export const CIRCULAR = '[Circular]';
export const UNMASKABLE = '[Withheld: masking failed]';

type Ancestors = ReadonlySet<object>;

type ErrorWithCode = Error & { code?: unknown };

type Jsonable = { toJSON: () => unknown };

const hasJsonForm = (value: object): value is Jsonable =>
  'toJSON' in value && typeof value.toJSON === 'function';

const walkField = (
  name: string,
  value: unknown,
  ancestors: Ancestors
): unknown => {
  if (value === undefined) return value;

  switch (classifyField(name)) {
    case 'exception':
      return value;
    case 'sensitive':
      return REDACTED;
    case 'cell':
      return typeof value === 'string'
        ? truncateCell(value)
        : walk(value, ancestors);
    default:
      return walk(value, ancestors);
  }
};

const walkRecord = (
  record: object,
  ancestors: Ancestors
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(record).map(([name, value]) => [
      name,
      walkField(name, value, ancestors)
    ])
  );

const hidden = (value: unknown): PropertyDescriptor => ({
  value,
  writable: true,
  configurable: true
});

// Built on the original prototype so that `instanceof` still holds; other own
// properties, such as the MongoDB `keyValue`, are left behind on purpose.
const maskError = (error: ErrorWithCode, ancestors: Ancestors): Error => {
  const copy = Object.create(
    Object.getPrototypeOf(error) as object
  ) as ErrorWithCode;

  Object.defineProperties(copy, {
    name: hidden(error.name),
    message: hidden(maskText(String(error.message))),
    stack: hidden(walk(error.stack, ancestors))
  });
  if (error.cause !== undefined) {
    Object.defineProperty(copy, 'cause', hidden(walk(error.cause, ancestors)));
  }
  if (error.code !== undefined) copy.code = walk(error.code, ancestors);
  if (error instanceof AggregateError) {
    Object.defineProperty(
      copy,
      'errors',
      hidden(walk(error.errors, ancestors))
    );
  }

  return copy;
};

const walkObject = (value: object, ancestors: Ancestors): unknown => {
  const inside = new Set(ancestors).add(value);

  if (value instanceof Error) return maskError(value, inside);
  if (Array.isArray(value)) return value.map((item) => walk(item, inside));

  const json = hasJsonForm(value) ? value.toJSON() : value;
  return json === value ? walkRecord(value, inside) : walk(json, inside);
};

function walk(value: unknown, ancestors: Ancestors): unknown {
  if (typeof value === 'string') return maskText(value);
  if (typeof value !== 'object' || value === null) return value;
  if (ancestors.has(value)) return CIRCULAR;

  return walkObject(value, ancestors);
}

export const maskValue = (value: unknown): unknown => walk(value, new Set());

export const maskField = (name: string, value: unknown): unknown =>
  walkField(name, value, new Set());

export const maskAttributes = (attributes: Attributes): Attributes =>
  walkRecord(attributes, new Set([attributes]));

// The console callers must not fail: a throw there would stop a fatal exit or
// replace the error being reported. The root format does the opposite and
// withholds the whole entry.
const maskOrWithhold = (value: unknown): unknown => {
  try {
    return maskValue(value);
  } catch {
    return UNMASKABLE;
  }
};

export const maskArguments = (values: readonly unknown[]): unknown[] =>
  values.map(maskOrWithhold);

export const maskRecord = (record: object): Record<string, unknown> => {
  try {
    return walkRecord(record, new Set([record]));
  } catch {
    return { message: UNMASKABLE };
  }
};
