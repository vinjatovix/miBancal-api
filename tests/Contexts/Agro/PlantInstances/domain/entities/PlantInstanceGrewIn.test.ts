import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const day = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

const WORK_DAY = '2026-05-10';
const bedA = randomBedId();
const bedB = randomBedId();

describe('whether a crop grew in a bed on a day', () => {
  it('holds for an active crop in its bed and for no other bed', () => {
    const crop = PlantInstanceMother.create({ bedId: bedA });

    expect(crop.grewIn(bedA, day(WORK_DAY))).toBe(true);
    expect(crop.grewIn(bedB, day(WORK_DAY))).toBe(false);
  });

  it('does not hold before the crop entered the bed', () => {
    const crop = PlantInstanceMother.create({ bedId: bedA });

    expect(crop.grewIn(bedA, day('2026-02-28'))).toBe(false);
  });

  it.each([
    ['before', '2026-05-09', bedB],
    ['on', WORK_DAY, bedB],
    ['after', '2026-05-11', bedA]
  ])(
    'follows a crop that moved %s the day, with the day of the move counting in the destination',
    (_when, movedOn, expectedBed) => {
      const crop = PlantInstanceMother.withTransplants([bedA, bedB], [movedOn]);

      expect(
        [bedA, bedB].filter((bedId) => crop.grewIn(bedId, day(WORK_DAY)))
      ).toEqual([expectedBed]);
    }
  );

  it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
    'does not hold for a crop that still stands in the bed but is already %s',
    (growthStatus) => {
      const crop = PlantInstanceMother.withGrowthStatus(growthStatus, {
        bedId: bedA
      });

      expect(crop.grewIn(bedA, day(WORK_DAY))).toBe(false);
    }
  );

  it.each([CropEndReason.MISTAKE, CropEndReason.NOT_GERMINATED])(
    'does not hold for a crop removed later as %s',
    (reason) => {
      const crop = PlantInstanceMother.removedWith(reason, undefined, {
        bedId: bedA
      });

      expect(crop.bedOn(day(WORK_DAY))).toBe(bedA);
      expect(crop.grewIn(bedA, day(WORK_DAY))).toBe(false);
    }
  );

  it.each([
    CropEndReason.HARVESTED,
    CropEndReason.DEAD,
    CropEndReason.THINNED,
    CropEndReason.HANDED_OVER
  ])('holds for a crop removed later as %s', (reason) => {
    const crop = PlantInstanceMother.removedWith(reason, undefined, {
      bedId: bedA
    });

    expect(crop.grewIn(bedA, day(WORK_DAY))).toBe(true);
  });
});
