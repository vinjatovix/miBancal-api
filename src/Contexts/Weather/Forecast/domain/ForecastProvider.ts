import type { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { DailyWeatherSample } from '../../shared/domain/index.js';
import type { WeatherForecastDay } from './WeatherForecast.js';

export type ProviderForecast = {
  coordinates: { latitude: number; longitude: number };
  timezone?: string;
  recentDays: DailyWeatherSample[];
  days: WeatherForecastDay[];
};

export type ForecastRequest = {
  coordinates: Coordinates;
  days: number;
  pastDays: number;
};

export interface ForecastProvider {
  fetchForecast(request: ForecastRequest): Promise<ProviderForecast>;
}
