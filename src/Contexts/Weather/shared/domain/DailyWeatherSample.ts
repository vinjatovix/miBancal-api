import type { DailyTemperatureSample } from './DailyTemperatureSample.js';

export type DailyWeatherSample = DailyTemperatureSample & {
  mean?: number;
  humidHours?: number;
  precipitation?: number;
};

export type DailyWeatherMeasurements = {
  readonly [K in keyof Omit<DailyWeatherSample, 'date'>]?:
    DailyWeatherSample[K] | undefined;
};

export const dailyWeatherSample = (
  date: string,
  { min, max, mean, humidHours, precipitation }: DailyWeatherMeasurements
): DailyWeatherSample => ({
  date,
  ...(min !== undefined && { min }),
  ...(max !== undefined && { max }),
  ...(mean !== undefined && { mean }),
  ...(humidHours !== undefined && { humidHours }),
  ...(precipitation !== undefined && { precipitation })
});
