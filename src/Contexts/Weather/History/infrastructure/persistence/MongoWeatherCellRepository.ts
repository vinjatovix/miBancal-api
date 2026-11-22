import type { Db } from 'mongodb';

import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type {
  MarkBackfilledInput,
  RegisterCellInput,
  WeatherCellPrimitives,
  WeatherCellRepository
} from '../../domain/index.js';
import type { MongoWeatherCellDocument } from './types/MongoWeatherDocuments.js';

export type MongoWeatherCellRepositoryDependencies = {
  db: Db;
};

const toPrimitives = (
  document: MongoWeatherCellDocument
): WeatherCellPrimitives => ({
  cell: document._id,
  coordinates: document.coordinates,
  firstRequestedAt: document.firstRequestedAt,
  lastRequestedAt: document.lastRequestedAt,
  ...(document.coveredFrom !== undefined
    ? { coveredFrom: document.coveredFrom }
    : {}),
  ...(document.coveredTo !== undefined
    ? { coveredTo: document.coveredTo }
    : {}),
  ...(document.lastBackfillAt !== undefined
    ? { lastBackfillAt: document.lastBackfillAt }
    : {}),
  ...(document.measurementSet !== undefined
    ? { measurementSet: document.measurementSet }
    : {})
});

export class MongoWeatherCellRepository
  extends MongoRepository
  implements WeatherCellRepository
{
  constructor({ db }: MongoWeatherCellRepositoryDependencies) {
    super(db);
  }

  protected entityName(): string {
    return 'WeatherCell';
  }

  protected collectionName(): string {
    return 'weather_cells';
  }

  async register({ cell, coordinates, now }: RegisterCellInput): Promise<void> {
    await this.handleMongoError(() =>
      this.collection().updateOne(
        { _id: cell },
        {
          $setOnInsert: { coordinates, firstRequestedAt: now },
          $set: { lastRequestedAt: now }
        },
        { upsert: true, ...this.sessionOptions() }
      )
    );
  }

  async findAll(): Promise<WeatherCellPrimitives[]> {
    const documents = await this.collection()
      .find<MongoWeatherCellDocument>({}, this.sessionOptions())
      .toArray();

    return documents.map(toPrimitives);
  }

  async markBackfilled({
    cell,
    coveredFrom,
    coveredTo,
    measurementSet,
    now
  }: MarkBackfilledInput): Promise<void> {
    await this.handleMongoError(() =>
      this.collection().updateOne(
        { _id: cell },
        {
          $set: { coveredFrom, coveredTo, measurementSet, lastBackfillAt: now }
        },
        this.sessionOptions()
      )
    );
  }
}
