import type { CellClimatology } from '../../Climatology/domain/index.js';
import type { WeatherForecast } from '../../Forecast/domain/index.js';
import type { DailyTemperatureSample } from '../../shared/domain/index.js';

export type TemperatureOutlook = {
  cell: string;
  today: string;
  past: DailyTemperatureSample[];
  forecast: DailyTemperatureSample[];
  typical?: CellClimatology;
};

export type PastDaysSources = {
  from: string;
  today: string;
  stored: readonly DailyTemperatureSample[];
  provider: readonly DailyTemperatureSample[];
};

const withinPast = (
  { date }: DailyTemperatureSample,
  { from, today }: Pick<PastDaysSources, 'from' | 'today'>
): boolean => date >= from && date < today;

export const mergePastDays = (
  sources: PastDaysSources
): DailyTemperatureSample[] => {
  const byDay = new Map<string, DailyTemperatureSample>();

  for (const sample of [...sources.provider, ...sources.stored]) {
    if (withinPast(sample, sources)) byDay.set(sample.date, sample);
  }

  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
};

export const providerTemperatures = (
  forecast: Pick<WeatherForecast, 'recentDays' | 'days'>
): DailyTemperatureSample[] => [
  ...forecast.recentDays,
  ...forecast.days.map(({ date, temperature: { min, max } }) => ({
    date,
    ...(min !== undefined && { min }),
    ...(max !== undefined && { max })
  }))
];

export const forecastFrom = (
  samples: readonly DailyTemperatureSample[],
  today: string
): DailyTemperatureSample[] => samples.filter(({ date }) => date >= today);
