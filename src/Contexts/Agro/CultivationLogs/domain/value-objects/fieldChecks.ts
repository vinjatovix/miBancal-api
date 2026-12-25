import { requireOneOf } from '../../../../../shared/domain/utils/requireOneOf.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import { UuidValidator } from '../../../../shared/domain/valueObject/UuidValidator.js';

export const rejectField = (path: string, rule: string): never => {
  throw new InvalidArgumentException(`${path} ${rule}`, { [path]: rule });
};

export const textAt = (value: unknown, path: string): string =>
  typeof value === 'string' ? value : rejectField(path, 'must be a text');

export const choiceAt = <T extends string>(
  allowed: readonly T[],
  value: unknown,
  path: string
): T => requireOneOf(allowed, textAt(value, path), path);

export const identifierAt = <T extends string>(
  create: (value: string) => T,
  value: unknown,
  path: string
): T => {
  const text = textAt(value, path);

  return UuidValidator.isValid(text)
    ? create(text)
    : rejectField(path, 'must be a UUID');
};

export const slugAt = (value: unknown, path: string): string => {
  const slug = textAt(value, path).trim();

  return slug.length === 0 ? rejectField(path, 'cannot be blank') : slug;
};

const givenKeysOf = (values: Readonly<Record<string, unknown>>): string[] =>
  Object.keys(values).filter((key) => values[key] !== undefined);

export const rejectUnknownKeys = (
  values: Readonly<Record<string, unknown>>,
  known: readonly string[],
  path: string
): void => {
  const unknownKey = givenKeysOf(values).find((key) => !known.includes(key));

  if (unknownKey !== undefined) {
    rejectField(`${path}.${unknownKey}`, 'is not a known field');
  }
};
