import { randomLocationId } from '../../../../../../src/Contexts/Agro/Locations/domain/LocationId.js';
import {
  InvitedEmail,
  type InvitedEmailProps,
  type LocationInvitation
} from '../../../../../../src/Contexts/Agro/LocationSharing/domain/entities/InvitedEmail.js';
import { randomInvitedEmailId } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/InvitedEmailId.js';
import { randomLocationInvitationId } from '../../../../../../src/Contexts/Agro/LocationSharing/domain/LocationInvitationId.js';
import {
  randomUserId,
  type UserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { random } from '../../../../shared/fixtures/random.js';

const SENT_AT = new Date('2026-12-23T10:00:00.000Z');
const EXPIRES_AT = new Date('2026-12-30T10:00:00.000Z');

const invitationOf = (
  accountId: UserId,
  status: LocationInvitation['status']
): LocationInvitation => ({
  id: randomLocationInvitationId(),
  accountId,
  status
});

/** Every entry was sent at `SENT_AT` and expires 7 days later. */
export const InvitedEmailMother = {
  SENT_AT,
  EXPIRES_AT,

  withoutInvitation: (
    overrides: Partial<InvitedEmailProps> = {}
  ): InvitedEmail =>
    new InvitedEmail({
      id: randomInvitedEmailId(),
      locationId: randomLocationId(),
      ownerId: randomUserId(),
      email: random.email().toLowerCase(),
      sentAt: SENT_AT,
      expiresAt: EXPIRES_AT,
      ...overrides
    }),

  pending: (
    accountId: UserId = randomUserId(),
    overrides: Partial<InvitedEmailProps> = {}
  ): InvitedEmail =>
    InvitedEmailMother.withoutInvitation({
      invitation: invitationOf(accountId, 'pending'),
      ...overrides
    }),

  declined: (
    accountId: UserId = randomUserId(),
    overrides: Partial<InvitedEmailProps> = {}
  ): InvitedEmail =>
    InvitedEmailMother.withoutInvitation({
      invitation: invitationOf(accountId, 'declined'),
      ...overrides
    })
};
