import {
  deriveGrowingDegreeDays,
  selectAgronomicFields,
  type AgronomicDayFields
} from '../../shared/domain/index.js';
import type {
  QueryHistoryResult,
  UncoveredRange
} from '../application/useCases/QueryHistory.js';
import type { DailyTemperature, DailyWeatherRecord } from '../domain/index.js';

export type WeatherHistoryDay = {
  date: string;
  temperature: DailyTemperature;
  precipitation?: number;
} & Omit<AgronomicDayFields, 'precipitationProbability' | 'leafWetness'>;

export type WeatherHistoryResponse = {
  cell: string;
  coordinates: { latitude: number; longitude: number };
  range: { from: string; to: string };
  days: WeatherHistoryDay[];
  uncovered: UncoveredRange[];
};

const agronomicSource = (
  record: DailyWeatherRecord,
  result: QueryHistoryResult
): AgronomicDayFields => {
  const gdd = deriveGrowingDegreeDays(record.temperature);
  const moon = result.moonByDate.get(record.date);
  return {
    ...record.agronomy,
    ...(gdd !== undefined ? { gdd } : {}),
    ...(moon !== undefined ? { moon } : {})
  };
};

const toHistoryDay = (
  record: DailyWeatherRecord,
  result: QueryHistoryResult
): WeatherHistoryDay => ({
  date: record.date,
  temperature: { ...record.temperature },
  ...(record.precipitationTotal !== undefined
    ? { precipitation: record.precipitationTotal }
    : {}),
  ...selectAgronomicFields(agronomicSource(record, result), result.variables)
});

export const toWeatherHistoryResponse = (
  result: QueryHistoryResult
): WeatherHistoryResponse => ({
  cell: result.cell,
  coordinates: result.coordinates,
  range: result.range,
  days: result.records.map((record) => toHistoryDay(record, result)),
  uncovered: result.uncovered.map(({ from, to }) => ({ from, to }))
});
