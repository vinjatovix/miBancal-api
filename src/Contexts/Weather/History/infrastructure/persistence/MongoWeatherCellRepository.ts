import type { Db } from 'mongodb';

import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import {
  WeatherCell,
  type RegisterCellInput,
  type WeatherCellPrimitives,
  type WeatherCellRepository
} from '../../domain/index.js';
import type { MongoWeatherCellDocument } from './types/MongoWeatherDocuments.js';

export type MongoWeatherCellRepositoryDependencies = {
  db: Db;
};

type CoverageValue = string | number | Date;

type CoverageUpdate = {
  $set: Record<string, CoverageValue>;
  $unset: { recapturedTo: ''; recapturedFrom?: '' };
};

const presentFields = (
  fields: Record<string, CoverageValue | undefined>
): Record<string, CoverageValue> =>
  Object.fromEntries(
    Object.entries(fields).filter(
      (entry): entry is [string, CoverageValue] => entry[1] !== undefined
    )
  );

const coverageUpdate = ({
  coveredFrom,
  coveredTo,
  measurementSet,
  lastBackfillAt,
  extendedFrom,
  recapturedFrom
}: WeatherCellPrimitives): CoverageUpdate => {
  const $set = presentFields({
    coveredFrom,
    coveredTo,
    measurementSet,
    lastBackfillAt,
    extendedFrom,
    recapturedFrom
  });
  return recapturedFrom === undefined
    ? { $set, $unset: { recapturedTo: '', recapturedFrom: '' } }
    : { $set, $unset: { recapturedTo: '' } };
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
    : {}),
  ...(document.extendedFrom !== undefined
    ? { extendedFrom: document.extendedFrom }
    : {}),
  ...(document.recapturedFrom !== undefined
    ? { recapturedFrom: document.recapturedFrom }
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

  async findAll(): Promise<WeatherCell[]> {
    const documents = await this.collection()
      .find<MongoWeatherCellDocument>({}, this.sessionOptions())
      .toArray();

    return documents.map((document) =>
      WeatherCell.fromPrimitives(toPrimitives(document))
    );
  }

  async saveCoverage(cell: WeatherCell): Promise<void> {
    await this.handleMongoError(() =>
      this.collection().updateOne(
        { _id: cell.cell },
        coverageUpdate(cell.toPrimitives()),
        this.sessionOptions()
      )
    );
  }
}
