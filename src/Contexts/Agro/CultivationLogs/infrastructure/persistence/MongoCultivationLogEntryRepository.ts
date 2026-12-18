import type { Db } from 'mongodb';

import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { CultivationLogEntryPersistenceMapper } from '../../mappers/interfaces/CultivationLogEntryPersistenceMapper.js';
import type { MongoCultivationLogEntryDocument } from './types/MongoCultivationLogEntryDocument.js';

export type MongoCultivationLogEntryRepositoryDependencies = {
  db: Db;
  cultivationLogEntryPersistenceMapper: CultivationLogEntryPersistenceMapper;
};

export class MongoCultivationLogEntryRepository
  extends MongoRepository
  implements CultivationLogEntryRepository
{
  private readonly cultivationLogEntryPersistenceMapper: CultivationLogEntryPersistenceMapper;

  constructor({
    db,
    cultivationLogEntryPersistenceMapper
  }: MongoCultivationLogEntryRepositoryDependencies) {
    super(db);
    this.cultivationLogEntryPersistenceMapper =
      cultivationLogEntryPersistenceMapper;
  }

  protected entityName(): string {
    return 'CultivationLogEntry';
  }

  protected collectionName(): string {
    return 'cultivation_log_entries';
  }

  async create(entry: CultivationLogEntry): Promise<void> {
    const document =
      this.cultivationLogEntryPersistenceMapper.toMongoDocument(entry);

    await this.handleMongoError(() =>
      this.collection().insertOne(document, this.sessionOptions())
    );
  }

  async deleteOwned(id: string, userId: string): Promise<boolean> {
    const { deletedCount } = await this.handleMongoError(() =>
      this.collection().deleteOne(
        { _id: toMongoId(id), userId: toMongoId(userId) },
        this.sessionOptions()
      )
    );

    return deletedCount === 1;
  }

  async findAllOwnedBy(userId: string): Promise<CultivationLogEntry[]> {
    const documents = await this.collection()
      .find<MongoCultivationLogEntryDocument>(
        { userId: toMongoId(userId) },
        this.sessionOptions()
      )
      .sort({ date: 1, recordedAt: 1, _id: 1 })
      .toArray();

    return documents.map((document) =>
      this.cultivationLogEntryPersistenceMapper.fromMongoDocument(document)
    );
  }
}
