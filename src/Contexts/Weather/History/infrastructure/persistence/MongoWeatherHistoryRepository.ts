import type { Db } from 'mongodb';

import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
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

  async upsert(record: DailyWeatherRecord): Promise<void> {
    const { _id, ...fields } = toDailyWeatherDocument(record);
    const update: {
      $set: Omit<MongoDailyWeatherDocument, '_id'>;
      $unset?: { precipitationTotal: '' };
    } = { $set: fields };

    if (fields.precipitationTotal === undefined) {
      update.$unset = { precipitationTotal: '' };
    }

    await this.handleMongoError(() =>
      this.collection().updateOne({ _id }, update, {
        upsert: true,
        ...this.sessionOptions()
      })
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
}
