import type { AuthRepository } from '../../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';
import { openAnswerableInvitation } from '../services/openAnswerableInvitation.js';
import { invitationNotFound } from '../services/sharingRefusals.js';

export type DeclineLocationInvitationDependencies = {
  authRepository: AuthRepository;
  invitedEmailRepository: InvitedEmailRepository;
  clock: () => Date;
};

export class DeclineLocationInvitation {
  private readonly authRepository: AuthRepository;
  private readonly invitedEmailRepository: InvitedEmailRepository;
  private readonly clock: () => Date;

  constructor({
    authRepository,
    invitedEmailRepository,
    clock
  }: DeclineLocationInvitationDependencies) {
    this.authRepository = authRepository;
    this.invitedEmailRepository = invitedEmailRepository;
    this.clock = clock;
  }

  async execute(invitationId: string, userId: string): Promise<void> {
    const at = this.clock();
    const { invitedEmail, accountId } = await openAnswerableInvitation(
      {
        authRepository: this.authRepository,
        invitedEmailRepository: this.invitedEmailRepository
      },
      { invitationId, userId, at }
    );

    const isStored = await this.invitedEmailRepository.storeDecline(
      invitedEmail.decline(accountId, at),
      at
    );
    if (!isStored) throw invitationNotFound();
  }
}
