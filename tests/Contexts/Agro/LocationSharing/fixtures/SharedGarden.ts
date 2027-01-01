import { createBedId } from '../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { Bed } from '../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedProps } from '../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import type { Location } from '../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { GardenAccess } from '../../../../../src/Contexts/Agro/LocationSharing/application/services/GardenAccess.js';
import type { PlantInstance } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceProps } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import type { SeedLot } from '../../../../../src/Contexts/Agro/SeedLots/domain/entities/SeedLot.js';
import type { UserSessionInfo } from '../../../../../src/Contexts/Auth/application/index.js';
import {
  createUserId,
  randomUserId,
  type UserId
} from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { BedRepositoryMock } from '../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../Beds/domain/mothers/BedFactory.js';
import { LocationRepositoryMock } from '../../Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../Locations/domain/mothers/LocationFactory.js';
import { PlantInstanceRepositoryMock } from '../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { SeedLotRepositoryMock } from '../../SeedLots/__mocks__/SeedLotRepositoryMock.js';
import { SeedLotFactory } from '../../SeedLots/domain/mothers/SeedLotFactory.js';
import { LocationAccessRepositoryMock } from '../__mocks__/LocationAccessRepositoryMock.js';
import { LocationAccessMother } from '../domain/mothers/LocationAccessMother.js';
import { gardenAccessOver } from './gardenAccess.js';

const sessionOf = (id: UserId, username: string): UserSessionInfo => ({
  id,
  username,
  email: `${username}@example.com`,
  roles: ['user']
});

/**
 * An owner with two locations, `shared` and `unshared`; an editor of the first
 * one, who also has a location of their own, `editorsOwn`; and a stranger.
 */
export class SharedGarden {
  readonly owner = sessionOf(randomUserId(), 'garden-owner');
  readonly editor = sessionOf(randomUserId(), 'garden-editor');
  readonly stranger = sessionOf(randomUserId(), 'garden-stranger');

  readonly locationAccessRepository = new LocationAccessRepositoryMock();
  readonly locationRepository = new LocationRepositoryMock();
  readonly bedRepository = new BedRepositoryMock();
  readonly plantInstanceRepository = new PlantInstanceRepositoryMock();
  readonly seedLotRepository = new SeedLotRepositoryMock();
  readonly gardenAccess: GardenAccess = gardenAccessOver({
    locationAccessRepository: this.locationAccessRepository,
    locationRepository: this.locationRepository,
    bedRepository: this.bedRepository,
    plantInstanceRepository: this.plantInstanceRepository,
    seedLotRepository: this.seedLotRepository
  });

  readonly shared = this.addLocation(this.owner, 'Huerta compartida');
  readonly unshared = this.addLocation(this.owner, 'Huerta privada');
  readonly editorsOwn = this.addLocation(this.editor, 'Huerta de la editora');

  constructor() {
    this.share(this.shared, this.editor);
  }

  addLocation(owner: UserSessionInfo, name: string): Location {
    const location = LocationFactory.domainBase({
      userId: createUserId(owner.id),
      name
    });
    this.locationRepository.addToStorage(location);

    return location;
  }

  addBed(location: Location, overrides: Partial<BedProps> = {}): Bed {
    const bed = BedFactory.create({
      userId: location.userId,
      locationId: location.id,
      ...overrides
    });
    this.bedRepository.addToStorage(bed);

    return bed;
  }

  addCrop(
    bed: Bed,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    const crop = PlantInstanceMother.create({
      userId: createUserId(bed.userId),
      bedId: createBedId(bed.id),
      ...overrides
    });
    this.plantInstanceRepository.addToStorage(crop);

    return crop;
  }

  /** A crop that stood in each bed in turn; `days` are those of its moves. */
  addMovedCrop(
    beds: readonly Bed[],
    days: readonly string[],
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    const crop = PlantInstanceMother.withTransplants(
      beds.map(({ id }) => createBedId(id)),
      days,
      { userId: createUserId(this.owner.id), ...overrides }
    );
    this.plantInstanceRepository.addToStorage(crop);

    return crop;
  }

  addDeletedBed(location: Location): Bed {
    const bed = BedFactory.randomDeleted({
      userId: location.userId,
      locationId: location.id
    });
    this.bedRepository.addToStorage(bed);

    return bed;
  }

  share(location: Location, editor: UserSessionInfo): void {
    this.locationAccessRepository.addToStorage(
      LocationAccessMother.create({
        locationId: location.id,
        ownerId: location.userId,
        editorId: createUserId(editor.id)
      })
    );
  }

  addSeedLot(owner: UserSessionInfo): SeedLot {
    const seedLot = SeedLotFactory.create({ userId: createUserId(owner.id) });
    this.seedLotRepository.addToStorage(seedLot);

    return seedLot;
  }

  async endAccess(): Promise<void> {
    await this.locationAccessRepository.deleteAllByLocation(this.shared.id);
  }
}
