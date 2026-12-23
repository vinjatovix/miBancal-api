import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { BedFilter } from '../../domain/entities/types/BedFilter.js';
import type { BedWithRelations } from '../../domain/entities/types/BedWithRelations.js';
import type { BedRepository } from '../../domain/repositories/interfaces/BedRepository.js';
import { attachCrops, type BedReadOptions } from './attachCrops.js';
import { attachLocations } from './attachLocations.js';

export type ListUserBedsDependencies = {
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  locationRepository: LocationRepository;
};

const locationIdIn = (filter: BedFilter | undefined): string | undefined =>
  typeof filter?.locationId === 'string'
    ? filter.locationId
    : filter?.locationId?.eq;

export class ListUserBeds {
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    gardenAccess,
    bedRepository,
    plantInstanceRepository,
    locationRepository
  }: ListUserBedsDependencies) {
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.locationRepository = locationRepository;
  }

  async execute(
    userId: string,
    filter?: BedFilter,
    options?: BedReadOptions
  ): Promise<BedWithRelations[]> {
    const ownerId = await this.ownerOfListed(filter, userId);
    const beds = await this.bedRepository.findByUserId(ownerId, filter);

    const bedsWithCrops = await attachCrops(
      this.plantInstanceRepository,
      beds,
      ownerId,
      {
        embedCrops: options?.embedCrops === true
      }
    );

    return attachLocations(
      this.locationRepository,
      bedsWithCrops,
      ownerId,
      options
    );
  }

  // Only the location of the filter opens the garden of another person. With
  // one that the user cannot open, their own id finds nothing in it.
  private async ownerOfListed(
    filter: BedFilter | undefined,
    userId: string
  ): Promise<string> {
    const locationId = locationIdIn(filter);
    if (locationId === undefined) return userId;

    const [opened] = await this.gardenAccess.openLocations(
      [locationId],
      userId
    );

    return opened?.ownerId ?? userId;
  }
}
