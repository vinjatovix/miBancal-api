export type WeatherTemperature = {
  min?: number;
  max?: number;
  mean?: number;
};

export type WeatherForecastDay = {
  date: string;
  temperature: WeatherTemperature;
  precipitation?: number;
};

export const FORECAST_SOURCE = 'open-meteo';
export type ForecastSource = typeof FORECAST_SOURCE;

export type WeatherForecast = {
  cell: string;
  coordinates: { latitude: number; longitude: number };
  source: ForecastSource;
  generatedAt: string;
  expiresAt: string;
  stale: boolean;
  days: WeatherForecastDay[];
};
