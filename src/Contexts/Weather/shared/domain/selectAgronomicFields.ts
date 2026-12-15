import type { AgronomicMeasurements } from './AgronomicMeasurements.js';
import type { MoonData } from './LunarEphemeris.js';
import {
  WEATHER_VARIABLES,
  type WeatherVariableSelection
} from './WeatherVariable.js';

export type AgronomicDayFields = AgronomicMeasurements & { moon?: MoonData };

export const selectAgronomicFields = (
  source: AgronomicDayFields,
  selection: WeatherVariableSelection
): AgronomicDayFields =>
  Object.fromEntries(
    WEATHER_VARIABLES.filter(
      (variable) => selection.has(variable) && source[variable] !== undefined
    ).map((variable) => [variable, source[variable]])
  );
