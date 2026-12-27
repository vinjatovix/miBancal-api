import type { Binary, ClientSession, Collection, Db } from 'mongodb';

import type { UnknownRecord } from '../../../shared/domain/types/UnknownRecord.js';
import { currentSession } from '../../shared/infrastructure/persistence/mongo/MongoSessionContext.js';
import {
  AUDITED_RECORD_KINDS,
  type AuditedRecordKind,
  type AuthorEraser,
  ERASED_AUTHOR_MARK
} from '../domain/index.js';
import { PERSONAL_DATA_INVENTORY } from './personalDataInventory.js';

type AuditedDocument = { _id: string | Binary };

const AUDIT_FIELDS = ['metadata.createdBy', 'metadata.updatedBy'] as const;

const AUTHOR_FIELDS: Readonly<Record<AuditedRecordKind, readonly string[]>> = {
  locations: AUDIT_FIELDS,
  greenhouses: AUDIT_FIELDS,
  beds: AUDIT_FIELDS,
  crops: AUDIT_FIELDS,
  reminders: AUDIT_FIELDS,
  cultivationLogEntries: ['recordedBy']
};

const naming = (kind: AuditedRecordKind, username: string): UnknownRecord => ({
  $or: AUTHOR_FIELDS[kind].map((field) => ({ [field]: username }))
});

// `$literal`, because a username that starts with `$` would be read as a field.
const markInsteadOf = (
  kind: AuditedRecordKind,
  username: string
): UnknownRecord =>
  Object.fromEntries(
    AUTHOR_FIELDS[kind].map((field) => [
      field,
      {
        $cond: [
          { $eq: [`$${field}`, { $literal: username }] },
          ERASED_AUTHOR_MARK,
          `$${field}`
        ]
      }
    ])
  );

/**
 * The new version makes an edit that read the record before the replacement
 * fail instead of writing the name back. A record without a stored version is
 * read as version 0.
 */
export class MongoAuthorEraser implements AuthorEraser {
  private readonly db: Db;

  constructor({ db }: { db: Db }) {
    this.db = db;
  }

  async eraseBatch(
    kind: AuditedRecordKind,
    username: string,
    limit: number
  ): Promise<number> {
    const records = await this.collectionOf(kind)
      .find(naming(kind, username), {
        projection: { _id: 1 },
        limit,
        ...this.sessionOptions()
      })
      .toArray();
    if (records.length === 0) return 0;

    const { modifiedCount } = await this.collectionOf(kind).updateMany(
      {
        _id: { $in: records.map(({ _id }) => _id) },
        ...naming(kind, username)
      },
      [
        {
          $set: {
            ...markInsteadOf(kind, username),
            version: { $add: [{ $ifNull: ['$version', 0] }, 1] }
          }
        }
      ],
      this.sessionOptions()
    );

    return modifiedCount;
  }

  async namesAny(username: string): Promise<boolean> {
    for (const kind of AUDITED_RECORD_KINDS) {
      const record = await this.collectionOf(kind).findOne(
        naming(kind, username),
        {
          projection: { _id: 1 },
          ...this.sessionOptions()
        }
      );
      if (record !== null) return true;
    }

    return false;
  }

  private collectionOf(kind: AuditedRecordKind): Collection<AuditedDocument> {
    return this.db.collection<AuditedDocument>(
      PERSONAL_DATA_INVENTORY[kind].collection
    );
  }

  private sessionOptions(): { session?: ClientSession } {
    const session = currentSession();

    return session === undefined ? {} : { session };
  }
}
