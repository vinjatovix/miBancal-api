import {
  selectAgronomicFields,
  type AgronomicDayFields
} from '../../shared/domain/index.js';
import type { ForecastView } from '../application/useCases/GetForecast.js';
import type {
  WeatherForecast,
  WeatherForecastDay,
  WeatherTemperature
} from '../domain/index.js';

export type WeatherForecastResponseDay = {
  date: string;
  temperature: WeatherTemperature;
  precipitation?: number;
} & AgronomicDayFields;

export type WeatherForecastResponse = {
  cell: string;
  coordinates: { latitude: number; longitude: number };
  source: WeatherForecast['source'];
  cache: {
    stale: boolean;
    generatedAt: string;
    expiresAt: string;
  };
  days: WeatherForecastResponseDay[];
};

const agronomicSource = (
  day: WeatherForecastDay,
  view: ForecastView
): AgronomicDayFields => {
  const moon = view.moonByDate.get(day.date);
  return moon !== undefined ? { ...day, moon } : day;
};

const toResponseDay = (
  day: WeatherForecastDay,
  view: ForecastView
): WeatherForecastResponseDay => ({
  date: day.date,
  temperature: { ...day.temperature },
  ...(day.precipitation !== undefined
    ? { precipitation: day.precipitation }
    : {}),
  ...selectAgronomicFields(agronomicSource(day, view), view.variables)
});

export const toWeatherForecastResponse = (
  view: ForecastView
): WeatherForecastResponse => ({
  cell: view.cell,
  coordinates: view.coordinates,
  source: view.source,
  cache: {
    stale: view.stale,
    generatedAt: view.generatedAt,
    expiresAt: view.expiresAt
  },
  days: view.days.map((day) => toResponseDay(day, view))
});
