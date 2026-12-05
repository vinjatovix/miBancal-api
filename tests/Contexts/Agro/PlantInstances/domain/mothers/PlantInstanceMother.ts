import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceProps } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { BoughtSeedling } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { TransplantRecordMother } from './TransplantRecordMother.js';

type BoughtSeedlingDays = {
  plantedAt: string;
  sownAt: string;
  sownAtEstimated?: boolean;
};

export class PlantInstanceMother {
  static readonly DEFAULT_SOWN_AT = '2026-03-01';

  static sownOn(day: string): CalendarDate {
    return CalendarDate.parse(day, 'sownAt');
  }

  static create(overrides: Partial<PlantInstanceProps> = {}): PlantInstance {
    return new PlantInstance({
      id: randomPlantInstanceId(),
      userId: randomUserId(),
      bedId: randomBedId(),
      plantId: randomPlantId(),
      position: new Coordinates(50, 50),
      growthStatus: CropGrowthStatus.PLANTED,
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
      sownAt: CalendarDate.parse(PlantInstanceMother.DEFAULT_SOWN_AT, 'sownAt'),
      metadata: Metadata.create('test-user'),
      version: 0,
      ...overrides
    });
  }

  static withGrowthStatus(
    growthStatus: CropGrowthStatus,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({ growthStatus, ...overrides });
  }

  static removed(
    growthStatus: CropGrowthStatus = CropGrowthStatus.PLANTED
  ): PlantInstance {
    return this.create({
      growthStatus,
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: new Date('2026-06-01T00:00:00.000Z')
    });
  }

  static seedlingRecord(
    plantedAt: string,
    sownAtEstimated = false
  ): BoughtSeedling {
    return BoughtSeedling.create({
      plantedAt: CalendarDate.parse(plantedAt, 'boughtSeedling.plantedAt'),
      sownAtEstimated
    });
  }

  static boughtSeedling(
    { plantedAt, sownAt, sownAtEstimated = false }: BoughtSeedlingDays,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      sownAt: PlantInstanceMother.sownOn(sownAt),
      boughtSeedling: PlantInstanceMother.seedlingRecord(
        plantedAt,
        sownAtEstimated
      ),
      ...overrides
    });
  }

  static atPosition(
    x: number,
    y: number,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      position: new Coordinates(x, y),
      ...overrides
    });
  }

  static fromPlantAtPosition(
    plant: Plant,
    x: number,
    y: number,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      plantId: plant.id,
      position: new Coordinates(x, y),
      ...overrides
    });
  }

  static transplantedOn(
    days: readonly string[],
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    const bedId = overrides.bedId ?? randomBedId();

    return this.create({
      bedId,
      transplants: TransplantRecordMother.chainEndingIn(bedId, days),
      ...overrides
    });
  }
}
