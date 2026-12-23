import type { Binary } from 'bson';
import { MongoServerError, type Collection, type Db } from 'mongodb';

import { MONGO_ERROR_CODES } from '../../../../shared/infrastructure/persistence/mongo/mongoErrorCodes.js';
import { toMongoId } from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type { InvitationQuotaRepository } from '../../domain/repositories/interfaces/InvitationQuotaRepository.js';
import {
  INVITATION_REQUEST_WINDOW_HOURS,
  INVITATION_REQUESTS_PER_WINDOW
} from '../../domain/sharingLimits.js';

type InvitationQuotaDocument = {
  _id: string | Binary;
  requestedAt: Date[];
  expiresAt: Date;
};

const WINDOW_MS = INVITATION_REQUEST_WINDOW_HOURS * 60 * 60 * 1000;
const OLDEST_COUNTED = `requestedAt.${INVITATION_REQUESTS_PER_WINDOW - 1}`;

const isDuplicateKey = (error: unknown): boolean =>
  error instanceof MongoServerError &&
  error.code === MONGO_ERROR_CODES.DUPLICATE_KEY;

export class MongoInvitationQuotaRepository implements InvitationQuotaRepository {
  private readonly db: Db;

  constructor({ db }: { db: Db }) {
    this.db = db;
  }

  async admitRequest(accountId: string, at: Date): Promise<boolean> {
    try {
      return await this.countRequest(accountId, at, { upsert: true });
    } catch (error: unknown) {
      if (!isDuplicateKey(error)) throw error;

      // Either the limit is reached or another first request won the insert:
      // only an update of the stored document can tell.
      return this.countRequest(accountId, at, { upsert: false });
    }
  }

  private async countRequest(
    accountId: string,
    at: Date,
    { upsert }: { upsert: boolean }
  ): Promise<boolean> {
    const { matchedCount, upsertedCount } = await this.collection().updateOne(
      {
        _id: toMongoId(accountId),
        $or: [
          { [OLDEST_COUNTED]: { $exists: false } },
          { [OLDEST_COUNTED]: { $lte: new Date(at.getTime() - WINDOW_MS) } }
        ]
      },
      {
        $push: {
          requestedAt: {
            $each: [at],
            $sort: -1,
            $slice: INVITATION_REQUESTS_PER_WINDOW
          }
        },
        $max: { expiresAt: new Date(at.getTime() + WINDOW_MS) }
      },
      { upsert }
    );

    return matchedCount + upsertedCount === 1;
  }

  private collection(): Collection<InvitationQuotaDocument> {
    return this.db.collection<InvitationQuotaDocument>(
      'location_invitation_quotas'
    );
  }
}
