import type { LocationInvitationId } from '../../../domain/LocationInvitationId.js';

/** An invitation as its addressee sees it. */
export type ReceivedInvitation = {
  readonly id: LocationInvitationId;
  readonly locationName: string;
  /** Username of the owner. */
  readonly invitedBy: string;
  readonly sentAt: Date;
  readonly expiresAt: Date;
};
