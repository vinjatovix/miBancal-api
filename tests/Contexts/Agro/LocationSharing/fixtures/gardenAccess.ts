import {
  GardenAccess,
  type GardenAccessDependencies
} from '../../../../../src/Contexts/Agro/LocationSharing/application/services/GardenAccess.js';
import { BedRepositoryMock } from '../../Beds/__mocks__/BedRepositoryMock.js';
import { LocationRepositoryMock } from '../../Locations/__mocks__/LocationRepositoryMock.js';
import { PlantInstanceRepositoryMock } from '../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { SeedLotRepositoryMock } from '../../SeedLots/__mocks__/SeedLotRepositoryMock.js';
import { LocationAccessRepositoryMock } from '../__mocks__/LocationAccessRepositoryMock.js';

/** The real access rule over the given mocks; the rest are empty. */
export const gardenAccessOver = (
  repositories: Partial<GardenAccessDependencies> = {}
): GardenAccess =>
  new GardenAccess({
    locationAccessRepository: new LocationAccessRepositoryMock(),
    locationRepository: new LocationRepositoryMock(),
    bedRepository: new BedRepositoryMock(),
    plantInstanceRepository: new PlantInstanceRepositoryMock(),
    seedLotRepository: new SeedLotRepositoryMock(),
    ...repositories
  });
