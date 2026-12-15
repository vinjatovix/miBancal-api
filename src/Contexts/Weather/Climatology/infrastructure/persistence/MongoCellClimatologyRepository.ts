import type { Db } from 'mongodb';

import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type {
  CellClimatology,
  CellClimatologyRepository
} from '../../domain/index.js';
import {
  fromCellClimatologyDocument,
  toCellClimatologyDocument
} from '../../mappers/cellClimatologyDocument.js';
import type { MongoClimatologyDocument } from './types/MongoClimatologyDocument.js';

export type MongoCellClimatologyRepositoryDependencies = {
  db: Db;
};

type ComputedAtDocument = Pick<MongoClimatologyDocument, '_id' | 'computedAt'>;

export class MongoCellClimatologyRepository
  extends MongoRepository
  implements CellClimatologyRepository
{
  constructor({ db }: MongoCellClimatologyRepositoryDependencies) {
    super(db);
  }

  protected entityName(): string {
    return 'CellClimatology';
  }

  protected collectionName(): string {
    return 'weather_climatology';
  }

  async save(climatology: CellClimatology): Promise<void> {
    const { _id, ...fields } = toCellClimatologyDocument(climatology);

    await this.handleMongoError(() =>
      this.collection().replaceOne({ _id }, fields, {
        upsert: true,
        ...this.sessionOptions()
      })
    );
  }

  async findByCell(cell: string): Promise<CellClimatology | undefined> {
    const document = await this.collection().findOne<MongoClimatologyDocument>(
      { _id: cell },
      this.sessionOptions()
    );

    return document === null
      ? undefined
      : fromCellClimatologyDocument(document);
  }

  async findComputedAtByCell(): Promise<Map<string, Date>> {
    const documents = await this.collection()
      .find<ComputedAtDocument>(
        {},
        { projection: { computedAt: 1 }, ...this.sessionOptions() }
      )
      .toArray();

    return new Map(
      documents.map(({ _id, computedAt }) => [_id, computedAt] as const)
    );
  }
}
