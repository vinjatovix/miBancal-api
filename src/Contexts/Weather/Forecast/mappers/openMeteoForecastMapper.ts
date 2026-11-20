import type { ProviderForecast } from '../domain/index.js';
import type {
  WeatherForecastDay,
  WeatherTemperature
} from '../domain/index.js';

type DailyBlock = {
  time?: string[];
  temperature_2m_min?: Array<number | null>;
  temperature_2m_max?: Array<number | null>;
  temperature_2m_mean?: Array<number | null>;
  precipitation_sum?: Array<number | null>;
};

export type OpenMeteoForecastPayload = {
  latitude?: number;
  longitude?: number;
  daily?: DailyBlock;
};

const measurementAt = (
  values: Array<number | null> | undefined,
  index: number
): number | undefined => {
  const value = values?.[index];
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
};

const assignIfPresent = (
  target: WeatherTemperature,
  key: keyof WeatherTemperature,
  value: number | undefined
): void => {
  if (value !== undefined) {
    target[key] = value;
  }
};

const buildDay = (daily: DailyBlock, index: number): WeatherForecastDay => {
  const temperature: WeatherTemperature = {};
  assignIfPresent(
    temperature,
    'min',
    measurementAt(daily.temperature_2m_min, index)
  );
  assignIfPresent(
    temperature,
    'max',
    measurementAt(daily.temperature_2m_max, index)
  );
  assignIfPresent(
    temperature,
    'mean',
    measurementAt(daily.temperature_2m_mean, index)
  );

  const day: WeatherForecastDay = {
    date: daily.time?.[index] ?? '',
    temperature
  };

  const precipitation = measurementAt(daily.precipitation_sum, index);
  if (precipitation !== undefined) {
    day.precipitation = precipitation;
  }

  return day;
};

export const mapOpenMeteoForecast = (
  payload: OpenMeteoForecastPayload,
  fallback: { latitude: number; longitude: number }
): ProviderForecast => {
  const daily = payload.daily ?? {};
  const dates = daily.time ?? [];

  return {
    coordinates: {
      latitude:
        typeof payload.latitude === 'number'
          ? payload.latitude
          : fallback.latitude,
      longitude:
        typeof payload.longitude === 'number'
          ? payload.longitude
          : fallback.longitude
    },
    days: dates.map((_, index) => buildDay(daily, index))
  };
};
