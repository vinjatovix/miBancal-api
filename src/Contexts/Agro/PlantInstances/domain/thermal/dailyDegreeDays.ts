import type { PlantThermal } from '../../../Plants/domain/value-objects/PlantThermal.js';
import type { DayTemperatures } from './SiteWeather.js';

export type DegreeDayProfile = Pick<
  PlantThermal,
  'baseTemperature' | 'upperCutoff'
>;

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
