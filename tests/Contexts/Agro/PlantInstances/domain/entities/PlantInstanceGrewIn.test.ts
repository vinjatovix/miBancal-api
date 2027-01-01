import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const WORK_DAY = '2026-05-10';
const bedA = randomBedId();
const bedB = randomBedId();

describe('whether a crop counts as growing', () => {
  it('holds for a growing crop', () => {
    expect(PlantInstanceMother.create().countsAsGrowing()).toBe(true);
  });

  it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
    'does not hold for a crop that stands in its bed already %s',
    (growthStatus) => {
      const crop = PlantInstanceMother.withGrowthStatus(growthStatus);

      expect(crop.countsAsGrowing()).toBe(false);
    }
  );

  it.each([
    [CropEndReason.MISTAKE, false],
    [CropEndReason.NOT_GERMINATED, false],
    [CropEndReason.HARVESTED, true],
    [CropEndReason.DEAD, true],
    [CropEndReason.THINNED, true],
    [CropEndReason.HANDED_OVER, true]
  ])(
    'for a crop removed as %s is %s, although it no longer lives',
    (reason, expected) => {
      const crop = PlantInstanceMother.removedWith(reason);

      expect(crop.countsAsGrowing()).toBe(expected);
      expect(crop.isLiving()).toBe(false);
    }
  );
});

describe('whether a crop was removed before an instant', () => {
  const REMOVED_AT = new Date(PlantInstanceMother.DEFAULT_REMOVED_AT);
  const justAfter = new Date(REMOVED_AT.getTime() + 1);

  it.each(Object.values(CropEndReason))(
    'holds only after the removal as %s',
    (reason) => {
      const crop = PlantInstanceMother.removedWith(reason);

      expect(crop.wasRemovedBefore(justAfter)).toBe(true);
      expect(crop.wasRemovedBefore(REMOVED_AT)).toBe(false);
      expect(crop.wasRemovedBefore(new Date(REMOVED_AT.getTime() - 1))).toBe(
        false
      );
    }
  );

  it('does not hold for a crop that was not removed or that moved', () => {
    const moved = PlantInstanceMother.withTransplants([bedA, bedB], [WORK_DAY]);

    for (const crop of [PlantInstanceMother.create(), moved]) {
      expect(crop.wasRemovedBefore(justAfter)).toBe(false);
    }
  });
});
