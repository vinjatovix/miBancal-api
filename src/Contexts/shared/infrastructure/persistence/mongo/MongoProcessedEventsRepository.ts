import {
  type Db,
  type Document,
  type IndexDescriptionInfo,
  MongoBulkWriteError,
  MongoServerError
} from 'mongodb';

import { EventAlreadyClaimedException } from '../../../domain/events/index.js';
import type { ProcessedEventsRepository } from '../../../domain/events/ProcessedEventsRepository.js';
import { MONGO_ERROR_CODES } from './mongoErrorCodes.js';
import { MongoRepository } from './MongoRepository.js';

const CLAIM_TTL_FIELD = 'processedAt';
const NAMESPACE_NOT_FOUND = 26;

// A TTL index is single-field: the one on the claim instant expires claims.
const isClaimTtlIndex = ({
  key,
  expireAfterSeconds
}: IndexDescriptionInfo): boolean =>
  typeof expireAfterSeconds === 'number' &&
  Object.keys(key).join() === CLAIM_TTL_FIELD;

export type MongoProcessedEventsRepositoryDependencies = {
  db: Db;
};

type ProcessedEventDocument = Document & {
  _id: string;
  consumer: string;
  eventId: string;
  processedAt: Date;
};

const buildKey = (consumer: string, eventId: string): string =>
  `${consumer}#${eventId}`;

const LAST_CHARACTER = '\uFFFF';

const claimOf = (
  consumer: string,
  eventId: string,
  processedAt: Date
): ProcessedEventDocument => ({
  _id: buildKey(consumer, eventId),
  consumer,
  eventId,
  processedAt
});

const lostEventId = (
  error: unknown,
  eventIds: readonly string[]
): string | undefined => {
  if (
    !(error instanceof MongoServerError) ||
    error.code !== MONGO_ERROR_CODES.DUPLICATE_KEY
  ) {
    return undefined;
  }
  const [first] =
    error instanceof MongoBulkWriteError ? [error.writeErrors].flat() : [];

  return eventIds[first?.index ?? 0];
};

export class MongoProcessedEventsRepository
  extends MongoRepository
  implements ProcessedEventsRepository
{
  constructor({ db }: MongoProcessedEventsRepositoryDependencies) {
    super(db);
  }

  protected entityName(): string {
    return 'ProcessedEvent';
  }

  protected collectionName(): string {
    return 'processed_events';
  }

  public async claim(
    consumer: string,
    eventId: string,
    processedAt: Date = new Date()
  ): Promise<void> {
    await this.insertClaims(consumer, [eventId], () =>
      this.collection().insertOne(
        claimOf(consumer, eventId, processedAt),
        this.sessionOptions()
      )
    );
  }

  public async claimAll(
    consumer: string,
    eventIds: readonly string[]
  ): Promise<void> {
    if (eventIds.length === 0) return;
    const processedAt = new Date();

    await this.insertClaims(consumer, eventIds, () =>
      this.collection().insertMany(
        eventIds.map((eventId) => claimOf(consumer, eventId, processedAt)),
        this.sessionOptions()
      )
    );
  }

  public async has(consumer: string, eventId: string): Promise<boolean> {
    const count = await this.handleMongoError(() =>
      this.collection().countDocuments(
        { _id: buildKey(consumer, eventId) },
        { limit: 1, ...this.sessionOptions() }
      )
    );

    return count > 0;
  }

  public async hasAll(
    consumer: string,
    eventIds: readonly string[]
  ): Promise<boolean> {
    const keys = [
      ...new Set(eventIds.map((eventId) => buildKey(consumer, eventId)))
    ];
    if (keys.length === 0) return true;

    const claimed = await this.handleMongoError(() =>
      this.collection()
        .find<Pick<ProcessedEventDocument, '_id'>>(
          { _id: { $in: keys } },
          { projection: { _id: 1 }, ...this.sessionOptions() }
        )
        .toArray()
    );

    return claimed.length === keys.length;
  }

  public async findClaimed(
    consumer: string,
    prefix: string
  ): Promise<string[]> {
    const start = buildKey(consumer, prefix);
    const documents = await this.handleMongoError(() =>
      this.collection()
        .find<Pick<ProcessedEventDocument, 'eventId'>>(
          { _id: { $gte: start, $lt: `${start}${LAST_CHARACTER}` } },
          { projection: { _id: 0, eventId: 1 }, ...this.sessionOptions() }
        )
        .toArray()
    );

    return documents.map(({ eventId }) => eventId);
  }

  public async count(): Promise<number> {
    return this.handleMongoError(() =>
      this.collection().countDocuments({}, this.sessionOptions())
    );
  }

  public async claimTtlSeconds(): Promise<number | undefined> {
    const indexes = await this.handleMongoError(() => this.claimIndexes());

    return indexes.find(isClaimTtlIndex)?.expireAfterSeconds;
  }

  private async insertClaims(
    consumer: string,
    eventIds: readonly string[],
    insert: () => Promise<unknown>
  ): Promise<void> {
    await this.handleMongoError(async () => {
      try {
        await insert();
      } catch (error: unknown) {
        const lost = lostEventId(error, eventIds);
        if (lost !== undefined) {
          throw new EventAlreadyClaimedException(consumer, lost);
        }
        throw error;
      }
    });
  }

  private async claimIndexes(): Promise<IndexDescriptionInfo[]> {
    try {
      return await this.collection().indexes();
    } catch (error: unknown) {
      // The collection appears with the first claim or the migration.
      if (
        error instanceof MongoServerError &&
        error.code === NAMESPACE_NOT_FOUND
      ) {
        return [];
      }
      throw error;
    }
  }
}
