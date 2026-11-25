import type { Db } from 'mongodb';
import { v7 as uuidv7 } from 'uuid';

import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type {
  ArchiveSpendingEntry,
  ArchiveSpendingRepository
} from '../../domain/index.js';
import type { MongoArchiveSpendingDocument } from './types/MongoWeatherDocuments.js';

export type MongoArchiveSpendingRepositoryDependencies = {
  db: Db;
};

const toEntry = ({
  at,
  cost,
  cell,
  work
}: MongoArchiveSpendingDocument): ArchiveSpendingEntry => ({
  at,
  cost,
  cell,
  work
});

export class MongoArchiveSpendingRepository
  extends MongoRepository
  implements ArchiveSpendingRepository
{
  constructor({ db }: MongoArchiveSpendingRepositoryDependencies) {
    super(db);
  }

  protected entityName(): string {
    return 'ArchiveSpendingEntry';
  }

  protected collectionName(): string {
    return 'weather_archive_spending';
  }

  async record({ at, cost, cell, work }: ArchiveSpendingEntry): Promise<void> {
    const document: MongoArchiveSpendingDocument = {
      _id: uuidv7(),
      at,
      cost,
      cell,
      work
    };

    await this.handleMongoError(() =>
      this.collection().insertOne(document, this.sessionOptions())
    );
  }

  async findSince(at: Date): Promise<ArchiveSpendingEntry[]> {
    const documents = await this.collection()
      .find<MongoArchiveSpendingDocument>(
        { at: { $gte: at } },
        this.sessionOptions()
      )
      .toArray();

    return documents.map(toEntry);
  }
}
