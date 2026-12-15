import type { PaginatedResult } from '../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type {
  GreenhouseListOptions,
  GreenhouseRepository
} from '../../domain/repositories/interfaces/GreenhouseRepository.js';
import { findOwnedLocation } from './findOwnedCanvas.js';

export type ListGreenhousesDependencies = {
  greenhouseRepository: GreenhouseRepository;
  locationRepository: LocationRepository;
};

export class ListGreenhouses {
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    greenhouseRepository,
    locationRepository
  }: ListGreenhousesDependencies) {
    this.greenhouseRepository = greenhouseRepository;
    this.locationRepository = locationRepository;
  }

  async execute(
    locationId: string,
    userId: string,
    options: GreenhouseListOptions = {}
  ): Promise<PaginatedResult<Greenhouse>> {
    await findOwnedLocation(this.locationRepository, locationId, userId);

    return this.greenhouseRepository.findActiveByLocationPaginated(
      locationId,
      userId,
      options
    );
  }
}
