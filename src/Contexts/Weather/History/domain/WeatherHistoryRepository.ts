import type { DailyWeatherRecord } from './DailyWeatherRecord.js';

export interface WeatherHistoryRepository {
  upsert(record: DailyWeatherRecord): Promise<void>;
  findInRange(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyWeatherRecord[]>;
}
