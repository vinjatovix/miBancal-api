import type { InvitedEmail } from '../../../domain/entities/InvitedEmail.js';

/** All that the owner may know: nothing here tells whether an account exists. */
export type InvitedEmailForOwner = Pick<
  InvitedEmail,
  'id' | 'email' | 'sentAt' | 'expiresAt'
>;

export const toInvitedEmailForOwner = ({
  id,
  email,
  sentAt,
  expiresAt
}: InvitedEmail): InvitedEmailForOwner => ({ id, email, sentAt, expiresAt });
