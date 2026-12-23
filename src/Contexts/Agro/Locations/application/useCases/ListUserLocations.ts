import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { AccountNameReader } from '../../../../Auth/application/queries/AccountNameReader.js';
import type { LocationAccessRepository } from '../../../LocationSharing/domain/repositories/interfaces/LocationAccessRepository.js';
import type { Location } from '../../domain/entities/Location.js';
import type { LocationFilter } from '../../domain/entities/types/LocationFilter.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import type { LocationForReader } from './types/LocationForReader.js';

export type ListUserLocationsDependencies = {
  locationRepository: LocationRepository;
  locationAccessRepository: LocationAccessRepository;
  accountNameReader: AccountNameReader;
};

export type ListUserLocationsOptions = Omit<
  QueryOptions<LocationFilter>,
  'filter'
>;

export class ListUserLocations {
  private readonly locationRepository: LocationRepository;
  private readonly locationAccessRepository: LocationAccessRepository;
  private readonly accountNameReader: AccountNameReader;

  constructor({
    locationRepository,
    locationAccessRepository,
    accountNameReader
  }: ListUserLocationsDependencies) {
    this.locationRepository = locationRepository;
    this.locationAccessRepository = locationAccessRepository;
    this.accountNameReader = accountNameReader;
  }

  async execute(
    userId: string,
    options: ListUserLocationsOptions = {}
  ): Promise<PaginatedResult<LocationForReader>> {
    const page = await this.pageOf(userId, options);
    const usernames = await this.accountNameReader.usernamesOf([
      ...new Set(
        page.data
          .filter((location) => location.userId !== userId)
          .map((location) => location.userId)
      )
    ]);

    return {
      ...page,
      data: page.data.map((location): LocationForReader => {
        if (location.userId === userId)
          return { location, permission: 'owner' };

        const ownerUsername = usernames.get(location.userId);
        return {
          location,
          permission: 'editor',
          ...(ownerUsername !== undefined && { ownerUsername })
        };
      })
    };
  }

  // The scope is never client-settable: it is the user's own id and the stored
  // accesses, whatever filter the request could otherwise carry.
  private async pageOf(
    userId: string,
    { sort, pagination }: ListUserLocationsOptions
  ): Promise<PaginatedResult<Location>> {
    const page = { ...(sort && { sort }), ...(pagination && { pagination }) };
    const accesses =
      await this.locationAccessRepository.findAllByEditor(userId);

    if (accesses.length === 0) {
      return this.locationRepository.findAll({
        ...page,
        filter: { userId: { eq: userId } }
      });
    }

    return this.locationRepository.listOwnedOrShared(
      userId,
      accesses.map(({ locationId }) => locationId),
      page
    );
  }
}
