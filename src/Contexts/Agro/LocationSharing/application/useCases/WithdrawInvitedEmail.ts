import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';
import { ensureOwner } from '../services/accessGuards.js';
import type { GardenAccess } from '../services/GardenAccess.js';
import { invitedEmailNotFound } from '../services/sharingRefusals.js';

export type WithdrawInvitedEmailDependencies = {
  gardenAccess: GardenAccess;
  invitedEmailRepository: InvitedEmailRepository;
  clock: () => Date;
};

export class WithdrawInvitedEmail {
  private readonly gardenAccess: GardenAccess;
  private readonly invitedEmails: InvitedEmailRepository;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    invitedEmailRepository,
    clock
  }: WithdrawInvitedEmailDependencies) {
    this.gardenAccess = gardenAccess;
    this.invitedEmails = invitedEmailRepository;
    this.clock = clock;
  }

  async execute(
    locationId: string,
    invitedEmailId: string,
    userId: string
  ): Promise<void> {
    ensureOwner(await this.gardenAccess.openLocation(locationId, userId));

    const wasListed = await this.invitedEmails.deleteByIdAndLocation(
      invitedEmailId,
      locationId,
      this.clock()
    );
    if (!wasListed) throw invitedEmailNotFound();
  }
}
