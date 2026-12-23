import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhouseRepository } from '../../domain/repositories/interfaces/GreenhouseRepository.js';

/** A greenhouse as the user names it; `userId` is whoever asks. */
export type GreenhouseAddress = {
  readonly id: string;
  readonly locationId: string;
  readonly userId: string;
};

export type GreenhouseFinderDependencies = {
  gardenAccess: GardenAccess;
  greenhouseRepository: GreenhouseRepository;
};

export const openGreenhouse = async (
  { gardenAccess, greenhouseRepository }: GreenhouseFinderDependencies,
  { id, locationId, userId }: GreenhouseAddress
): Promise<{ location: Location; greenhouse: Greenhouse }> => {
  const { record: location, ownerId } = await gardenAccess.openLocation(
    locationId,
    userId
  );
  const greenhouse = ensureFound(
    await greenhouseRepository.findOwnedActiveById(id, locationId, ownerId),
    'Greenhouse',
    id
  );

  return { location, greenhouse };
};

export const findGreenhouseToChange = async (
  dependencies: GreenhouseFinderDependencies,
  address: GreenhouseAddress,
  expectedVersions: readonly number[]
): Promise<{ location: Location; greenhouse: Greenhouse }> => {
  const found = await openGreenhouse(dependencies, address);
  ensureVersion(
    found.greenhouse.version,
    expectedVersions,
    'Greenhouse',
    address.id
  );

  return found;
};
