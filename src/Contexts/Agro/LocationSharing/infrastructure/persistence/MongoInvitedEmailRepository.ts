import type { Binary } from 'bson';
import type { Db } from 'mongodb';

import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../../shared/domain/types/UnknownRecord.js';
import { createUserId } from '../../../../Auth/domain/UserId.js';
import {
  fromMongoId,
  toMongoId
} from '../../../../shared/infrastructure/persistence/mongo/MongoId.js';
import { MongoPageQuery } from '../../../../shared/infrastructure/persistence/mongo/MongoPageQuery.js';
import { MongoRepository } from '../../../../shared/infrastructure/persistence/mongo/MongoRepository.js';
import { createLocationId } from '../../../Locations/domain/LocationId.js';
import {
  InvitedEmail,
  type LocationInvitation
} from '../../domain/entities/InvitedEmail.js';
import { createInvitedEmailId } from '../../domain/InvitedEmailId.js';
import { createLocationInvitationId } from '../../domain/LocationInvitationId.js';
import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';

type InvitationDocument = {
  id: string | Binary;
  accountId: string | Binary;
  status: LocationInvitation['status'];
};

type InvitedEmailDocument = {
  _id: string | Binary;
  locationId: string | Binary;
  ownerId: string | Binary;
  email: string;
  sentAt: Date;
  expiresAt: Date;
  invitation?: InvitationDocument;
};

const toDocument = ({
  id,
  locationId,
  ownerId,
  email,
  sentAt,
  expiresAt,
  invitation
}: InvitedEmail): InvitedEmailDocument => ({
  _id: toMongoId(id),
  locationId: toMongoId(locationId),
  ownerId: toMongoId(ownerId),
  email,
  sentAt,
  expiresAt,
  ...(invitation && {
    invitation: {
      id: toMongoId(invitation.id),
      accountId: toMongoId(invitation.accountId),
      status: invitation.status
    }
  })
});

const toDomain = ({
  _id,
  locationId,
  ownerId,
  email,
  sentAt,
  expiresAt,
  invitation
}: InvitedEmailDocument): InvitedEmail =>
  new InvitedEmail({
    id: createInvitedEmailId(fromMongoId(_id)),
    locationId: createLocationId(fromMongoId(locationId)),
    ownerId: createUserId(fromMongoId(ownerId)),
    email,
    sentAt,
    expiresAt,
    ...(invitation && {
      invitation: {
        id: createLocationInvitationId(fromMongoId(invitation.id)),
        accountId: createUserId(fromMongoId(invitation.accountId)),
        status: invitation.status
      }
    })
  });

export class MongoInvitedEmailRepository
  extends MongoRepository
  implements InvitedEmailRepository
{
  constructor({ db }: { db: Db }) {
    super(db);
  }

  protected entityName(): string {
    return 'InvitedEmail';
  }

  protected collectionName(): string {
    return 'location_invited_emails';
  }

  async findStoredByLocationAndEmail(
    locationId: string,
    email: string
  ): Promise<Nullable<InvitedEmail>> {
    return this.findOne({ locationId: toMongoId(locationId), email });
  }

  async findByInvitationId(
    invitationId: string,
    at: Date
  ): Promise<Nullable<InvitedEmail>> {
    return this.findOne({
      'invitation.id': toMongoId(invitationId),
      expiresAt: { $gt: at }
    });
  }

  async listByLocation(
    locationId: string,
    at: Date,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmail>> {
    return this.listNewestFirst(
      { locationId: toMongoId(locationId), expiresAt: { $gt: at } },
      pagination
    );
  }

  async listPendingByAccount(
    accountId: string,
    at: Date,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmail>> {
    return this.listNewestFirst(
      {
        'invitation.accountId': toMongoId(accountId),
        'invitation.status': 'pending',
        expiresAt: { $gt: at }
      },
      pagination
    );
  }

  async findAllByOwner(ownerId: string, at: Date): Promise<InvitedEmail[]> {
    return this.findOldestFirst(
      { ownerId: toMongoId(ownerId), expiresAt: { $gt: at } },
      { invitation: 0 }
    );
  }

  async findAllByAccount(accountId: string, at: Date): Promise<InvitedEmail[]> {
    return this.findOldestFirst({
      'invitation.accountId': toMongoId(accountId),
      expiresAt: { $gt: at }
    });
  }

  async replace(invitedEmail: InvitedEmail): Promise<void> {
    const document = toDocument(invitedEmail);

    await this.handleMongoError(() =>
      this.collection().replaceOne({ _id: document._id }, document, {
        upsert: true,
        ...this.sessionOptions()
      })
    );
  }

  async storeDecline(
    { id, invitation }: InvitedEmail,
    at: Date
  ): Promise<boolean> {
    if (invitation?.status !== 'declined') return false;

    const { matchedCount } = await this.collection().updateOne(
      {
        _id: toMongoId(id),
        'invitation.id': toMongoId(invitation.id),
        'invitation.status': 'pending',
        expiresAt: { $gt: at }
      },
      { $set: { 'invitation.status': invitation.status } },
      this.sessionOptions()
    );

    return matchedCount === 1;
  }

  async deleteByIdAndLocation(
    id: string,
    locationId: string,
    at: Date
  ): Promise<boolean> {
    const { deletedCount } = await this.collection().deleteOne(
      {
        _id: toMongoId(id),
        locationId: toMongoId(locationId),
        expiresAt: { $gt: at }
      },
      this.sessionOptions()
    );

    return deletedCount === 1;
  }

  async deleteAllByLocation(locationId: string): Promise<number> {
    const { deletedCount } = await this.collection().deleteMany(
      { locationId: toMongoId(locationId) },
      this.sessionOptions()
    );

    return deletedCount;
  }

  private async findOne(
    filter: UnknownRecord
  ): Promise<Nullable<InvitedEmail>> {
    const document = await this.collection().findOne<InvitedEmailDocument>(
      filter,
      this.sessionOptions()
    );

    return document === null ? null : toDomain(document);
  }

  private async findOldestFirst(
    filter: UnknownRecord,
    projection: UnknownRecord = {}
  ): Promise<InvitedEmail[]> {
    const documents = await this.collection()
      .find<InvitedEmailDocument>(filter, {
        projection,
        ...this.sessionOptions()
      })
      .sort({ sentAt: 1, _id: 1 })
      .toArray();

    return documents.map(toDomain);
  }

  private async listNewestFirst(
    filter: UnknownRecord,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmail>> {
    const page = await MongoPageQuery.find<InvitedEmailDocument>(
      // Untyped on purpose: `PagedCollection` expects the default `_id` type.
      this.db.collection(this.collectionName()),
      {
        filter,
        sort: { sentAt: 'desc', _id: 'asc' },
        ...(pagination && { pagination })
      }
    );

    return {
      data: page.documents.map(toDomain),
      pagination: page.pagination
    };
  }
}
