import type { Binary, Db } from 'mongodb';

import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoRepository } from '../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import type { UserSessionPrimitives } from '../../domain/entities/types/UserSessionPrimitives.js';
import { UserSession } from '../../domain/entities/UserSession.js';
import type { UserSessionRepository } from '../../domain/repositories/interfaces/UserSessionRepository.js';
import type { UserSessionId } from '../../domain/UserSessionId.js';

export const USER_SESSIONS_COLLECTION = 'user_sessions';

export type UserSessionDocument = Omit<
  UserSessionPrimitives,
  'id' | 'userId'
> & {
  _id: Binary | string;
  userId: Binary | string;
};

export const toUserSession = ({
  _id,
  userId,
  generation,
  openedAt,
  expiresAt,
  closedAt
}: UserSessionDocument): UserSession =>
  UserSession.fromPrimitives({
    id: fromMongoId(_id),
    userId: fromMongoId(userId),
    generation,
    openedAt,
    expiresAt,
    ...(closedAt !== undefined && { closedAt })
  });

export class MongoUserSessionRepository
  extends MongoRepository
  implements UserSessionRepository
{
  constructor({ db }: { db: Db }) {
    super(db);
  }

  protected entityName(): string {
    return 'UserSession';
  }

  protected collectionName(): string {
    return USER_SESSIONS_COLLECTION;
  }

  async create(session: UserSession): Promise<void> {
    const { id, userId, ...fields } = session.toPrimitives();

    await this.handleMongoError(() =>
      this.collection().insertOne(
        { _id: toMongoId(id), userId: toMongoId(userId), ...fields },
        this.sessionOptions()
      )
    );
  }

  async searchById(id: UserSessionId): Promise<Nullable<UserSession>> {
    const document = await this.collection().findOne<UserSessionDocument>(
      { _id: toMongoId(id) },
      this.sessionOptions()
    );

    return document === null ? null : toUserSession(document);
  }

  async extend(id: UserSessionId, expiresAt: Date, at: Date): Promise<boolean> {
    const { matchedCount } = await this.handleMongoError(() =>
      this.collection().updateOne(
        {
          _id: toMongoId(id),
          closedAt: { $exists: false },
          expiresAt: { $gt: at }
        },
        { $max: { expiresAt } },
        this.sessionOptions()
      )
    );

    // Two renewals in the same second store the same expiry: the second one
    // matches and modifies nothing.
    return matchedCount === 1;
  }

  async close(id: UserSessionId, closedAt: Date): Promise<boolean> {
    const { matchedCount } = await this.handleMongoError(() =>
      this.collection().updateOne(
        { _id: toMongoId(id), closedAt: { $exists: false } },
        { $set: { closedAt } },
        this.sessionOptions()
      )
    );

    return matchedCount === 1;
  }
}
