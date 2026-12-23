import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type {
  GreenhouseListOptions,
  GreenhouseRepository
} from '../../domain/repositories/interfaces/GreenhouseRepository.js';

export type ListGreenhousesDependencies = {
  greenhouseRepository: GreenhouseRepository;
  gardenAccess: GardenAccess;
};

export class ListGreenhouses {
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly gardenAccess: GardenAccess;

  constructor({
    greenhouseRepository,
    gardenAccess
  }: ListGreenhousesDependencies) {
    this.greenhouseRepository = greenhouseRepository;
    this.gardenAccess = gardenAccess;
  }

  async execute(
    locationId: string,
    userId: string,
    options: GreenhouseListOptions = {}
  ): Promise<PaginatedResult<Greenhouse>> {
    const { ownerId } = await this.gardenAccess.openLocation(
      locationId,
      userId
    );

    return this.greenhouseRepository.findActiveByLocationPaginated(
      locationId,
      ownerId,
      options
    );
  }
}
