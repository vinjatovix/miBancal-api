import type { Binary, ClientSession, Collection, Db, UUID } from 'mongodb';

import type { UnknownRecord } from '../../../shared/domain/types/UnknownRecord.js';
import {
  fromMongoId,
  toMongoId
} from '../../shared/infrastructure/persistence/mongo/MongoId.js';
import { currentSession } from '../../shared/infrastructure/persistence/mongo/MongoSessionContext.js';
import {
  ERASABLE_RECORD_KINDS,
  type ErasableRecordKind,
  type ErasedBatch,
  type OwnedRecordsEraser
} from '../domain/index.js';
import {
  type HeldRecords,
  INVITED_ACCOUNT_LINK,
  PERSONAL_DATA_INVENTORY
} from './personalDataInventory.js';

type MongoId = string | Binary | UUID;

type HeldRecordDocument = {
  _id: MongoId;
  plantId?: MongoId;
};

export type MongoOwnedRecordsEraserDependencies = {
  db: Db;
};

const heldBy = (
  { holderField }: HeldRecords,
  accountId: string
): UnknownRecord => ({ [holderField]: toMongoId(accountId) });

/**
 * One query shape for every collection of the personal data inventory: a
 * kind added there is erased with no change here. Every collection has an
 * index led by the field that names the account, so each batch is an index
 * scan.
 */
export class MongoOwnedRecordsEraser implements OwnedRecordsEraser {
  private readonly db: Db;

  constructor({ db }: MongoOwnedRecordsEraserDependencies) {
    this.db = db;
  }

  async eraseBatch(
    kind: ErasableRecordKind,
    userId: string,
    limit: number
  ): Promise<ErasedBatch> {
    const source = PERSONAL_DATA_INVENTORY[kind];
    const held = heldBy(source, userId);
    const records = await this.collectionOf(source)
      .find(held, {
        projection: { _id: 1, ...(kind === 'plantLikes' && { plantId: 1 }) },
        limit,
        ...this.sessionOptions()
      })
      .toArray();

    if (records.length === 0) return { deleted: 0, likedPlantIds: [] };

    const { deletedCount } = await this.collectionOf(source).deleteMany(
      { $and: [among(records), held] },
      this.sessionOptions()
    );

    return {
      deleted: deletedCount,
      likedPlantIds: likedPlantIdsOf(records)
    };
  }

  async detachInvitations(userId: string, limit: number): Promise<number> {
    const linked = heldBy(INVITED_ACCOUNT_LINK, userId);
    const entries = await this.collectionOf(INVITED_ACCOUNT_LINK)
      .find(linked, { projection: { _id: 1 }, limit, ...this.sessionOptions() })
      .toArray();
    if (entries.length === 0) return 0;

    const { modifiedCount } = await this.collectionOf(
      INVITED_ACCOUNT_LINK
    ).updateMany(
      { $and: [among(entries), linked] },
      { $unset: { invitation: '' } },
      this.sessionOptions()
    );

    return modifiedCount;
  }

  async holdsAny(userId: string): Promise<boolean> {
    const sources = [
      ...ERASABLE_RECORD_KINDS.map((kind) => PERSONAL_DATA_INVENTORY[kind]),
      INVITED_ACCOUNT_LINK
    ];

    for (const source of sources) {
      const record = await this.collectionOf(source).findOne(
        heldBy(source, userId),
        { projection: { _id: 1 }, ...this.sessionOptions() }
      );
      if (record !== null) return true;
    }

    return false;
  }

  private collectionOf({
    collection
  }: HeldRecords): Collection<HeldRecordDocument> {
    return this.db.collection<HeldRecordDocument>(collection);
  }

  private sessionOptions(): { session?: ClientSession } {
    const session = currentSession();

    return session === undefined ? {} : { session };
  }
}

const among = (records: readonly HeldRecordDocument[]): UnknownRecord => ({
  _id: { $in: records.map(({ _id }) => _id) }
});

const likedPlantIdsOf = (records: readonly HeldRecordDocument[]): string[] =>
  records.flatMap(({ plantId }) =>
    plantId === undefined ? [] : [fromMongoId(plantId)]
  );
