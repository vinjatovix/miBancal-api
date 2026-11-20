export type DailyTemperature = {
  min?: number;
  max?: number;
  mean?: number;
};

export type DailyMeasurements = {
  temperature: DailyTemperature;
  precipitationTotal?: number;
};

export const DAILY_WEATHER_SOURCES = ['archive', 'forecast-snapshot'] as const;
export type DailyWeatherSource = (typeof DAILY_WEATHER_SOURCES)[number];
