import { isDeepStrictEqual } from 'node:util';
import type { Binary, UUID } from 'bson';
import { type Db, MongoServerError } from 'mongodb';
import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../shared/domain/types/UnknownRecord.js';
import { isRecord } from '../../../../shared/domain/utils/isRecord.js';
import { createError } from '../../../../shared/errors/index.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../shared/domain/errors/index.js';
import type { MetadataPrimitives } from '../../../shared/domain/MetadataPrimitives.js';
import type { WriteOutcome } from '../../../shared/domain/repositories/WriteOutcome.js';
import { MONGO_ERROR_CODES } from '../../../shared/infrastructure/persistence/mongo/mongoErrorCodes.js';
import { MongoErrorHandler } from '../../../shared/infrastructure/persistence/mongo/MongoErrorHandler.js';
import {
  fromMongoId,
  toMongoId
} from '../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoRepository } from '../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import { USER_NOT_CREATED_MESSAGE } from '../../application/messages.js';
import type { UserPrimitives } from '../../domain/entities/types/UserPrimitives.js';
import { User } from '../../domain/entities/User.js';
import type {
  AuthRepository,
  CreateUserOutcome,
  UpdateUserOutcome
} from '../../domain/repositories/interfaces/AuthRepository.js';
import { createUserId } from '../../domain/UserId.js';
import type { AuthProvider } from '../../domain/value-objects/types/AuthProvider.js';
import type {
  EmailTokenPrimitives,
  EmailTokenPurpose
} from '../../domain/value-objects/types/EmailTokenPrimitives.js';
import type { SessionGenerationPrimitives } from '../../domain/value-objects/types/SessionGenerationPrimitives.js';
import type { TermsAcceptancePrimitives } from '../../domain/value-objects/types/TermsAcceptancePrimitives.js';
import type { UserAuthMethodPrimitives } from '../../domain/value-objects/types/UserAuthMethodPrimitives.js';
import { Username } from '../../domain/value-objects/Username.js';
import type {
  ManageableRole,
  UserRole
} from '../../domain/value-objects/UserRoles.js';

const ROLE_GUARDS_COLLECTION = 'roleGuards';

export interface AuthDocument {
  _id: string | Binary | UUID;
  email: string;
  username: string;
  password?: string;
  emailValidated: boolean;
  authMethods?: UserAuthMethodPrimitives[];
  emailTokens?: EmailTokenPrimitives[];
  roles: string[];
  metadata: MetadataPrimitives;
  termsAcceptance?: TermsAcceptancePrimitives;
  deletionRequestedAt?: Date;
  sessionGeneration?: SessionGenerationPrimitives;
  version?: number;
}

type UserWrite = {
  set: UnknownRecord;
  unset: Record<string, ''>;
  /** The `before` value of every changed field except `metadata`. */
  expected: UnknownRecord;
};

export type MongoAuthRepositoryDependencies = {
  db: Db;
};

export class MongoAuthRepository
  extends MongoRepository
  implements AuthRepository
{
  constructor({ db }: MongoAuthRepositoryDependencies) {
    super(db);
  }
  protected entityName(): string {
    return 'User';
  }
  protected collectionName(): string {
    return `${this.entityName().toLowerCase()}s`;
  }

  async create(user: User): Promise<CreateUserOutcome> {
    const { id, ...userPrimitives } = user.toPrimitives();

    try {
      await this.collection().insertOne(
        { _id: toMongoId(id), ...userPrimitives },
        this.sessionOptions()
      );
      return 'created';
    } catch (error: unknown) {
      return this.duplicateOutcome(error, id);
    }
  }

  async update(
    before: UserPrimitives,
    after: UserPrimitives
  ): Promise<UpdateUserOutcome> {
    const write = this.diff(before, after);
    const hasSet = Object.keys(write.set).length > 0;
    const hasUnset = Object.keys(write.unset).length > 0;

    if (!hasSet && !hasUnset) return 'unchanged';

    const result = await this.handleMongoError(() =>
      this.collection().updateOne(
        { _id: toMongoId(before.id), ...write.expected },
        {
          ...(hasSet && { $set: write.set }),
          ...(hasUnset && { $unset: write.unset })
        },
        this.sessionOptions()
      )
    );

    return result.matchedCount === 0 ? 'stale' : 'written';
  }

  /**
   * Version-guarded role change. See `versionGuardedWrite` for the write
   * contract (`$inc` on `_id` + read version, 412/404 disambiguation).
   */
  async updateRoles(
    before: UserPrimitives,
    after: UserPrimitives
  ): Promise<WriteOutcome> {
    return this.versionGuardedWrite(before, after);
  }

  /**
   * Version-guarded profile change. See `versionGuardedWrite` for the write
   * contract (`$inc` on `_id` + read version, 412/404 disambiguation).
   */
  async updateProfile(
    before: UserPrimitives,
    after: UserPrimitives
  ): Promise<WriteOutcome> {
    return this.versionGuardedWrite(before, after);
  }

  /**
   * Writes the diff of two full states plus `$inc: { version: 1 }`, matching
   * only `_id` + the read version. A write that matches nothing is
   * disambiguated into 412 (stale) or 404 (missing); an empty diff over a
   * matching document is a confirmed `unchanged` no-op.
   */
  private async versionGuardedWrite(
    before: UserPrimitives,
    after: UserPrimitives
  ): Promise<WriteOutcome> {
    const write = this.diff(before, after);
    const hasSet = Object.keys(write.set).length > 0;
    const hasUnset = Object.keys(write.unset).length > 0;

    const writeFilter = {
      _id: toMongoId(before.id),
      ...this.versionFilter(before.version ?? 0)
    };

    if (!hasSet && !hasUnset) {
      const matches = await this.collection().countDocuments(writeFilter, {
        limit: 1,
        ...this.sessionOptions()
      });

      if (matches > 0) return 'unchanged';

      return this.throwFailedVersionedWrite(before.id);
    }

    const result = await this.handleMongoError(() =>
      this.collection().updateOne(
        writeFilter,
        {
          ...(hasSet && { $set: write.set }),
          ...(hasUnset && { $unset: write.unset }),
          $inc: { version: 1 }
        },
        this.sessionOptions()
      )
    );

    if (result.matchedCount > 0) return 'written';

    return this.throwFailedVersionedWrite(before.id);
  }

  async searchByUsername(username: string): Promise<Nullable<User>> {
    return this.findOneUser({ username });
  }

  async countByRole(role: UserRole): Promise<number> {
    return this.collection().countDocuments(
      { roles: role },
      this.sessionOptions()
    );
  }

  /**
   * Touches the shared `roleGuards` document inside the active transaction so
   * concurrent admin mutations collide on it. A plain update, not an upsert: a
   * missing guard must surface as a setup error, never be silently created
   * (the migration seeds it). `updatedAt` is rewritten so the write is a real
   * mutation WiredTiger treats as a conflict, never a no-op. A `matchedCount`
   * of 0 means the guard is absent, which silently voids the whole
   * last-holder protection, so it fails loudly instead of returning.
   */
  async reserveMinimumHolderGuard(role: ManageableRole): Promise<void> {
    const result = await this.db
      .collection<{ _id: string; updatedAt: Date }>(ROLE_GUARDS_COLLECTION)
      .updateOne(
        { _id: role },
        { $set: { updatedAt: new Date() } },
        this.sessionOptions()
      );

    if (result.matchedCount === 0) {
      throw createError.internal(
        `Missing <${role}> guard in ${ROLE_GUARDS_COLLECTION}: run the roles migration`
      );
    }
  }

  async deleteIfReplaceable(user: User, at: Date): Promise<boolean> {
    const result = await this.handleMongoError(() =>
      this.collection().deleteOne(
        {
          _id: toMongoId(user.id),
          emailValidated: false,
          emailTokens: {
            $not: {
              $elemMatch: { purpose: 'activation', expiresAt: { $gt: at } }
            }
          }
        },
        this.sessionOptions()
      )
    );

    return result.deletedCount === 1;
  }

  async findIdsDueForErasure(
    requestedBefore: Date,
    limit: number
  ): Promise<string[]> {
    // `$exists: true` matches the partial filter of users_deletionRequestedAt,
    // so the planner can use that index.
    const documents = await this.collection()
      .find<Pick<AuthDocument, '_id'>>(
        { deletionRequestedAt: { $exists: true, $lte: requestedBefore } },
        {
          projection: { _id: 1 },
          sort: { deletionRequestedAt: 1 },
          limit,
          ...this.sessionOptions()
        }
      )
      .toArray();

    return documents.map((document) => fromMongoId(document._id));
  }

  async deleteIfDueForErasure(
    id: string,
    requestedBefore: Date
  ): Promise<boolean> {
    const result = await this.handleMongoError(() =>
      this.collection().deleteOne(
        {
          _id: toMongoId(id),
          deletionRequestedAt: { $lte: requestedBefore }
        },
        this.sessionOptions()
      )
    );

    return result.deletedCount === 1;
  }

  async search(email: string): Promise<Nullable<User>> {
    return this.findOneUser({ email });
  }

  async searchById(id: string): Promise<Nullable<User>> {
    return this.findOneUser({ _id: toMongoId(id) });
  }

  async searchByEmailToken(
    purpose: EmailTokenPurpose,
    tokenHash: string
  ): Promise<Nullable<User>> {
    // The plain path equality lets the planner use the partial unique index
    // on `emailTokens.tokenHash`; `$elemMatch` ties the purpose to that entry.
    return this.findOneUser({
      'emailTokens.tokenHash': tokenHash,
      emailTokens: { $elemMatch: { purpose, tokenHash } }
    });
  }

  async searchByProvider(
    provider: AuthProvider,
    providerUserId: string
  ): Promise<Nullable<User>> {
    return this.findOneUser({
      authMethods: {
        $elemMatch: {
          provider,
          providerUserId
        }
      }
    });
  }

  async findByQuery(query: {
    id?: string;
    username?: string;
  }): Promise<Partial<User>[]> {
    const filter = {
      ...(query.id && { _id: toMongoId(query.id) }),
      ...(query.username && { username: query.username })
    };
    const collection = this.collection();
    const documents = await collection
      .find<AuthDocument>(filter, {
        projection: { password: 0 },
        ...this.sessionOptions()
      })
      .toArray();

    return documents.map((doc) => ({
      id: createUserId(fromMongoId(doc._id)),
      username: new Username(doc.username)
    }));
  }

  /**
   * Optimistic concurrency: only match the read version. Documents without a
   * stored version are read as version 0.
   */
  private versionFilter(version: number): UnknownRecord {
    return version === 0
      ? { $or: [{ version: 0 }, { version: { $exists: false } }] }
      : { version };
  }

  /**
   * After a failed conditional version-guarded write or no-op confirmation,
   * tells a stale version (412) from a missing document (404).
   */
  private async throwFailedVersionedWrite(id: string): Promise<never> {
    const exists =
      (await this.collection().countDocuments(
        { _id: toMongoId(id) },
        this.sessionOptions()
      )) > 0;

    if (exists) {
      throw new DomainStaleVersionException(
        `${this.entityName()} was modified concurrently: ${id}`
      );
    }

    throw new DomainNotFoundException(`${this.entityName()} not found: ${id}`);
  }

  private async findOneUser(filter: UnknownRecord): Promise<Nullable<User>> {
    const document = await this.collection().findOne<AuthDocument>(
      filter,
      this.sessionOptions()
    );

    return this.mapDocumentToUser(document);
  }

  /**
   * Top-level diff of two full states. A removed field is unset, never
   * stored as `null`; `metadata` is written field by field as given and is
   * not part of the compare-and-set guard.
   */
  private diff(before: UserPrimitives, after: UserPrimitives): UserWrite {
    const previous = before as unknown as UnknownRecord;
    const next = after as unknown as UnknownRecord;
    const write: UserWrite = { set: {}, unset: {}, expected: {} };
    const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);

    keys.delete('id');
    keys.delete('metadata');

    for (const key of keys) {
      if (isDeepStrictEqual(previous[key], next[key])) continue;

      this.addFieldChange(write, key, previous[key], next[key]);
    }

    this.addMetadataChanges(write, before.metadata, after.metadata);

    return write;
  }

  private addFieldChange(
    write: UserWrite,
    key: string,
    previous: unknown,
    next: unknown
  ): void {
    if (next === undefined) {
      write.unset[key] = '';
    } else {
      write.set[key] = next;
    }

    write.expected[key] =
      previous === undefined ? { $exists: false } : previous;
  }

  private addMetadataChanges(
    write: UserWrite,
    previous: MetadataPrimitives,
    next: MetadataPrimitives
  ): void {
    for (const key of Object.keys(next) as Array<keyof MetadataPrimitives>) {
      if (!isDeepStrictEqual(previous[key], next[key])) {
        write.set[`metadata.${key}`] = next[key];
      }
    }
  }

  /**
   * Maps a duplicate key on insert. Email, username and provider id are
   * outcomes each caller decides on; an id or any other key is a conflict
   * reported without the duplicated value.
   */
  private duplicateOutcome(error: unknown, id: string): CreateUserOutcome {
    const key = this.duplicatedKey(error);

    if (key === 'email') return 'emailTaken';
    if (key === 'username') return 'usernameTaken';
    if (key === 'authMethods.providerUserId') return 'providerTaken';
    if (key === '_id') {
      throw new DomainConflictException(`User with id ${id} already exists`);
    }
    if (key !== undefined) {
      throw new DomainConflictException(USER_NOT_CREATED_MESSAGE);
    }
    if (error instanceof MongoServerError) {
      MongoErrorHandler.formatError(error);
    }

    throw error;
  }

  private duplicatedKey(error: unknown): string | undefined {
    if (
      !(error instanceof MongoServerError) ||
      error.code !== MONGO_ERROR_CODES.DUPLICATE_KEY
    ) {
      return undefined;
    }

    const response: unknown = error.errorResponse;
    const keyPattern = isRecord(response) ? response.keyPattern : undefined;

    return isRecord(keyPattern) ? Object.keys(keyPattern)[0] : undefined;
  }

  private mapDocumentToUser(document: Nullable<AuthDocument>): Nullable<User> {
    return document
      ? User.fromPrimitives({
          id: fromMongoId(document._id),
          email: document.email,
          username: document.username,
          ...(document.password !== undefined && {
            password: document.password
          }),
          emailValidated: document.emailValidated,
          ...(document.authMethods !== undefined && {
            authMethods: document.authMethods
          }),
          ...(document.emailTokens !== undefined && {
            emailTokens: document.emailTokens
          }),
          roles: document.roles,
          metadata: document.metadata,
          ...(document.termsAcceptance !== undefined && {
            termsAcceptance: document.termsAcceptance
          }),
          ...(document.deletionRequestedAt !== undefined && {
            deletionRequestedAt: document.deletionRequestedAt
          }),
          ...(document.sessionGeneration !== undefined && {
            sessionGeneration: document.sessionGeneration
          }),
          ...(document.version !== undefined && { version: document.version })
        })
      : null;
  }
}
