import type { ArchiveDay, DailyTemperature } from '../domain/index.js';

type DailyBlock = {
  time?: string[];
  temperature_2m_min?: Array<number | null>;
  temperature_2m_max?: Array<number | null>;
  temperature_2m_mean?: Array<number | null>;
  precipitation_sum?: Array<number | null>;
};

export type OpenMeteoArchivePayload = {
  daily?: DailyBlock;
};

const measurementAt = (
  values: Array<number | null> | undefined,
  index: number
): number | undefined => {
  const value = values?.[index];
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
};

const assignIfPresent = (
  target: DailyTemperature,
  key: keyof DailyTemperature,
  value: number | undefined
): void => {
  if (value !== undefined) {
    target[key] = value;
  }
};

const buildDay = (daily: DailyBlock, index: number): ArchiveDay => {
  const temperature: DailyTemperature = {};
  assignIfPresent(
    temperature,
    'min',
    measurementAt(daily.temperature_2m_min, index)
  );
  assignIfPresent(
    temperature,
    'max',
    measurementAt(daily.temperature_2m_max, index)
  );
  assignIfPresent(
    temperature,
    'mean',
    measurementAt(daily.temperature_2m_mean, index)
  );

  const day: ArchiveDay = {
    date: daily.time?.[index] ?? '',
    temperature
  };

  const precipitation = measurementAt(daily.precipitation_sum, index);
  if (precipitation !== undefined) {
    day.precipitationTotal = precipitation;
  }

  return day;
};

export const mapOpenMeteoArchive = (
  payload: OpenMeteoArchivePayload
): ArchiveDay[] => {
  const daily = payload.daily ?? {};
  return (daily.time ?? []).map((_, index) => buildDay(daily, index));
};
