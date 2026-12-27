import type { Binary, Db, Document } from 'mongodb';

import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import { createError } from '../../../../shared/errors/index.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import type {
  SessionAccount,
  SessionCheck,
  SessionCheckReader
} from '../../application/queries/SessionCheckReader.js';
import type { UserSessionId } from '../../domain/UserSessionId.js';
import { SessionGeneration } from '../../domain/value-objects/index.js';
import type { SessionGenerationPrimitives } from '../../domain/value-objects/types/SessionGenerationPrimitives.js';
import {
  toUserSession,
  USER_SESSIONS_COLLECTION,
  type UserSessionDocument
} from './MongoUserSessionRepository.js';

type AccountDocument = {
  _id: Binary | string;
  email: string;
  username: string;
  roles: string[];
  sessionGeneration?: SessionGenerationPrimitives;
  deletionRequestedAt?: Date;
};

type SessionCheckDocument = UserSessionDocument & {
  accounts: AccountDocument[];
};

const checkPipeline = (sessionId: UserSessionId): Document[] => [
  { $match: { _id: toMongoId(sessionId) } },
  {
    $lookup: {
      from: 'users',
      localField: 'userId',
      foreignField: '_id',
      pipeline: [
        {
          $project: {
            email: 1,
            username: 1,
            roles: 1,
            sessionGeneration: 1,
            deletionRequestedAt: 1
          }
        }
      ],
      as: 'accounts'
    }
  }
];

const toAccount = ({
  _id,
  email,
  username,
  roles,
  sessionGeneration,
  deletionRequestedAt
}: AccountDocument): SessionAccount => ({
  id: fromMongoId(_id),
  email,
  username,
  roles,
  sessionGeneration:
    sessionGeneration === undefined
      ? SessionGeneration.initial()
      : SessionGeneration.fromPrimitives(sessionGeneration),
  isPendingDeletion: deletionRequestedAt !== undefined
});

const toSessionCheck = ({
  accounts: [account],
  ...session
}: SessionCheckDocument): SessionCheck => ({
  session: toUserSession(session),
  ...(account !== undefined && { account: toAccount(account) })
});

/**
 * Does not build a `User`: an invalid stored value would answer a `4xx`, and a
 * client takes that for a sign-out.
 */
export class MongoSessionCheckReader implements SessionCheckReader {
  private readonly db: Db;

  constructor({ db }: { db: Db }) {
    this.db = db;
  }

  async read(sessionId: UserSessionId): Promise<Nullable<SessionCheck>> {
    const [document] = await this.db
      .collection(USER_SESSIONS_COLLECTION)
      .aggregate<SessionCheckDocument>(checkPipeline(sessionId), {
        readPreference: 'primary'
      })
      .toArray();
    if (document === undefined) return null;

    try {
      return toSessionCheck(document);
    } catch (error: unknown) {
      if (!(error instanceof InvalidArgumentException)) throw error;

      throw createError.internal('Unreadable stored session or account');
    }
  }
}
