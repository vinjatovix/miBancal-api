import type { ScopedRejection } from '../../../shared/domain/citations/index.js';
import type { MeanTemperatureBandPrimitives } from './types/index.js';
import {
  checkWithin,
  WEATHER_RISK_TEMPERATURE
} from './weatherRiskRejection.js';

const BAND_FIELD = 'meanTemperature';

export const meanTemperatureBandOf = (
  { min, max }: MeanTemperatureBandPrimitives,
  rejection: ScopedRejection
): MeanTemperatureBandPrimitives => {
  checkWithin(
    min,
    WEATHER_RISK_TEMPERATURE,
    `${BAND_FIELD}.min`,
    '°C',
    rejection
  );
  checkWithin(
    max,
    WEATHER_RISK_TEMPERATURE,
    `${BAND_FIELD}.max`,
    '°C',
    rejection
  );
  if (min >= max) {
    rejection.reject(`${BAND_FIELD}.max`, 'must be greater than the minimum');
  }
  return { min, max };
};

export const isWithinBand = (
  value: number,
  { min, max }: MeanTemperatureBandPrimitives
): boolean => value >= min && value <= max;
