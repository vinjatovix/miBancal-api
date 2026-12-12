import {
  cleanAgronomicMeasurements,
  dailyWeatherSample,
  type DailyWeatherSample
} from '../../shared/domain/index.js';
import {
  dailyAgronomyIdentifiers,
  dailyPrecipitationAt,
  dailyTemperatureAt,
  humidHoursByDate,
  OPEN_METEO_BASE_DAILY_IDENTIFIERS,
  OPEN_METEO_HUMID_HOURS_IDENTIFIER,
  readDailyAgronomy,
  reportedTimezone,
  SHARED_DAILY_AGRONOMY,
  soilAgronomyByDate,
  soilAgronomyIdentifiers,
  type DailyAgronomySpec,
  type OpenMeteoSeriesBlock,
  type SoilAgronomyByDate,
  type SoilAgronomySpec
} from '../../shared/infrastructure/openMeteo/openMeteoAgronomy.js';
import type { ProviderForecast, WeatherForecastDay } from '../domain/index.js';

const FORECAST_DAILY_AGRONOMY: DailyAgronomySpec = {
  ...SHARED_DAILY_AGRONOMY,
  precipitationProbability: {
    min: 'precipitation_probability_min',
    max: 'precipitation_probability_max',
    mean: 'precipitation_probability_mean'
  },
  leafWetness: { probabilityMean: 'leaf_wetness_probability_mean' }
};

const FORECAST_SOIL_AGRONOMY: SoilAgronomySpec = {
  soilTemperature: [
    { identifier: 'soil_temperature_0cm', fromCm: 0, toCm: 0 },
    { identifier: 'soil_temperature_6cm', fromCm: 6, toCm: 6 },
    { identifier: 'soil_temperature_18cm', fromCm: 18, toCm: 18 },
    { identifier: 'soil_temperature_54cm', fromCm: 54, toCm: 54 }
  ],
  soilMoisture: [
    { identifier: 'soil_moisture_0_to_1cm', fromCm: 0, toCm: 1 },
    { identifier: 'soil_moisture_1_to_3cm', fromCm: 1, toCm: 3 },
    { identifier: 'soil_moisture_3_to_9cm', fromCm: 3, toCm: 9 },
    { identifier: 'soil_moisture_9_to_27cm', fromCm: 9, toCm: 27 },
    { identifier: 'soil_moisture_27_to_81cm', fromCm: 27, toCm: 81 }
  ]
};

export const FORECAST_DAILY_IDENTIFIERS: ReadonlyArray<string> = [
  ...OPEN_METEO_BASE_DAILY_IDENTIFIERS,
  ...dailyAgronomyIdentifiers(FORECAST_DAILY_AGRONOMY)
];

export const FORECAST_HOURLY_IDENTIFIERS: ReadonlyArray<string> = [
  OPEN_METEO_HUMID_HOURS_IDENTIFIER,
  ...soilAgronomyIdentifiers(FORECAST_SOIL_AGRONOMY)
];

export type OpenMeteoForecastPayload = {
  latitude?: number;
  longitude?: number;
  timezone?: string;
  daily?: OpenMeteoSeriesBlock;
  hourly?: OpenMeteoSeriesBlock;
};

type HourlyByDate = {
  soilOn: SoilAgronomyByDate;
  humidHours: ReadonlyMap<string, number>;
};

const buildDay = (
  daily: OpenMeteoSeriesBlock,
  { soilOn, humidHours: humidHoursOn }: HourlyByDate,
  index: number
): WeatherForecastDay => {
  const date = daily.time?.[index] ?? '';
  const precipitation = dailyPrecipitationAt(daily, index);
  const humidHours = humidHoursOn.get(date);
  const agronomy = cleanAgronomicMeasurements({
    ...readDailyAgronomy(FORECAST_DAILY_AGRONOMY, daily, index),
    ...soilOn(date)
  });

  return {
    date,
    temperature: dailyTemperatureAt(daily, index),
    ...(precipitation !== undefined ? { precipitation } : {}),
    ...(humidHours !== undefined ? { humidHours } : {}),
    ...agronomy
  };
};

const buildRecentDay = (
  daily: OpenMeteoSeriesBlock,
  humidHoursOn: ReadonlyMap<string, number>,
  index: number
): DailyWeatherSample => {
  const date = daily.time?.[index] ?? '';
  const { min, max, mean } = dailyTemperatureAt(daily, index);

  return dailyWeatherSample(date, {
    min,
    max,
    mean,
    humidHours: humidHoursOn.get(date),
    precipitation: dailyPrecipitationAt(daily, index)
  });
};

const coordinateOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' ? value : fallback;

export const mapOpenMeteoForecast = (
  payload: OpenMeteoForecastPayload,
  fallback: { latitude: number; longitude: number },
  pastDays = 0
): ProviderForecast => {
  const daily = payload.daily ?? {};
  const hourly: HourlyByDate = {
    soilOn: soilAgronomyByDate(FORECAST_SOIL_AGRONOMY, payload.hourly),
    humidHours: humidHoursByDate(payload.hourly)
  };
  const timezone = reportedTimezone(payload.timezone);
  const positions = (daily.time ?? []).map((_, index) => index);

  return {
    coordinates: {
      latitude: coordinateOr(payload.latitude, fallback.latitude),
      longitude: coordinateOr(payload.longitude, fallback.longitude)
    },
    ...(timezone !== undefined ? { timezone } : {}),
    recentDays: positions
      .slice(0, pastDays)
      .map((index) => buildRecentDay(daily, hourly.humidHours, index)),
    days: positions
      .slice(pastDays)
      .map((index) => buildDay(daily, hourly, index))
  };
};
