import type { Binary, ClientSession, Collection, Db, UUID } from 'mongodb';

import {
  fromMongoId,
  toMongoId
} from '../../shared/infrastructure/persistence/mongo/MongoId.js';
import { currentSession } from '../../shared/infrastructure/persistence/mongo/MongoSessionContext.js';
import {
  type ErasedBatch,
  type OwnedRecordsEraser,
  USER_OWNED_RECORD_KINDS,
  type UserOwnedRecordKind
} from '../domain/index.js';
import { USER_OWNED_COLLECTIONS } from './userOwnedCollections.js';

type MongoId = string | Binary | UUID;

type OwnedRecordDocument = {
  _id: MongoId;
  userId: MongoId;
  plantId?: MongoId;
};

export type MongoOwnedRecordsEraserDependencies = {
  db: Db;
};

/**
 * One query shape for every collection of the personal data inventory: a
 * kind added there is erased with no change here. Every collection has an
 * index led by `userId`, so each batch is an index scan.
 */
export class MongoOwnedRecordsEraser implements OwnedRecordsEraser {
  private readonly db: Db;

  constructor({ db }: MongoOwnedRecordsEraserDependencies) {
    this.db = db;
  }

  async eraseBatch(
    kind: UserOwnedRecordKind,
    userId: string,
    limit: number
  ): Promise<ErasedBatch> {
    const owner = toMongoId(userId);
    const records = await this.collectionOf(kind)
      .find(
        { userId: owner },
        {
          projection: { _id: 1, ...(kind === 'plantLikes' && { plantId: 1 }) },
          limit,
          ...this.sessionOptions()
        }
      )
      .toArray();

    if (records.length === 0) return { deleted: 0, likedPlantIds: [] };

    const { deletedCount } = await this.collectionOf(kind).deleteMany(
      { _id: { $in: records.map((record) => record._id) }, userId: owner },
      this.sessionOptions()
    );

    return {
      deleted: deletedCount,
      likedPlantIds: likedPlantIdsOf(records)
    };
  }

  async holdsAny(userId: string): Promise<boolean> {
    const owner = toMongoId(userId);

    for (const kind of USER_OWNED_RECORD_KINDS) {
      const record = await this.collectionOf(kind).findOne(
        { userId: owner },
        { projection: { _id: 1 }, ...this.sessionOptions() }
      );
      if (record !== null) return true;
    }

    return false;
  }

  private collectionOf(
    kind: UserOwnedRecordKind
  ): Collection<OwnedRecordDocument> {
    return this.db.collection<OwnedRecordDocument>(
      USER_OWNED_COLLECTIONS[kind]
    );
  }

  private sessionOptions(): { session?: ClientSession } {
    const session = currentSession();

    return session === undefined ? {} : { session };
  }
}

const likedPlantIdsOf = (records: readonly OwnedRecordDocument[]): string[] =>
  records.flatMap(({ plantId }) =>
    plantId === undefined ? [] : [fromMongoId(plantId)]
  );
