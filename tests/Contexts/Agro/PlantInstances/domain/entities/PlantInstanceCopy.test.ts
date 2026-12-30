import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { BedType } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import {
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { BoughtSeedling } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

describe('PlantInstance.sowCopyIn', () => {
  const actor = 'gardener';
  const now = new Date('2026-12-12T10:00:00.000Z');
  const today = CalendarDate.parse('2026-12-12', 'sownAt');

  it('preserves plantId and position when copying with position', () => {
    const original = PlantInstanceMother.create({
      position: new Coordinates(25, 75)
    });
    const targetBedId = randomBedId();
    const newCropId = randomPlantInstanceId();

    const copy = original.sowCopyIn(
      { id: newCropId, bedId: targetBedId, bedType: 'raised_bed' },
      today,
      actor,
      now
    );

    expect(copy.id).toBe(newCropId);
    expect(copy.bedId).toBe(targetBedId);
    expect(copy.plantId).toBe(original.plantId);
    expect(copy.position?.x).toBe(25);
    expect(copy.position?.y).toBe(75);
  });

  it('leaves position undefined when original has no position', () => {
    const original = PlantInstanceMother.create({
      position: undefined
    });

    const copy = original.sowCopyIn(
      {
        id: randomPlantInstanceId(),
        bedId: randomBedId(),
        bedType: 'raised_bed'
      },
      today,
      actor,
      now
    );

    expect(copy.position).toBeUndefined();
  });

  it('sets growthStatus to seeded when target bed is seedbed', () => {
    const original = PlantInstanceMother.create({
      growthStatus: CropGrowthStatus.GROWING
    });

    const copy = original.sowCopyIn(
      { id: randomPlantInstanceId(), bedId: randomBedId(), bedType: 'seedbed' },
      today,
      actor,
      now
    );

    expect(copy.growthStatus).toBe(CropGrowthStatus.SEEDED);
  });

  it.each<BedType>(['in_ground', 'raised_bed', 'container'])(
    'sets growthStatus to planted when target bed is %s even if original was boughtSeedling or growing',
    (bedType) => {
      const original = PlantInstanceMother.create({
        growthStatus: CropGrowthStatus.GROWING,
        boughtSeedling: BoughtSeedling.create({
          plantedAt: CalendarDate.parse('2026-04-01', 'plantedAt'),
          sownAtEstimated: false
        })
      });

      const copy = original.sowCopyIn(
        { id: randomPlantInstanceId(), bedId: randomBedId(), bedType },
        today,
        actor,
        now
      );

      expect(copy.growthStatus).toBe(CropGrowthStatus.PLANTED);
    }
  );

  it('sets instanceStatus to active, sownAt to received date, version 0, and fresh metadata', () => {
    const original = PlantInstanceMother.create({
      version: 4
    });

    const copy = original.sowCopyIn(
      {
        id: randomPlantInstanceId(),
        bedId: randomBedId(),
        bedType: 'container'
      },
      today,
      actor,
      now
    );

    expect(copy.instanceStatus).toBe(PlantInstanceLifecycleStatus.ACTIVE);
    expect(copy.sownAt).toEqual(today);
    expect(copy.version).toBe(0);
    expect(copy.metadata.createdBy).toBe(actor);
    expect(copy.metadata.createdAt).toEqual(now);
  });

  it('takes the seed lot and sowing hole it is given, not those of the original', () => {
    const original = PlantInstanceMother.create({
      seedLotId: randomSeedLotId(),
      holeId: randomHoleId()
    });
    const seedLotId = randomSeedLotId();
    const holeId = randomHoleId();

    const copy = original.sowCopyIn(
      { id: randomPlantInstanceId(), bedId: randomBedId(), seedLotId, holeId },
      today,
      actor,
      now
    );

    expect(copy.seedLotId).toBe(seedLotId);
    expect(copy.holeId).toBe(holeId);
  });

  it('has no seed lot nor sowing hole when none is given', () => {
    const original = PlantInstanceMother.create({
      seedLotId: randomSeedLotId(),
      holeId: randomHoleId()
    });

    const copy = original.sowCopyIn(
      { id: randomPlantInstanceId(), bedId: randomBedId() },
      today,
      actor,
      now
    );

    expect(copy.seedLotId).toBeUndefined();
    expect(copy.holeId).toBeUndefined();
  });

  it.each([
    [
      'is confirmed when both the copy asks for it and the original is',
      true,
      true,
      true
    ],
    [
      'is not confirmed when the copy does not ask for it',
      true,
      false,
      undefined
    ],
    ['is not confirmed when the original is not', false, true, undefined]
  ] as const)('%s', (_case, original, asked, expected) => {
    const copy = PlantInstanceMother.create({
      ...(original && { sownHere: true })
    }).sowCopyIn(
      { id: randomPlantInstanceId(), bedId: randomBedId(), sownHere: asked },
      today,
      actor,
      now
    );

    expect(copy.sownHere).toBe(expected);
  });

  it('does not inherit variety, notes, boughtSeedling, germinatedAt, transplants, or removal data', () => {
    const original = PlantInstanceMother.create({
      variety: 'Cherry',
      notes: 'Water daily',
      boughtSeedling: BoughtSeedling.create({
        plantedAt: CalendarDate.parse('2026-04-01', 'plantedAt'),
        sownAtEstimated: false
      }),
      germinatedAt: CalendarDate.parse('2026-03-10', 'germinatedAt')
    });

    const copy = original.sowCopyIn(
      {
        id: randomPlantInstanceId(),
        bedId: randomBedId(),
        bedType: 'container'
      },
      today,
      actor,
      now
    );

    expect(copy.variety).toBeUndefined();
    expect(copy.notes).toBeUndefined();
    expect(copy.boughtSeedling).toBeUndefined();
    expect(copy.germinatedAt).toBeUndefined();
    expect(copy.transplantedAt).toBeUndefined();
    expect(copy.transplants).toEqual([]);
    expect(copy.removedAt).toBeUndefined();
    expect(copy.endReason).toBeUndefined();
    expect(copy.endedAt).toBeUndefined();
  });
});
