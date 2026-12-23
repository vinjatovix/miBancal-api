import type { AuthRepository } from '../../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import type { InvitedEmail } from '../../domain/entities/InvitedEmail.js';
import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';
import { invitationNotFound } from './sharingRefusals.js';

export type InvitationAnswer = {
  readonly invitationId: string;
  readonly userId: string;
  readonly at: Date;
};

export type AnswerableInvitation = {
  readonly invitedEmail: InvitedEmail;
  readonly accountId: UserId;
};

/**
 * A session outlives the request to delete its account, so the stored account
 * is what tells whether it can still answer.
 */
export const openAnswerableInvitation = async (
  {
    authRepository,
    invitedEmailRepository
  }: {
    authRepository: AuthRepository;
    invitedEmailRepository: InvitedEmailRepository;
  },
  { invitationId, userId, at }: InvitationAnswer
): Promise<AnswerableInvitation> => {
  const account = await authRepository.searchById(userId);
  if (!account?.canStartSession()) throw invitationNotFound();

  const invitedEmail = await invitedEmailRepository.findByInvitationId(
    invitationId,
    at
  );
  if (invitedEmail === null) throw invitationNotFound();

  const accountId = createUserId(userId);
  invitedEmail.ensurePendingInvitationOf(accountId, at);

  return { invitedEmail, accountId };
};
