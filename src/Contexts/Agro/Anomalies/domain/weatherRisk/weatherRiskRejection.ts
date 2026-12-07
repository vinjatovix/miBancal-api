import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import {
  normaliseCitations,
  scopedRejection,
  type ScopedRejection
} from '../../../shared/domain/citations/index.js';

type Bounds = { readonly min: number; readonly max: number };

export const WEATHER_RISK_TEMPERATURE = { min: -5, max: 50 } as const;
export const SEASON_MONTH = { min: 1, max: 12 } as const;
export const SEASON_MONTH_COUNT = { min: 1, max: 12 } as const;
export const INFECTION_HUMID_HOURS = { min: 1, max: 24 } as const;
export const INFECTION_CONSECUTIVE_DAYS = { min: 1, max: 3 } as const;
export const MINIMUM_PRECIPITATION_MAX = 100;

export const riskSeasonRejection = scopedRejection('riskSeason');
export const infectionCriteriaRejection = scopedRejection('infectionCriteria');

export const rejectBlock = (block: string, reason: string): never => {
  throw new InvalidArgumentException(`${block} ${reason}`, { [block]: reason });
};

export const requiredForNewBlock = (
  { reject }: ScopedRejection,
  field: string
): never => reject(field, 'is required for a new block');

const isWithin = (value: number, { min, max }: Bounds): boolean =>
  Number.isFinite(value) && value >= min && value <= max;

export const checkWithin = (
  value: number,
  bounds: Bounds,
  field: string,
  unit: string,
  { reject }: ScopedRejection
): number => {
  if (!isWithin(value, bounds)) {
    reject(field, `must be between ${bounds.min} and ${bounds.max} ${unit}`);
  }
  return value;
};

export const checkWholeWithin = (
  value: number,
  bounds: Bounds,
  field: string,
  { reject }: ScopedRejection
): number => {
  if (!Number.isInteger(value) || !isWithin(value, bounds)) {
    reject(field, `must be a whole number from ${bounds.min} to ${bounds.max}`);
  }
  return value;
};

export const sourcesOf = (
  sources: readonly string[] | undefined,
  { reject, text }: ScopedRejection
): string[] | undefined => {
  const normalised = normaliseCitations(sources ?? [], text, reject);
  return normalised.length > 0 ? normalised : undefined;
};
