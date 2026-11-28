import type { DailyTemperatureSample } from './DailyTemperatureSample.js';

export type DailyWeatherSample = DailyTemperatureSample & {
  mean?: number;
  relativeHumidityMean?: number;
  leafWetnessProbabilityMean?: number;
};

export type DailyWeatherMeasurements = {
  readonly [K in keyof Omit<DailyWeatherSample, 'date'>]?:
    DailyWeatherSample[K] | undefined;
};

export const dailyWeatherSample = (
  date: string,
  {
    min,
    max,
    mean,
    relativeHumidityMean,
    leafWetnessProbabilityMean
  }: DailyWeatherMeasurements
): DailyWeatherSample => ({
  date,
  ...(min !== undefined && { min }),
  ...(max !== undefined && { max }),
  ...(mean !== undefined && { mean }),
  ...(relativeHumidityMean !== undefined && { relativeHumidityMean }),
  ...(leafWetnessProbabilityMean !== undefined && {
    leafWetnessProbabilityMean
  })
});
