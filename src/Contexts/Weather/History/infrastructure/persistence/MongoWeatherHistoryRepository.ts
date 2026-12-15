import type { Db } from 'mongodb';

import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import {
  dailyWeatherSample,
  type DailyTemperatureSample,
  type DailyWeatherSample
} from '../../../shared/domain/index.js';
import type {
  DailyWeatherRecord,
  WeatherHistoryRepository
} from '../../domain/index.js';
import {
  fromDailyWeatherDocument,
  toDailyWeatherDocument
} from '../../mappers/dailyWeatherRecordDocument.js';
import type { MongoDailyWeatherDocument } from './types/MongoWeatherDocuments.js';

export type MongoWeatherHistoryRepositoryDependencies = {
  db: Db;
};

type DailyTemperatureDocument = {
  date: string;
  temperature?: { min?: number; max?: number };
};

const TEMPERATURE_PROJECTION = {
  _id: 0,
  date: 1,
  'temperature.min': 1,
  'temperature.max': 1
};

const toSample = ({
  date,
  temperature
}: DailyTemperatureDocument): DailyTemperatureSample => ({
  date,
  ...(temperature?.min !== undefined ? { min: temperature.min } : {}),
  ...(temperature?.max !== undefined ? { max: temperature.max } : {})
});

type DailyWeatherDocument = {
  date: string;
  temperature?: { min?: number; max?: number; mean?: number };
  humidHours?: number;
  precipitationTotal?: number;
};

const WEATHER_PROJECTION = {
  ...TEMPERATURE_PROJECTION,
  'temperature.mean': 1,
  humidHours: 1,
  precipitationTotal: 1
};

const toWeatherSample = ({
  date,
  temperature,
  humidHours,
  precipitationTotal
}: DailyWeatherDocument): DailyWeatherSample =>
  dailyWeatherSample(date, {
    min: temperature?.min,
    max: temperature?.max,
    mean: temperature?.mean,
    humidHours,
    precipitation: precipitationTotal
  });

export class MongoWeatherHistoryRepository
  extends MongoRepository
  implements WeatherHistoryRepository
{
  constructor({ db }: MongoWeatherHistoryRepositoryDependencies) {
    super(db);
  }

  protected entityName(): string {
    return 'DailyWeatherRecord';
  }

  protected collectionName(): string {
    return 'weather_daily';
  }

  async replaceDays(records: DailyWeatherRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }
    const operations = records.map((record) => {
      const { _id, ...fields } = toDailyWeatherDocument(record);
      return {
        replaceOne: { filter: { _id }, replacement: fields, upsert: true }
      };
    });

    await this.handleMongoError(() =>
      this.collection().bulkWrite(operations, this.sessionOptions())
    );
  }

  async addMissingDays(records: DailyWeatherRecord[]): Promise<void> {
    if (records.length === 0) {
      return;
    }
    const operations = records.map((record) => {
      const { _id, ...fields } = toDailyWeatherDocument(record);
      return {
        updateOne: {
          filter: { _id },
          update: { $setOnInsert: fields },
          upsert: true
        }
      };
    });

    await this.handleMongoError(() =>
      this.collection().bulkWrite(operations, this.sessionOptions())
    );
  }

  async findInRange(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyWeatherRecord[]> {
    const documents = await this.collection()
      .find<MongoDailyWeatherDocument>(
        { cell, date: { $gte: from, $lte: to } },
        { sort: { date: 1 }, ...this.sessionOptions() }
      )
      .toArray();

    return documents.map(fromDailyWeatherDocument);
  }

  async findDailyTemperatures(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyTemperatureSample[]> {
    const documents = await this.collection()
      .find<DailyTemperatureDocument>(
        { cell, date: { $gte: from, $lte: to } },
        {
          projection: TEMPERATURE_PROJECTION,
          sort: { date: 1 },
          ...this.sessionOptions()
        }
      )
      .toArray();

    return documents.map(toSample);
  }

  async findDailyWeather(
    cell: string,
    from: string,
    to: string
  ): Promise<DailyWeatherSample[]> {
    const documents = await this.collection()
      .find<DailyWeatherDocument>(
        { cell, date: { $gte: from, $lte: to } },
        {
          projection: WEATHER_PROJECTION,
          sort: { date: 1 },
          ...this.sessionOptions()
        }
      )
      .toArray();

    return documents.map(toWeatherSample);
  }
}
