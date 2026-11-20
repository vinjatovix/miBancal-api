import type {
  QueryHistoryResult,
  UncoveredRange
} from '../application/useCases/QueryHistory.js';
import type { DailyTemperature } from '../domain/index.js';

export type WeatherHistoryDay = {
  date: string;
  temperature: DailyTemperature;
  precipitation?: number;
};

export type WeatherHistoryResponse = {
  cell: string;
  coordinates: { latitude: number; longitude: number };
  range: { from: string; to: string };
  days: WeatherHistoryDay[];
  uncovered: UncoveredRange[];
};

const toHistoryDay = (
  record: QueryHistoryResult['records'][number]
): WeatherHistoryDay => {
  const day: WeatherHistoryDay = {
    date: record.date,
    temperature: { ...record.temperature }
  };
  if (record.precipitationTotal !== undefined) {
    day.precipitation = record.precipitationTotal;
  }
  return day;
};

export const toWeatherHistoryResponse = (
  result: QueryHistoryResult
): WeatherHistoryResponse => ({
  cell: result.cell,
  coordinates: result.coordinates,
  range: result.range,
  days: result.records.map(toHistoryDay),
  uncovered: result.uncovered.map(({ from, to }) => ({ from, to }))
});
