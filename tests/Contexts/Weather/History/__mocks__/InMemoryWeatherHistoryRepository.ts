import type {
  DailyWeatherRecord,
  WeatherHistoryRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import {
  dailyWeatherSample,
  type DailyTemperatureSample,
  type DailyWeatherSample
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';

const sampleOf = ({
  date,
  temperature: { min, max }
}: DailyWeatherRecord): DailyTemperatureSample => ({
  date,
  ...(min !== undefined ? { min } : {}),
  ...(max !== undefined ? { max } : {})
});

const weatherSampleOf = ({
  date,
  temperature: { min, max, mean },
  humidHours,
  precipitationTotal
}: DailyWeatherRecord): DailyWeatherSample =>
  dailyWeatherSample(date, {
    min,
    max,
    mean,
    humidHours,
    precipitation: precipitationTotal
  });

const byDate = (a: DailyWeatherRecord, b: DailyWeatherRecord): number =>
  a.date.localeCompare(b.date);

export class InMemoryWeatherHistoryRepository implements WeatherHistoryRepository {
  private readonly daysByCell = new Map<
    string,
    Map<string, DailyWeatherRecord>
  >();

  constructor(records: ReadonlyArray<DailyWeatherRecord> = []) {
    for (const record of records) {
      this.daysOf(record.cell).set(record.date, record);
    }
  }

  replaceDays(records: DailyWeatherRecord[]): Promise<void> {
    for (const record of records) {
      this.daysOf(record.cell).set(record.date, record);
    }
    return Promise.resolve();
  }

  addMissingDays(records: DailyWeatherRecord[]): Promise<void> {
    for (const record of records) {
      const days = this.daysOf(record.cell);
      if (!days.has(record.date)) {
        days.set(record.date, record);
      }
    }
    return Promise.resolve();
  }

  findInRange(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyWeatherRecord[]> {
    return Promise.resolve(this.inRange(cell, from, to));
  }

  findDailyTemperatures(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyTemperatureSample[]> {
    return Promise.resolve(this.inRange(cell, from, to).map(sampleOf));
  }

  findDailyWeather(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyWeatherSample[]> {
    return Promise.resolve(this.inRange(cell, from, to).map(weatherSampleOf));
  }

  storedDay(cell: string, date: string): DailyWeatherRecord | undefined {
    return this.daysByCell.get(cell)?.get(date);
  }

  storedDays(cell: string): DailyWeatherRecord[] {
    return [...(this.daysByCell.get(cell)?.values() ?? [])].sort(byDate);
  }

  private inRange(
    cell: string,
    from: string,
    to: string
  ): DailyWeatherRecord[] {
    return this.storedDays(cell).filter(
      (record) => record.date >= from && record.date <= to
    );
  }

  private daysOf(cell: string): Map<string, DailyWeatherRecord> {
    const existing = this.daysByCell.get(cell);
    if (existing !== undefined) {
      return existing;
    }
    const created = new Map<string, DailyWeatherRecord>();
    this.daysByCell.set(cell, created);
    return created;
  }
}
