import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotFilter } from '../../domain/entities/types/SeedLotFilter.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';

export type ListSeedLotsDependencies = {
  gardenAccess: GardenAccess;
  seedLotRepository: SeedLotRepository;
};

export type ListSeedLotsOptions = Omit<
  QueryOptions<SeedLotFilter>,
  'filter'
> & {
  filter?: Omit<SeedLotFilter, 'userId'>;
  /** Lists the lots of the owner of this location instead of the user's. */
  locationId?: string;
};

export class ListSeedLots {
  private readonly gardenAccess: GardenAccess;
  private readonly seedLotRepository: SeedLotRepository;

  constructor({ gardenAccess, seedLotRepository }: ListSeedLotsDependencies) {
    this.gardenAccess = gardenAccess;
    this.seedLotRepository = seedLotRepository;
  }

  async execute(
    userId: string,
    { locationId, ...options }: ListSeedLotsOptions = {}
  ): Promise<PaginatedResult<SeedLot>> {
    const ownerId =
      locationId === undefined
        ? userId
        : await this.ownerOf(locationId, userId);

    if (ownerId === undefined) {
      return {
        data: [],
        pagination: {
          ...(options.pagination ?? { page: 1, limit: 1 }),
          totalPages: 0,
          totalItems: 0
        }
      };
    }

    // Owner scoping is never client-settable: it is the user, or the owner of a
    // location that the access rule opened to them.
    return this.seedLotRepository.listOwned({
      ...options,
      filter: { ...options.filter, userId: { eq: ownerId } }
    });
  }

  private async ownerOf(
    locationId: string,
    userId: string
  ): Promise<string | undefined> {
    const [opened] = await this.gardenAccess.openLocations(
      [locationId],
      userId
    );

    return opened?.ownerId;
  }
}
