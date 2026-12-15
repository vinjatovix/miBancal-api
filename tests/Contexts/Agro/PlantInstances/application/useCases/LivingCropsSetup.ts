import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedProps } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/types/BedProps.js';
import { ListLocationLivingCrops } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/index.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceProps } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import {
  createPlantId,
  randomPlantId
} from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import type { UserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { PlantAnomalyListReaderMock } from '../../__mocks__/PlantAnomalyListReaderMock.js';
import { PlantInstanceRepositoryMock } from '../../__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

export type SetupPlant = {
  readonly id: string;
  readonly slug: string;
};

export class LivingCropsSetup {
  readonly beds = new BedRepositoryMock();
  readonly crops = new PlantInstanceRepositoryMock();
  readonly plants = new PlantAnomalyListReaderMock();
  private readonly owner: UserId;

  constructor(owner: UserId) {
    this.owner = owner;
  }

  useCase(): ListLocationLivingCrops {
    return new ListLocationLivingCrops({
      bedRepository: this.beds,
      plantInstanceRepository: this.crops,
      plantAnomalyListReader: this.plants
    });
  }

  bed(locationId: string, overrides: Partial<BedProps> = {}): Bed {
    const bed = BedFactory.create({
      userId: this.owner,
      locationId,
      ...overrides
    });
    this.beds.addToStorage(bed);

    return bed;
  }

  plant(slug: string, anomalies?: readonly string[]): SetupPlant {
    const id = randomPlantId();
    this.plants.given({
      id,
      slug,
      ...(anomalies !== undefined && { anomalies })
    });

    return { id, slug };
  }

  crop(
    bed: Bed,
    plant: SetupPlant,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    const crop = PlantInstanceMother.create({
      userId: this.owner,
      bedId: bed.id,
      plantId: createPlantId(plant.id),
      ...overrides
    });
    this.crops.addToStorage(crop);

    return crop;
  }
}
