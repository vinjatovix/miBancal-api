import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { BedWithRelations } from '../../domain/entities/types/BedWithRelations.js';
import { attachCropsToBed, type BedReadOptions } from './attachCrops.js';
import { attachLocationToBed } from './attachLocations.js';

export type GetBedByIdDependencies = {
  gardenAccess: GardenAccess;
  plantInstanceRepository: PlantInstanceRepository;
  locationRepository: LocationRepository;
};

export class GetBedById {
  private readonly gardenAccess: GardenAccess;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    gardenAccess,
    plantInstanceRepository,
    locationRepository
  }: GetBedByIdDependencies) {
    this.gardenAccess = gardenAccess;
    this.plantInstanceRepository = plantInstanceRepository;
    this.locationRepository = locationRepository;
  }

  async execute(
    id: string,
    user: UserSessionInfo,
    options?: BedReadOptions
  ): Promise<BedWithRelations> {
    const { record: bed, ownerId } = await this.gardenAccess.openBed(
      id,
      user.id
    );

    const bedWithCrops = await attachCropsToBed(
      this.plantInstanceRepository,
      bed,
      ownerId,
      {
        embedCrops: options?.embedCrops === true
      }
    );

    if (!options?.embedLocation) {
      return bedWithCrops;
    }

    return attachLocationToBed(
      this.locationRepository,
      bedWithCrops,
      ownerId,
      options
    );
  }
}
