import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { AccountNameReader } from '../../../../Auth/application/queries/AccountNameReader.js';
import type { AuthRepository } from '../../../../Auth/domain/repositories/interfaces/AuthRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { InvitedEmail } from '../../domain/entities/InvitedEmail.js';
import type { InvitedEmailRepository } from '../../domain/repositories/interfaces/InvitedEmailRepository.js';
import type { ReceivedInvitation } from './types/ReceivedInvitation.js';

export type ListReceivedInvitationsDependencies = {
  authRepository: AuthRepository;
  invitedEmailRepository: InvitedEmailRepository;
  locationRepository: LocationRepository;
  accountNameReader: AccountNameReader;
  clock: () => Date;
};

export class ListReceivedInvitations {
  private readonly authRepository: AuthRepository;
  private readonly invitedEmails: InvitedEmailRepository;
  private readonly locations: LocationRepository;
  private readonly accountNameReader: AccountNameReader;
  private readonly clock: () => Date;

  constructor({
    authRepository,
    invitedEmailRepository,
    locationRepository,
    accountNameReader,
    clock
  }: ListReceivedInvitationsDependencies) {
    this.authRepository = authRepository;
    this.invitedEmails = invitedEmailRepository;
    this.locations = locationRepository;
    this.accountNameReader = accountNameReader;
    this.clock = clock;
  }

  async execute(
    userId: string,
    pagination: PaginationParams
  ): Promise<PaginatedResult<ReceivedInvitation>> {
    const account = await this.authRepository.searchById(userId);
    if (!account?.canStartSession()) {
      return {
        data: [],
        pagination: { ...pagination, totalPages: 0, totalItems: 0 }
      };
    }

    const page = await this.invitedEmails.listPendingByAccount(
      userId,
      this.clock(),
      pagination
    );

    return { ...page, data: await this.describe(page.data) };
  }

  private async describe(
    entries: readonly InvitedEmail[]
  ): Promise<ReceivedInvitation[]> {
    const ownerIds = [...new Set(entries.map(({ ownerId }) => ownerId))];
    const [usernames, locationNames] = await Promise.all([
      this.accountNameReader.usernamesOf(ownerIds),
      this.locationNamesOf(entries, ownerIds)
    ]);

    return entries.flatMap(
      ({ invitation, locationId, ownerId, sentAt, expiresAt }) => {
        const locationName = locationNames.get(locationId);
        const invitedBy = usernames.get(ownerId);

        return invitation === undefined ||
          locationName === undefined ||
          invitedBy === undefined
          ? []
          : [{ id: invitation.id, locationName, invitedBy, sentAt, expiresAt }];
      }
    );
  }

  private async locationNamesOf(
    entries: readonly InvitedEmail[],
    ownerIds: readonly string[]
  ): Promise<ReadonlyMap<string, string>> {
    const locations = await Promise.all(
      ownerIds.map((owner) =>
        this.locations.findActiveByIdsForOwner(
          entries
            .filter(({ ownerId }) => ownerId === owner)
            .map(({ locationId }) => locationId),
          owner
        )
      )
    );

    return new Map(locations.flat().map(({ id, name }) => [id, name]));
  }
}
