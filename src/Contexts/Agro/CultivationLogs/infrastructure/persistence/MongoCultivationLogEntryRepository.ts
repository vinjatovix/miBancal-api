import type { AnyBulkWriteOperation, Binary, Db, Document } from 'mongodb';

import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import { DomainConcurrentModificationException } from '../../../../shared/domain/errors/index.js';
import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoQueryTranslator } from '../../../../shared/infrastructure/persistence/mongo/MongoQueryTranslator.js';
import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type { GardenReach } from '../../../LocationSharing/domain/GardenReach.js';
import type { GardenAuthor } from '../../../shared/domain/GardenAuthor.js';
import type { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogPage } from '../../domain/entities/CultivationLogPage.js';
import {
  CROP_START_LOG_TYPES,
  type CultivationLogDirection,
  type CultivationLogFilter,
  type CultivationLogPageQuery,
  type CultivationLogPosition,
  type CultivationLogType
} from '../../domain/entities/types/index.js';
import type {
  CultivationLogEntryRepository,
  CropStartsQuery,
  CropStartWrites
} from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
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

const underTheBedItLeft = (
  filter: CultivationLogFilter
): Record<string, unknown> => {
  const { bedId, ...rest } = filter;

  return { ...rest, ...(bedId && { 'details.fromBedId': bedId }) };
};

// An entry names one crop or a set, never both. Each field has its own index,
// and an `$or` of the two inside one branch would read the log day by day.
const matchesOf = (
  filter: Record<string, unknown>
): Record<string, unknown>[] => {
  const { plantInstanceId, ...rest } = filter;

  return (
    plantInstanceId === undefined
      ? [filter]
      : [filter, { ...rest, plantInstanceIds: plantInstanceId }]
  ).map((named) => MongoQueryTranslator.toMongo(named));
};

// The branches are disjoint, so no entry comes twice. Each location has its own
// ones, because with several in one `$in` MongoDB sorts everything they match.
const branchesOf = (
  { ownerId, shared }: GardenReach,
  filter: CultivationLogFilter = {}
): Record<string, unknown>[] => {
  const matches = matchesOf(filter);
  const departures = matchesOf(underTheBedItLeft(filter));

  return [
    ...(ownerId === undefined
      ? []
      : matches.map((match) => ({ ...match, userId: toMongoId(ownerId) }))),
    ...shared.flatMap((place) => {
      const userId = toMongoId(place.ownerId);
      const locationIds = place.locationIds.map((id) => toMongoId(id));

      return locationIds.flatMap((locationId) => [
        ...matches.map((match) => ({ ...match, userId, locationId })),
        ...departures.map((departure) => ({
          ...departure,
          userId,
          originLocationId: locationId,
          locationId: { $nin: locationIds }
        }))
      ]);
    })
  ];
};

// An entry that never changed is stored without its version.
const versionOf = (version: number): Record<string, unknown> => ({
  version: version === 0 ? { $in: [0, null] } : version
});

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

  async createMany(entries: readonly CultivationLogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    const documents = entries.map((entry) =>
      this.cultivationLogEntryPersistenceMapper.toMongoDocument(entry)
    );

    await this.handleMongoError(() =>
      this.collection().insertMany(documents, this.sessionOptions())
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

  async findOfAnyOwnerById(id: string): Promise<Nullable<CultivationLogEntry>> {
    const document =
      await this.collection().findOne<MongoCultivationLogEntryDocument>(
        { _id: toMongoId(id) },
        this.sessionOptions()
      );

    return document && this.toEntry(document);
  }

  async findPageSeenFrom(
    reach: GardenReach,
    { filter, direction, limit, after }: CultivationLogPageQuery
  ): Promise<CultivationLogPage> {
    const [only, ...rest] = branchesOf(reach, filter).map((branch) => ({
      ...branch,
      ...(after && { $and: [startingAfter(after, direction)] })
    }));
    if (only === undefined) return { entries: [] };

    const documents = await this.collection()
      .find<MongoCultivationLogEntryDocument>(
        rest.length === 0 ? only : { $or: [only, ...rest] },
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

  async findAllRecordedForOthersBy({
    userId,
    username
  }: GardenAuthor): Promise<CultivationLogEntry[]> {
    const documents = await this.collection()
      .find<MongoCultivationLogEntryDocument>(
        { recordedBy: username, userId: { $ne: toMongoId(userId) } },
        this.sessionOptions()
      )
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

  async findCropStarts({
    userId,
    bedIds,
    days
  }: CropStartsQuery): Promise<CultivationLogEntry[]> {
    const documents = await this.collection()
      .find<MongoCultivationLogEntryDocument>(
        {
          userId: toMongoId(userId),
          type: { $in: [...CROP_START_LOG_TYPES] },
          bedId: { $in: bedIds.map((id) => toMongoId(id)) },
          date: { $in: [...new Set(days)] }
        },
        this.sessionOptions()
      )
      .toArray();

    return documents.map((document) => this.toEntry(document));
  }

  async writeCropStarts({
    created,
    changed,
    deleted
  }: CropStartWrites): Promise<void> {
    await this.createMany(created);
    const operations: AnyBulkWriteOperation<
      Document & { _id: string | Binary }
    >[] = [
      ...changed.map((entry) => ({
        replaceOne: {
          filter: this.asRead(entry, entry.version - 1),
          replacement: this.replacementOf(entry)
        }
      })),
      ...deleted.map((entry) => ({
        deleteOne: { filter: this.asRead(entry, entry.version) }
      }))
    ];
    if (operations.length === 0) return;

    const { matchedCount, deletedCount } = await this.handleMongoError(() =>
      this.collection().bulkWrite(operations, this.sessionOptions())
    );

    if (matchedCount + deletedCount !== operations.length) {
      throw new DomainConcurrentModificationException();
    }
  }

  private asRead(
    { id, userId }: CultivationLogEntry,
    version: number
  ): Record<string, unknown> {
    return {
      _id: toMongoId(id),
      userId: toMongoId(userId),
      ...versionOf(version)
    };
  }

  private replacementOf(entry: CultivationLogEntry): Document {
    const { _id, ...replacement } =
      this.cultivationLogEntryPersistenceMapper.toMongoDocument(entry);

    return replacement;
  }

  private toEntry(
    document: MongoCultivationLogEntryDocument
  ): CultivationLogEntry {
    return this.cultivationLogEntryPersistenceMapper.fromMongoDocument(
      document
    );
  }
}
