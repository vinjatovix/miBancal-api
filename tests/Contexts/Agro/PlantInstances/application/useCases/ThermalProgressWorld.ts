import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedProps } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import { ComputeThermalProgress } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/ComputeThermalProgress.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceProps } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import type { PlantThermal } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/PlantThermal.js';
import type { SiteWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { LocationRepositoryMock } from '../../../Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { PlantPhenologyBuilder } from '../../../Plants/domain/mothers/PlantPhenologyBuilder.js';
import { PlantThermalBuilder } from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import { SiteWeatherReaderFake } from '../../../shared/__mocks__/SiteWeatherReaderFake.js';
import { PlantInstanceRepositoryMock } from '../../__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../../domain/mothers/TransplantRecordMother.js';

export const WORLD_SOWN_AT = '2026-06-01';

export class ThermalProgressWorld {
  readonly user: UserSessionInfo = {
    id: random.uuid(),
    username: 'gardener',
    email: random.email(),
    roles: ['user']
  };
  readonly plantRepository = new PlantRepositoryMock();
  readonly bedRepository = new BedRepositoryMock();
  readonly locationRepository = new LocationRepositoryMock();
  readonly plantInstanceRepository = new PlantInstanceRepositoryMock();
  private readonly weatherBySite = new Map<string, SiteWeather>();
  private readonly reader = new SiteWeatherReaderFake(this.weatherBySite);

  get siteWeatherReader(): SiteWeatherReaderFake {
    return this.reader;
  }

  site(
    latitude = 40.4168,
    longitude = -3.7038,
    userId = createUserId(this.user.id)
  ): Location {
    return this.storeSite(
      LocationFactory.domainBase({
        userId,
        name: LocationFactory.randomName(),
        latitude,
        longitude
      })
    );
  }

  siteWithoutCoordinates(): Location {
    return this.storeSite(
      LocationFactory.withoutCoordinates({
        userId: createUserId(this.user.id),
        name: LocationFactory.randomName()
      })
    );
  }

  bed(site: Location | undefined, overrides: Partial<BedProps> = {}): Bed {
    const bed = BedFactory.create({
      userId: createUserId(this.user.id),
      locationId: site === undefined ? null : site.id,
      environment: 'outdoor',
      bedType: 'in_ground',
      ...overrides
    });
    this.bedRepository.addToStorage(bed);
    return bed;
  }

  plant(thermal: PlantThermal = PlantThermalBuilder.tomato().build()): Plant {
    const plant = PlantFactory.create({
      phenology: PlantPhenologyBuilder.withThermal(thermal)
    });
    this.plantRepository.addToStorage(plant);
    return plant;
  }

  plantWithoutProfile(): Plant {
    const plant = PlantFactory.create({
      phenology: PlantPhenologyBuilder.generic()
    });
    this.plantRepository.addToStorage(plant);
    return plant;
  }

  cropIn(
    bed: Bed,
    plant: Plant,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    const crop = PlantInstanceMother.create({
      userId: createUserId(this.user.id),
      bedId: bed.id,
      plantId: plant.id,
      sownAt: PlantInstanceMother.sownOn(WORLD_SOWN_AT),
      ...overrides
    });
    this.plantInstanceRepository.addToStorage(crop);
    return crop;
  }

  movedCrop(
    from: { bed: Bed; site: Location },
    to: { bed: Bed; site: Location },
    on: string,
    plant: Plant
  ): PlantInstance {
    return this.cropIn(to.bed, plant, {
      transplants: [
        TransplantRecordMother.between(from.bed.id, to.bed.id, on, {
          fromLocationId: from.site.id,
          toLocationId: to.site.id
        })
      ]
    });
  }

  weatherAt(site: Location, weather: SiteWeather): void {
    this.weatherBySite.set(site.id, weather);
  }

  computeThermalProgress(): ComputeThermalProgress {
    return new ComputeThermalProgress({
      plantRepository: this.plantRepository,
      bedRepository: this.bedRepository,
      locationRepository: this.locationRepository,
      siteWeatherReader: this.reader
    });
  }

  private storeSite(site: Location): Location {
    this.locationRepository.addToStorage(site);
    return site;
  }
}
