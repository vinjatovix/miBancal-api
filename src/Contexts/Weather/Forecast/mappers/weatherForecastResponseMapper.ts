import type { WeatherForecast, WeatherForecastDay } from '../domain/index.js';

export type WeatherForecastResponse = {
  cell: string;
  coordinates: { latitude: number; longitude: number };
  source: WeatherForecast['source'];
  cache: {
    stale: boolean;
    generatedAt: string;
    expiresAt: string;
  };
  days: WeatherForecastDay[];
};

const toResponseDay = (day: WeatherForecastDay): WeatherForecastDay => {
  const result: WeatherForecastDay = {
    date: day.date,
    temperature: { ...day.temperature }
  };
  if (day.precipitation !== undefined) {
    result.precipitation = day.precipitation;
  }
  return result;
};

export const toWeatherForecastResponse = (
  forecast: WeatherForecast
): WeatherForecastResponse => ({
  cell: forecast.cell,
  coordinates: forecast.coordinates,
  source: forecast.source,
  cache: {
    stale: forecast.stale,
    generatedAt: forecast.generatedAt,
    expiresAt: forecast.expiresAt
  },
  days: forecast.days.map(toResponseDay)
});
