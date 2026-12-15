import type { DayTemperatures } from '../siteWeather/index.js';

export type DegreeDayProfile = {
  readonly baseTemperature: number;
  readonly upperCutoff?: number | undefined;
};

const clampedTemperature = (
  temperature: number,
  { baseTemperature, upperCutoff }: DegreeDayProfile
): number =>
  Math.max(
    baseTemperature,
    upperCutoff === undefined ? temperature : Math.min(temperature, upperCutoff)
  );

export const dailyDegreeDays = (
  { min, max }: DayTemperatures,
  profile: DegreeDayProfile
): number =>
  Math.max(
    0,
    (clampedTemperature(min, profile) + clampedTemperature(max, profile)) / 2 -
      profile.baseTemperature
  );
