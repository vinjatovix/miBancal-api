import type { CellClimatology } from '../../Climatology/domain/index.js';
import type {
  WeatherForecast,
  WeatherForecastDay
} from '../../Forecast/domain/index.js';
import {
  dailyWeatherSample,
  type DailyWeatherSample
} from '../../shared/domain/index.js';

export type WeatherOutlook = {
  cell: string;
  today: string;
  past: DailyWeatherSample[];
  forecast: DailyWeatherSample[];
  typical?: CellClimatology;
};

export type PastDaysSources = {
  from: string;
  today: string;
  stored: readonly DailyWeatherSample[];
  provider: readonly DailyWeatherSample[];
};

const withinPast = (
  { date }: DailyWeatherSample,
  { from, today }: Pick<PastDaysSources, 'from' | 'today'>
): boolean => date >= from && date < today;

export const mergePastDays = (
  sources: PastDaysSources
): DailyWeatherSample[] => {
  const byDay = new Map<string, DailyWeatherSample>();

  for (const sample of [...sources.provider, ...sources.stored]) {
    if (withinPast(sample, sources)) byDay.set(sample.date, sample);
  }

  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
};

const forecastDaySample = ({
  date,
  temperature: { min, max, mean },
  humidHours,
  precipitation
}: WeatherForecastDay): DailyWeatherSample =>
  dailyWeatherSample(date, { min, max, mean, humidHours, precipitation });

export const providerSamples = (
  forecast: Pick<WeatherForecast, 'recentDays' | 'days'>
): DailyWeatherSample[] => [
  ...forecast.recentDays,
  ...forecast.days.map(forecastDaySample)
];

export const forecastFrom = (
  samples: readonly DailyWeatherSample[],
  today: string
): DailyWeatherSample[] => samples.filter(({ date }) => date >= today);
