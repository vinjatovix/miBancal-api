import { asClass, asValue, type NameAndRegistrationPair } from 'awilix';

import type { ContainerCradle } from '../../../../../src/apps/agroApi/container.js';
import { MongoBedRepository } from '../../../../../src/Contexts/Agro/Beds/infrastructure/persistence/MongoBedRepository.js';
import { MongoLocationRepository } from '../../../../../src/Contexts/Agro/Locations/infrastructure/persistence/MongoLocationRepository.js';
import { locationPersistenceMapper } from '../../../../../src/Contexts/Agro/Locations/mappers/locationPersistenceMapper.js';
import { MongoLocationAccessRepository } from '../../../../../src/Contexts/Agro/LocationSharing/infrastructure/persistence/MongoLocationAccessRepository.js';
import { MongoPlantInstanceRepository } from '../../../../../src/Contexts/Agro/PlantInstances/infrastructure/persistence/MongoPlantInstanceRepository.js';
import { MongoSeedLotRepository } from '../../../../../src/Contexts/Agro/SeedLots/infrastructure/persistence/MongoSeedLotRepository.js';
import { seedLotPersistenceMapper } from '../../../../../src/Contexts/Agro/SeedLots/mappers/seedLotPersistenceMapper.js';

/** What `gardenAccess` needs in a database test, over the real repositories. */
export const gardenAccessComponents =
  (): NameAndRegistrationPair<ContainerCradle> => ({
    locationPersistenceMapper: asValue(locationPersistenceMapper),
    seedLotPersistenceMapper: asValue(seedLotPersistenceMapper),
    locationAccessRepository: asClass(
      MongoLocationAccessRepository
    ).singleton(),
    locationRepository: asClass(MongoLocationRepository).singleton(),
    bedRepository: asClass(MongoBedRepository).singleton(),
    plantInstanceRepository: asClass(MongoPlantInstanceRepository).singleton(),
    seedLotRepository: asClass(MongoSeedLotRepository).singleton()
  });
