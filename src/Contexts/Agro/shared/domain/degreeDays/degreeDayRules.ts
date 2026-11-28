import type { RejectField } from '../citations/index.js';

export const BASE_TEMPERATURE_RANGE = { min: -5, max: 35 } as const;
export const UPPER_CUTOFF_MAX = 50;

export const checkBaseTemperature = (
  value: number,
  reject: RejectField
): void => {
  const { min, max } = BASE_TEMPERATURE_RANGE;

  if (!Number.isFinite(value) || value < min || value > max) {
    reject('baseTemperature', `must be between ${min} and ${max} °C`);
  }
};

export const checkUpperCutoff = (
  value: number,
  base: number,
  reject: RejectField
): void => {
  if (!Number.isFinite(value) || value > UPPER_CUTOFF_MAX) {
    reject('upperCutoff', `must be a number not above ${UPPER_CUTOFF_MAX} °C`);
  }
  if (value <= base) {
    reject('upperCutoff', 'must be greater than the base temperature');
  }
};
