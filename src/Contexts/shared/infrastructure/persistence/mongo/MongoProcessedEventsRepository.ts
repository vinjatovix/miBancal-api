import {
  type Db,
  type Document,
  type IndexDescriptionInfo,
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
    const document: ProcessedEventDocument = {
      _id: buildKey(consumer, eventId),
      consumer,
      eventId,
      processedAt
    };

    await this.handleMongoError(async () => {
      try {
        await this.collection().insertOne(document, this.sessionOptions());
      } catch (error: unknown) {
        if (
          error instanceof MongoServerError &&
          error.code === MONGO_ERROR_CODES.DUPLICATE_KEY
        ) {
          throw new EventAlreadyClaimedException(consumer, eventId);
        }
        throw error;
      }
    });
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

  public async count(): Promise<number> {
    return this.handleMongoError(() =>
      this.collection().countDocuments({}, this.sessionOptions())
    );
  }

  public async claimTtlSeconds(): Promise<number | undefined> {
    const indexes = await this.handleMongoError(() => this.claimIndexes());

    return indexes.find(isClaimTtlIndex)?.expireAfterSeconds;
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
