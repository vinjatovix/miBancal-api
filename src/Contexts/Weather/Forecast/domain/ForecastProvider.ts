import type { Coordinates } from '../../../shared/domain/spatial/index.js';
import type { WeatherForecastDay } from './WeatherForecast.js';

export type ProviderForecast = {
  coordinates: { latitude: number; longitude: number };
  timezone?: string;
  days: WeatherForecastDay[];
};

export type ForecastRequest = {
  coordinates: Coordinates;
  days: number;
};

export interface ForecastProvider {
  fetchForecast(request: ForecastRequest): Promise<ProviderForecast>;
}
