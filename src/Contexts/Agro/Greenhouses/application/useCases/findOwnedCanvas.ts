import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhouseRepository } from '../../domain/repositories/interfaces/GreenhouseRepository.js';

export type GreenhouseAddress = {
  readonly id: string;
  readonly locationId: string;
  readonly userId: string;
};

export const findOwnedLocation = async (
  locationRepository: LocationRepository,
  locationId: string,
  userId: string
): Promise<Location> =>
  ensureFound(
    await locationRepository.findOwnedActiveById(locationId, userId),
    'Location',
    locationId
  );

export const findOwnedGreenhouse = async (
  greenhouseRepository: GreenhouseRepository,
  { id, locationId, userId }: GreenhouseAddress
): Promise<Greenhouse> =>
  ensureFound(
    await greenhouseRepository.findOwnedActiveById(id, locationId, userId),
    'Greenhouse',
    id
  );

/** For a write: the location first, as its version locks the canvas. */
export const findGreenhouseToChange = async (
  {
    locationRepository,
    greenhouseRepository
  }: {
    locationRepository: LocationRepository;
    greenhouseRepository: GreenhouseRepository;
  },
  address: GreenhouseAddress,
  expectedVersions: readonly number[]
): Promise<{ location: Location; greenhouse: Greenhouse }> => {
  const location = await findOwnedLocation(
    locationRepository,
    address.locationId,
    address.userId
  );
  const greenhouse = await findOwnedGreenhouse(greenhouseRepository, address);
  ensureVersion(greenhouse.version, expectedVersions, 'Greenhouse', address.id);

  return { location, greenhouse };
};
