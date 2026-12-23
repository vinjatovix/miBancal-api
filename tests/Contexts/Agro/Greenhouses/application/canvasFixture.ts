import type { Bed } from '../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { Greenhouse } from '../../../../../src/Contexts/Agro/Greenhouses/domain/entities/Greenhouse.js';
import type { Location } from '../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import { createUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { PositiveNumber } from '../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { UnitOfWorkMock } from '../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../Beds/domain/mothers/BedFactory.js';
import { LocationRepositoryMock } from '../../Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../Locations/domain/mothers/LocationFactory.js';
import { gardenAccessOver } from '../../LocationSharing/fixtures/gardenAccess.js';
import { GreenhouseRepositoryMock } from '../__mocks__/GreenhouseRepositoryMock.js';
import { GreenhouseFactory } from '../domain/mothers/GreenhouseFactory.js';

type Point = { x: number; y: number };

/** A location with its repositories; greenhouses are 600x300, beds 100x100. */
export const canvasFixture = () => {
  const userId = createUserId(random.uuid());
  const locationRepository = new LocationRepositoryMock();
  const bedRepository = new BedRepositoryMock();
  const greenhouseRepository = new GreenhouseRepositoryMock();
  const unitOfWork = new UnitOfWorkMock();
  const location: Location = LocationFactory.domainBase({ userId });
  locationRepository.addToStorage(location);

  return {
    userId,
    location,
    dependencies: {
      gardenAccess: gardenAccessOver({ locationRepository, bedRepository }),
      locationRepository,
      bedRepository,
      greenhouseRepository,
      unitOfWork
    },
    greenhouseAt: (position?: Point): Greenhouse => {
      const greenhouse = GreenhouseFactory.create({
        userId,
        locationId: location.id,
        ...(position && { position, rotation: 0 })
      });
      greenhouseRepository.addToStorage(greenhouse);
      return greenhouse;
    },
    bedAt: (position?: Point): Bed => {
      const bed = BedFactory.create({
        userId,
        locationId: location.id,
        width: PositiveNumber.create(100),
        height: PositiveNumber.create(100),
        bedType: 'container',
        ...(position && { position, rotation: 0 })
      });
      bedRepository.addToStorage(bed);
      return bed;
    },
    locationVersion: async (): Promise<number | undefined> =>
      (await locationRepository.findOwnedActiveById(location.id, userId))
        ?.version
  };
};

export type CanvasFixture = ReturnType<typeof canvasFixture>;
