import { isRecord } from '../../../../../shared/domain/utils/isRecord.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { AnomalyRemedyPrimitives } from './types/AnomalyRemedyPrimitives.js';
import { REMEDY_PURPOSES, type RemedyPurpose } from './types/RemedyPurpose.js';

type RawRemedy = { input: string; purposes: unknown };

const invalidRemedies = (
  path: string,
  message: string
): InvalidArgumentException =>
  new InvalidArgumentException('Anomaly.remedies is invalid', {
    [path]: message
  });

const REMEDY_PURPOSE_SET: ReadonlySet<unknown> = new Set(REMEDY_PURPOSES);

const isRemedyPurpose = (value: unknown): value is RemedyPurpose =>
  REMEDY_PURPOSE_SET.has(value);

const rawRemedyOf = (value: unknown, path: string): RawRemedy => {
  if (
    !isRecord(value) ||
    typeof value.input !== 'string' ||
    value.input.trim() === ''
  ) {
    throw invalidRemedies(`${path}.input`, 'Is required');
  }

  return { input: value.input.trim(), purposes: value.purposes };
};

const normalisePurposes = (value: unknown, path: string): RemedyPurpose[] => {
  if (!Array.isArray(value)) throw invalidRemedies(path, 'Must be a list');

  const purposes = new Set<RemedyPurpose>();

  value.forEach((purpose: unknown, index: number) => {
    if (!isRemedyPurpose(purpose)) {
      throw invalidRemedies(
        `${path}.${index}`,
        'Must be preventive or curative'
      );
    }
    if (purposes.has(purpose)) throw invalidRemedies(path, 'Repeats a purpose');
    purposes.add(purpose);
  });

  return REMEDY_PURPOSES.filter((purpose) => purposes.has(purpose));
};

const normaliseRemedy = (
  value: unknown,
  index: number,
  seen: Set<string>
): AnomalyRemedyPrimitives => {
  const path = `remedies.${index}`;
  const { input, purposes: rawPurposes } = rawRemedyOf(value, path);
  const key = input.toLowerCase();

  if (seen.has(key)) throw invalidRemedies(`${path}.input`, 'Repeats an input');
  seen.add(key);

  const purposes =
    rawPurposes === undefined
      ? []
      : normalisePurposes(rawPurposes, `${path}.purposes`);

  return { input, ...(purposes.length > 0 ? { purposes } : {}) };
};

export const normaliseRemedies = (
  values: unknown
): AnomalyRemedyPrimitives[] => {
  if (!Array.isArray(values)) {
    throw invalidRemedies('remedies', 'Must be a list');
  }

  const seen = new Set<string>();

  return values.map((value: unknown, index: number) =>
    normaliseRemedy(value, index, seen)
  );
};
