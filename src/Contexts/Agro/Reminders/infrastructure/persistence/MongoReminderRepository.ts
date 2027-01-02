import type { Db } from 'mongodb';

import type { ExactFilter } from '../../../../../shared/domain/query/interfaces/ExactFilter.js';
import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { SortOptions } from '../../../../../shared/domain/query/interfaces/SortOptions.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { MongoCrudRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoCrudRepository.js';
import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoPageQuery } from '../../../../shared/infrastructure/persistence/mongo/MongoPageQuery.js';
import type { BedReach } from '../../../LocationSharing/domain/GardenReach.js';
import type { GardenAuthor } from '../../../shared/domain/GardenAuthor.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderFilter } from '../../domain/entities/types/ReminderFilter.js';
import type { ReminderPrimitives } from '../../domain/entities/types/ReminderPrimitives.js';
import type { LoggedEntryKey } from '../../domain/LoggedAction.js';
import type {
  ReminderListOptions,
  ReminderRepository
} from '../../domain/repositories/interfaces/ReminderRepository.js';
import type { ReminderPersistenceMapper } from '../../mappers/interfaces/ReminderPersistenceMapper.js';
import type { MongoReminderDocument } from './types/MongoReminderDocument.js';

export type MongoReminderRepositoryDependencies = {
  db: Db;
  reminderPersistenceMapper: ReminderPersistenceMapper;
};

const ID_LIST_FIELDS = ['plantInstanceIds', 'recordedEntryIds'] as const;

const NO_PAGINATION: PaginationParams = { page: 1, limit: 1 };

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

// The scope and the client can both name beds, so neither may replace the other.
const branchesOf = (
  { ownerId, sharedBeds }: BedReach,
  matches: Record<string, unknown>
): Record<string, unknown>[] => [
  ...(ownerId === undefined
    ? []
    : [{ ...matches, userId: toMongoId(ownerId) }]),
  ...sharedBeds.map((beds) => ({
    $and: [
      {
        userId: toMongoId(beds.ownerId),
        bedId: { $in: beds.bedIds.map((id) => toMongoId(id)) }
      },
      matches
    ]
  }))
];

const emptyPage = ({
  page,
  limit
}: PaginationParams = NO_PAGINATION): PaginatedResult<Reminder> => ({
  data: [],
  pagination: { page, limit, totalPages: 0, totalItems: 0 }
});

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

    if (typeof patch.set.bedId === 'string') {
      patch.set.bedId = toMongoId(patch.set.bedId);
    }

    for (const field of ID_LIST_FIELDS) {
      const ids = patch.set[field];
      if (Array.isArray(ids)) {
        patch.set[field] = (ids as string[]).map((id) => toMongoId(id));
      }
    }

    const closing = patch.set.resolvedByEntry as LoggedEntryKey | undefined;
    if (closing !== undefined) {
      patch.set.resolvedByEntry = { ...closing, id: toMongoId(closing.id) };
    }

    return patch;
  }

  async create(reminder: Reminder): Promise<void> {
    const document = this.toMongoDocument(reminder);

    await this.handleMongoError(() =>
      this.collection().insertOne(document, this.sessionOptions())
    );
  }

  async findOfAnyOwnerById(id: string): Promise<Nullable<Reminder>> {
    return this.findOneDomain({ _id: toMongoId(id) });
  }

  async listWithin(
    reach: BedReach,
    { filter, sort, pagination }: ReminderListOptions
  ): Promise<PaginatedResult<Reminder>> {
    const [only, ...rest] = branchesOf(reach, this.toMongoFilter(filter));
    if (only === undefined) return emptyPage(pagination);

    const page = await MongoPageQuery.find<MongoReminderDocument>(
      this.db.collection(this.collectionName()),
      {
        filter: rest.length === 0 ? only : { $or: [only, ...rest] },
        sort: withDayOrder(sort),
        ...(pagination && { pagination })
      }
    );

    return {
      data: page.documents.map((document) => this.toDomain(document)),
      pagination: page.pagination
    };
  }

  async findAllOwnedBy(userId: string): Promise<Reminder[]> {
    const documents = await this.collection()
      .find<MongoReminderDocument>({ userId: toMongoId(userId) })
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }

  async findAllPlannedForOthersBy({
    userId,
    username
  }: GardenAuthor): Promise<Reminder[]> {
    const documents = await this.collection()
      .find<MongoReminderDocument>({
        'metadata.createdBy': username,
        origin: 'user',
        userId: { $ne: toMongoId(userId) }
      })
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

  async findPendingWithCropsForBed(
    userId: string,
    bedId: string
  ): Promise<Reminder[]> {
    return this.findAllPending({
      userId: toMongoId(userId),
      bedId: toMongoId(bedId),
      scope: 'crops'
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

  async findPendingFollowUpsOf(
    userId: string,
    reminderIds: readonly string[]
  ): Promise<Reminder[]> {
    if (reminderIds.length === 0) return [];

    return this.findAllPending({
      userId: toMongoId(userId),
      'cause.previousReminderId': {
        $in: reminderIds.map((id) => toMongoId(id))
      }
    });
  }

  // The ids find them and each link has its index. The instant, which tells two
  // entries of the same id apart, is for the aggregate to compare.
  async findClosedByEntry(
    userId: string,
    entry: LoggedEntryKey
  ): Promise<Reminder[]> {
    const ownerId = toMongoId(userId);
    const entryId = toMongoId(entry.id);
    const linked = await this.findAllMatching({
      $or: [
        { userId: ownerId, 'resolvedByEntry.id': entryId },
        { userId: ownerId, recordedEntryIds: entryId }
      ]
    });

    return linked.filter((reminder) => reminder.isClosedBy(entry));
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
    return this.findAllMatching({ ...filter, status: 'pending' });
  }

  private async findAllMatching(
    filter: Record<string, unknown>
  ): Promise<Reminder[]> {
    const documents = await this.collection()
      .find<MongoReminderDocument>(filter, this.sessionOptions())
      .toArray();

    return documents.map((document) => this.toDomain(document));
  }
}
