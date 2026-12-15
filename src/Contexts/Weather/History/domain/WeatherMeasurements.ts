import type { StoredAgronomicMeasurements } from '../../shared/domain/index.js';

export type DailyTemperature = {
  min?: number;
  max?: number;
  mean?: number;
};

export type DailyMeasurements = {
  temperature: DailyTemperature;
  precipitationTotal?: number;
  humidHours?: number;
  agronomy?: StoredAgronomicMeasurements;
};

export const DAILY_WEATHER_SOURCES = ['archive', 'forecast-snapshot'] as const;
export type DailyWeatherSource = (typeof DAILY_WEATHER_SOURCES)[number];
