import type { Db } from 'mongodb';

import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoQueryTranslator } from '../../../../shared/infrastructure/persistence/mongo/MongoQueryTranslator.js';
import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogPage } from '../../domain/entities/CultivationLogPage.js';
import type {
  CultivationLogDirection,
  CultivationLogPageQuery,
  CultivationLogPosition,
  CultivationLogType
} from '../../domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { CultivationLogEntryPersistenceMapper } from '../../mappers/interfaces/CultivationLogEntryPersistenceMapper.js';
import type { MongoCultivationLogEntryDocument } from './types/MongoCultivationLogEntryDocument.js';

export type MongoCultivationLogEntryRepositoryDependencies = {
  db: Db;
  cultivationLogEntryPersistenceMapper: CultivationLogEntryPersistenceMapper;
};

// The bound on `date` outside the `$or` lets the index scan start at that day
// instead of at the first entry of the owner.
const startingAfter = (
  { date, recordedAt, id }: CultivationLogPosition,
  direction: CultivationLogDirection
): Record<string, unknown> => {
  const beyond = direction === 'asc' ? '$gt' : '$lt';

  return {
    date: { [`${beyond}e`]: date },
    $or: [
      { date: { [beyond]: date } },
      { date, recordedAt: { [beyond]: recordedAt } },
      { date, recordedAt, _id: { [beyond]: toMongoId(id) } }
    ]
  };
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

  async findOwnedById(
    id: string,
    userId: string
  ): Promise<Nullable<CultivationLogEntry>> {
    const document =
      await this.collection().findOne<MongoCultivationLogEntryDocument>(
        { _id: toMongoId(id), userId: toMongoId(userId) },
        this.sessionOptions()
      );

    return document && this.toEntry(document);
  }

  async findPageOwnedBy(
    userId: string,
    { filter, direction, limit, after }: CultivationLogPageQuery
  ): Promise<CultivationLogPage> {
    const documents = await this.collection()
      .find<MongoCultivationLogEntryDocument>(
        {
          ...MongoQueryTranslator.toMongo(filter),
          ...(after && startingAfter(after, direction)),
          userId: toMongoId(userId)
        },
        this.sessionOptions()
      )
      .sort({ date: direction, recordedAt: direction, _id: direction })
      .limit(limit + 1)
      .toArray();

    const entries = documents
      .slice(0, limit)
      .map((document) => this.toEntry(document));
    const last = entries.at(-1);

    return {
      entries,
      ...(documents.length > limit && last && { next: last.position })
    };
  }

  async findAllOwnedBy(userId: string): Promise<CultivationLogEntry[]> {
    const documents = await this.collection()
      .find<MongoCultivationLogEntryDocument>(
        { userId: toMongoId(userId) },
        this.sessionOptions()
      )
      .sort({ date: 1, recordedAt: 1, _id: 1 })
      .toArray();

    return documents.map((document) => this.toEntry(document));
  }

  async findLaterThan(
    userId: string,
    type: CultivationLogType,
    day: CalendarDate
  ): Promise<CultivationLogEntry[]> {
    const documents = await this.collection()
      .find<MongoCultivationLogEntryDocument>(
        { userId: toMongoId(userId), type, date: { $gt: day.toString() } },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toEntry(document));
  }

  private toEntry(
    document: MongoCultivationLogEntryDocument
  ): CultivationLogEntry {
    return this.cultivationLogEntryPersistenceMapper.fromMongoDocument(
      document
    );
  }
}
