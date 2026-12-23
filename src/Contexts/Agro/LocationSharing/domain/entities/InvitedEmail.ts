import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UserId } from '../../../../Auth/domain/UserId.js';
import { AggregateRoot } from '../../../../shared/domain/entities/AggregateRoot.js';
import {
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { Email } from '../../../../shared/domain/valueObject/Email.js';
import type { LocationId } from '../../../Locations/domain/LocationId.js';
import {
  type InvitedEmailId,
  randomInvitedEmailId
} from '../InvitedEmailId.js';
import { randomLocationAccessId } from '../LocationAccessId.js';
import {
  type LocationInvitationId,
  randomLocationInvitationId
} from '../LocationInvitationId.js';
import { INVITATION_VALIDITY_DAYS } from '../sharingLimits.js';
import { LocationAccess } from './LocationAccess.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export type LocationInvitation = {
  readonly id: LocationInvitationId;
  readonly accountId: UserId;
  readonly status: 'pending' | 'declined';
};

export type InvitedEmailProps = {
  readonly id: InvitedEmailId;
  readonly locationId: LocationId;
  readonly ownerId: UserId;
  readonly email: string;
  readonly sentAt: Date;
  readonly expiresAt: Date;
  readonly invitation?: LocationInvitation;
};

export type InvitationRequest = {
  readonly locationId: LocationId;
  readonly ownerId: UserId;
  readonly email: Email;
  /** The active account of the email, if it has one. */
  readonly accountId: UserId | undefined;
  /** The stored entry of this email in this location, expired or not. */
  readonly stored: Nullable<InvitedEmail>;
  readonly at: Date;
};

export type RequestedInvitation = {
  readonly invitedEmail: InvitedEmail;
  readonly mustNotify: boolean;
};

const pendingInvitation = (accountId: UserId): LocationInvitation => ({
  id: randomLocationInvitationId(),
  accountId,
  status: 'pending'
});

/**
 * An email that the owner of a location invited. It exists whether or not the
 * email has an account; only `invitation` tells, and the owner never sees it.
 */
export class InvitedEmail extends AggregateRoot<InvitedEmailId> {
  readonly locationId: LocationId;
  readonly ownerId: UserId;
  readonly email: string;
  readonly sentAt: Date;
  readonly expiresAt: Date;
  readonly invitation?: LocationInvitation;

  constructor({
    id,
    locationId,
    ownerId,
    email,
    sentAt,
    expiresAt,
    invitation
  }: InvitedEmailProps) {
    super(id);
    if (expiresAt.getTime() <= sentAt.getTime()) {
      throw new InvalidArgumentException(
        'An invited email must expire after it is sent'
      );
    }

    this.locationId = locationId;
    this.ownerId = ownerId;
    this.email = email;
    this.sentAt = sentAt;
    this.expiresAt = expiresAt;
    if (invitation !== undefined) this.invitation = invitation;
  }

  static request({
    locationId,
    ownerId,
    email,
    accountId,
    stored,
    at
  }: InvitationRequest): RequestedInvitation {
    const renewed =
      accountId === undefined
        ? undefined
        : stored?.pendingInvitationOf(accountId, at);
    const invitation =
      renewed ??
      (accountId === undefined ? undefined : pendingInvitation(accountId));

    return {
      invitedEmail: new InvitedEmail({
        id: stored?.id ?? randomInvitedEmailId(),
        locationId,
        ownerId,
        email: email.value,
        sentAt: at,
        expiresAt: new Date(at.getTime() + INVITATION_VALIDITY_DAYS * DAY_MS),
        ...(invitation !== undefined && { invitation })
      }),
      mustNotify: invitation !== undefined && renewed === undefined
    };
  }

  isExpired(at: Date): boolean {
    return this.expiresAt.getTime() <= at.getTime();
  }

  accept(accountId: UserId, at: Date): LocationAccess {
    this.ensurePendingInvitationOf(accountId, at);

    return new LocationAccess({
      id: randomLocationAccessId(),
      locationId: this.locationId,
      ownerId: this.ownerId,
      editorId: accountId,
      since: at
    });
  }

  decline(accountId: UserId, at: Date): InvitedEmail {
    const invitation = this.ensurePendingInvitationOf(accountId, at);

    return new InvitedEmail({
      id: this.id,
      locationId: this.locationId,
      ownerId: this.ownerId,
      email: this.email,
      sentAt: this.sentAt,
      expiresAt: this.expiresAt,
      invitation: { ...invitation, status: 'declined' }
    });
  }

  /** For anyone else, and once answered or expired, the invitation does not exist. */
  ensurePendingInvitationOf(accountId: UserId, at: Date): LocationInvitation {
    const invitation = this.pendingInvitationOf(accountId, at);
    if (invitation === undefined) {
      throw new DomainNotFoundException('LocationInvitation not found');
    }

    return invitation;
  }

  private pendingInvitationOf(
    accountId: UserId,
    at: Date
  ): LocationInvitation | undefined {
    return !this.isExpired(at) &&
      this.invitation?.status === 'pending' &&
      this.invitation.accountId === accountId
      ? this.invitation
      : undefined;
  }
}
