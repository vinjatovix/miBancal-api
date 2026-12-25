import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';
import { ensureOwner } from '../services/accessGuards.js';
import type { GardenAccess } from '../services/GardenAccess.js';
import {
  type InvitedEmailForOwner,
  toInvitedEmailForOwner
} from './types/InvitedEmailForOwner.js';

export type ListInvitedEmailsDependencies = {
  gardenAccess: GardenAccess;
  invitedEmailRepository: InvitedEmailRepository;
  clock: () => Date;
};

export class ListInvitedEmails {
  private readonly gardenAccess: GardenAccess;
  private readonly invitedEmails: InvitedEmailRepository;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    invitedEmailRepository,
    clock
  }: ListInvitedEmailsDependencies) {
    this.gardenAccess = gardenAccess;
    this.invitedEmails = invitedEmailRepository;
    this.clock = clock;
  }

  async execute(
    locationId: string,
    userId: string,
    pagination?: PaginationParams
  ): Promise<PaginatedResult<InvitedEmailForOwner>> {
    ensureOwner(await this.gardenAccess.openLocation(locationId, userId));

    const page = await this.invitedEmails.listByLocation(
      locationId,
      this.clock(),
      pagination
    );

    return { ...page, data: page.data.map(toInvitedEmailForOwner) };
  }
}
