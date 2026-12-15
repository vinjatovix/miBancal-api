import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhouseRepository } from '../../domain/repositories/interfaces/GreenhouseRepository.js';
import {
  findOwnedGreenhouse,
  findOwnedLocation,
  type GreenhouseAddress
} from './findOwnedCanvas.js';

export type GetGreenhouseDependencies = {
  greenhouseRepository: GreenhouseRepository;
  locationRepository: LocationRepository;
};

export class GetGreenhouse {
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly locationRepository: LocationRepository;

  constructor({
    greenhouseRepository,
    locationRepository
  }: GetGreenhouseDependencies) {
    this.greenhouseRepository = greenhouseRepository;
    this.locationRepository = locationRepository;
  }

  async execute(address: GreenhouseAddress): Promise<Greenhouse> {
    await findOwnedLocation(
      this.locationRepository,
      address.locationId,
      address.userId
    );

    return findOwnedGreenhouse(this.greenhouseRepository, address);
  }
}
