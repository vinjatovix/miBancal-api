import type { ScopedRejection } from '../../../shared/domain/citations/index.js';
import type { MeanTemperatureBandPrimitives } from './types/index.js';
import {
  checkWithin,
  WEATHER_RISK_TEMPERATURE
} from './weatherRiskRejection.js';

const BAND_FIELD = 'meanTemperature';

type BandBound = keyof MeanTemperatureBandPrimitives;

const checkBound = (
  value: number | undefined,
  bound: BandBound,
  rejection: ScopedRejection
): void => {
  if (value === undefined) return;
  checkWithin(
    value,
    WEATHER_RISK_TEMPERATURE,
    `${BAND_FIELD}.${bound}`,
    '°C',
    rejection
  );
};

export const meanTemperatureBandOf = (
  { min, max }: MeanTemperatureBandPrimitives,
  rejection: ScopedRejection
): MeanTemperatureBandPrimitives => {
  if (min === undefined && max === undefined) {
    rejection.reject(BAND_FIELD, 'needs a minimum or a maximum');
  }
  checkBound(min, 'min', rejection);
  checkBound(max, 'max', rejection);
  if (min !== undefined && max !== undefined && min >= max) {
    rejection.reject(`${BAND_FIELD}.max`, 'must be greater than the minimum');
  }
  return {
    ...(min !== undefined && { min }),
    ...(max !== undefined && { max })
  };
};

export const isWithinBand = (
  value: number,
  { min, max }: MeanTemperatureBandPrimitives
): boolean =>
  (min === undefined || value >= min) && (max === undefined || value <= max);
