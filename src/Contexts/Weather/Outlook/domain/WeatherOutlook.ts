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

const withLeafWetnessOf = (
  sample: DailyWeatherSample,
  provider: DailyWeatherSample | undefined
): DailyWeatherSample => {
  const leafWetnessProbabilityMean = provider?.leafWetnessProbabilityMean;

  return leafWetnessProbabilityMean === undefined
    ? sample
    : { ...sample, leafWetnessProbabilityMean };
};

export const mergePastDays = (
  sources: PastDaysSources
): DailyWeatherSample[] => {
  const providerByDay = new Map(
    sources.provider.map((sample) => [sample.date, sample])
  );
  const byDay = new Map<string, DailyWeatherSample>();

  for (const sample of [...sources.provider, ...sources.stored]) {
    if (withinPast(sample, sources)) byDay.set(sample.date, sample);
  }

  return [...byDay.values()]
    .map((sample) => withLeafWetnessOf(sample, providerByDay.get(sample.date)))
    .sort((a, b) => a.date.localeCompare(b.date));
};

const forecastDaySample = ({
  date,
  temperature: { min, max, mean },
  relativeHumidity,
  leafWetness
}: WeatherForecastDay): DailyWeatherSample =>
  dailyWeatherSample(date, {
    min,
    max,
    mean,
    relativeHumidityMean: relativeHumidity?.mean,
    leafWetnessProbabilityMean: leafWetness?.probabilityMean
  });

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
