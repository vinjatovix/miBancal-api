import type { Db } from 'mongodb';

import type { ExactFilter } from '../../../../../shared/domain/query/interfaces/ExactFilter.js';
import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { SortOptions } from '../../../../../shared/domain/query/interfaces/SortOptions.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderFilter } from '../../domain/entities/types/ReminderFilter.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import type { ReminderPersistenceMapper } from '../../mappers/interfaces/ReminderPersistenceMapper.js';
import type { MongoReminderDocument } from './types/MongoReminderDocument.js';

export type MongoReminderRepositoryDependencies = {
  db: Db;
  reminderPersistenceMapper: ReminderPersistenceMapper;
};

// Reminders due on the same day keep a stable order across pages: `_id`
// breaks ties in the direction of the due-day sort, so the listing indexes
// serve the whole sort.
const withDayOrder = (sort: SortOptions | undefined): SortOptions => {
  const direction = sort?.scheduledDate ?? 'asc';

  return { scheduledDate: direction, _id: direction };
};

// A kebab-case slug can have the shape of a UUID, which the query translator
// would turn into a binary; the slug is matched as the string it is stored as.
const anomalySlugFilter = (
  anomaly: ExactFilter<string> | undefined
): Record<string, unknown> => {
  if (anomaly?.in !== undefined) return { anomalySlug: { $in: anomaly.in } };
  if (anomaly?.eq !== undefined) return { anomalySlug: anomaly.eq };

  return {};
};

export class MongoReminderRepository
  extends MongoCrudRepository<
    Reminder,
    ReminderPrimitives,
    MongoReminderDocument,
    ReminderFilter
  >
  implements ReminderRepository
{
  private readonly reminderPersistenceMapper: ReminderPersistenceMapper;

  constructor({
    db,
    reminderPersistenceMapper
  }: MongoReminderRepositoryDependencies) {
    super(db);
    this.reminderPersistenceMapper = reminderPersistenceMapper;
  }

  protected entityName(): string {
    return 'Reminder';
  }

  protected collectionName(): string {
    return 'reminders';
  }

  protected toDomain(document: MongoReminderDocument): Reminder {
    return this.reminderPersistenceMapper.fromMongoDocument(document);
  }

  protected toMongoDocument(entity: Reminder): MongoReminderDocument {
    return this.reminderPersistenceMapper.toMongoDocument(entity);
  }

  protected override toMongoFilter(
    filter?: ReminderFilter
  ): Record<string, unknown> {
    if (filter === undefined) return super.toMongoFilter(filter);

    const { anomaly, ...storedFields } = filter;

    return {
      ...super.toMongoFilter(storedFields),
      ...anomalySlugFilter(anomaly)
    };
  }

  protected override normalizePatch(diff: UnknownRecord): {
    set: UnknownRecord;
    unset: Record<string, ''>;
  } {
    const patch = super.normalizePatch(diff);

    if (Array.isArray(patch.set.plantInstanceIds)) {
      patch.set.plantInstanceIds = (patch.set.plantInstanceIds as string[]).map(
        (id) => toMongoId(id)
      );
    }

    return patch;
  }

  async create(reminder: Reminder): Promise<void> {
    const document = this.toMongoDocument(reminder);

    await this.handleMongoError(() =>
      this.collection().insertOne(document, this.sessionOptions())
    );
  }

  async findOwnedById(id: string, userId: string): Promise<Nullable<Reminder>> {
    return this.findOneDomain({
      _id: toMongoId(id),
      userId: toMongoId(userId)
    });
  }

  async listOwned(
    options: QueryOptions<ReminderFilter>
  ): Promise<PaginatedResult<Reminder>> {
    return this.findAll({ ...options, sort: withDayOrder(options.sort) });
  }

  async findAllOwnedBy(userId: string): Promise<Reminder[]> {
    const documents = await this.collection()
      .find<MongoReminderDocument>({ userId: toMongoId(userId) })
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findPendingForBed(userId: string, bedId: string): Promise<Reminder[]> {
    return this.findAllPending({
      userId: toMongoId(userId),
      bedId: toMongoId(bedId),
      scope: 'bed'
    });
  }

  async findPendingForCrops(
    userId: string,
    plantInstanceIds: string[]
  ): Promise<Reminder[]> {
    if (plantInstanceIds.length === 0) return [];

    return this.findAllPending({
      userId: toMongoId(userId),
      plantInstanceIds: { $in: plantInstanceIds.map((id) => toMongoId(id)) }
    });
  }

  public override async delete(
    id: string,
    expectedVersion: number
  ): Promise<boolean> {
    return super.delete(id, expectedVersion);
  }

  private async findAllPending(
    filter: Record<string, unknown>
  ): Promise<Reminder[]> {
    const documents = await this.collection()
      .find<MongoReminderDocument>(
        { ...filter, status: 'pending' },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }
}
