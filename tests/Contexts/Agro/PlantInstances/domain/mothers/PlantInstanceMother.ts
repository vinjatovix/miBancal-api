import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  finalGrowthStatusOf,
  isPresenceEnd,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceProps } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantInstanceProps.js';
import { createHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import {
  Arrival,
  BoughtSeedling
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { Metadata } from '../../../../../../src/Contexts/shared/domain/valueObject/Metadata.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { TransplantRecordMother } from './TransplantRecordMother.js';

type BoughtSeedlingData = {
  plantedAt: string;
  sownAt: string;
  sownAtEstimated?: boolean;
  nursery?: string;
};

type ArrivalDays = {
  arrivedAt: string;
  sownAt: string;
  sownAtEstimated?: boolean;
};

export class PlantInstanceMother {
  static readonly DEFAULT_SOWN_AT = '2026-03-01';
  static readonly DEFAULT_ENDED_AT = '2026-09-15';
  static readonly DEFAULT_REMOVED_AT = '2026-09-16T08:00:00.000Z';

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

  static ending(
    reason: CropEndReason,
    endedAt: string = PlantInstanceMother.DEFAULT_ENDED_AT
  ): Partial<PlantInstanceProps> {
    const removal = {
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: new Date(PlantInstanceMother.DEFAULT_REMOVED_AT),
      endReason: reason
    };

    if (reason === CropEndReason.THINNED) {
      return {
        ...removal,
        endedAt: CalendarDate.parse(endedAt, 'endedAt')
      };
    }

    if (isPresenceEnd(reason)) return removal;

    return {
      ...removal,
      endedAt: CalendarDate.parse(endedAt, 'endedAt'),
      ...(reason !== CropEndReason.HANDED_OVER && {
        growthStatus: finalGrowthStatusOf(reason)
      })
    };
  }

  static removedWith(
    reason: CropEndReason,
    endedAt: string = PlantInstanceMother.DEFAULT_ENDED_AT,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      ...PlantInstanceMother.ending(reason, endedAt),
      ...overrides
    });
  }

  static sownFromLot(
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      seedLotId: randomSeedLotId(),
      holeId: createHoleId(random.uuid()),
      ...overrides
    });
  }

  static sownHere(overrides: Partial<PlantInstanceProps> = {}): PlantInstance {
    return this.create({ sownHere: true, ...overrides });
  }

  static germinatedOn(day: string): CalendarDate {
    return CalendarDate.parse(day, 'germinatedAt');
  }

  static legacyRemoved(
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: new Date(PlantInstanceMother.DEFAULT_REMOVED_AT),
      ...overrides
    });
  }

  static withTransplants(
    bedChain: readonly BedId[],
    days: readonly string[],
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    const transplants = days.map((day, index) =>
      TransplantRecordMother.between(
        bedChain[index] ?? randomBedId(),
        bedChain[index + 1] ?? randomBedId(),
        day
      )
    );

    return this.create({
      bedId: transplants.at(-1)?.toBedId ?? bedChain[0] ?? randomBedId(),
      transplants,
      ...overrides
    });
  }

  static seedlingRecord(
    plantedAt: string,
    sownAtEstimated = false,
    nursery?: string
  ): BoughtSeedling {
    return BoughtSeedling.create({
      plantedAt: CalendarDate.parse(plantedAt, 'boughtSeedling.plantedAt'),
      sownAtEstimated,
      nursery
    });
  }

  static boughtSeedling(
    { plantedAt, sownAt, sownAtEstimated = false, nursery }: BoughtSeedlingData,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      sownAt: PlantInstanceMother.sownOn(sownAt),
      boughtSeedling: PlantInstanceMother.seedlingRecord(
        plantedAt,
        sownAtEstimated,
        nursery
      ),
      ...overrides
    });
  }

  static arrivalRecord(arrivedAt: string, sownAtEstimated = false): Arrival {
    return Arrival.create({
      arrivedAt: CalendarDate.parse(arrivedAt, 'arrival.arrivedAt'),
      sownAtEstimated
    });
  }

  static arrived(
    { arrivedAt, sownAt, sownAtEstimated = false }: ArrivalDays,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance {
    return this.create({
      sownAt: PlantInstanceMother.sownOn(sownAt),
      arrival: PlantInstanceMother.arrivalRecord(arrivedAt, sownAtEstimated),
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
