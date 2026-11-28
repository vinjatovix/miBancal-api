import type {
  DailyTemperatureSample,
  DailyWeatherSample
} from '../../shared/domain/index.js';
import type { DailyWeatherRecord } from './DailyWeatherRecord.js';

export interface WeatherHistoryRepository {
  replaceDays(records: DailyWeatherRecord[]): Promise<void>;
  addMissingDays(records: DailyWeatherRecord[]): Promise<void>;
  findInRange(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyWeatherRecord[]>;
  findDailyTemperatures(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyTemperatureSample[]>;
  findDailyWeather(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyWeatherSample[]>;
}
