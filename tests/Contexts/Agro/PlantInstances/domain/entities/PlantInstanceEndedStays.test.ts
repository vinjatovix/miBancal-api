import {
  type BedId,
  randomBedId
} from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  type EndedStay,
  type PlantInstanceProps
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { Coordinates } from '../../../../../../src/shared/domain/value-objects/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';

const REMOVED_AT = new Date(PlantInstanceMother.DEFAULT_REMOVED_AT);

const readable = (stays: EndedStay[]) =>
  stays.map((stay) => ({
    ...stay,
    enteredAt: stay.enteredAt.toString(),
    lastDay: stay.lastDay.toString(),
    ...(stay.endedAt !== undefined && { endedAt: stay.endedAt.toString() })
  }));

const sownOn = (day: string) => ({ sownAt: PlantInstanceMother.sownOn(day) });

describe('PlantInstance ended stays', () => {
  describe('a crop that never moved', () => {
    it('has no ended stay while it grows in its bed', () => {
      expect(PlantInstanceMother.create().endedStays()).toEqual([]);
    });

    it('ends its stay on the harvest day', () => {
      const bedId = randomBedId();
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.HARVESTED,
        '2026-09-15',
        { bedId, ...sownOn('2026-03-10'), position: new Coordinates(20, 30) }
      );

      expect(readable(crop.endedStays())).toEqual([
        {
          bedId,
          enteredAt: '2026-03-10',
          endedAt: '2026-09-15',
          lastDay: '2026-09-15',
          endReason: CropEndReason.HARVESTED,
          removedAt: REMOVED_AT,
          position: new Coordinates(20, 30)
        }
      ]);
    });

    it('enters its bed on the planting day of a bought seedling', () => {
      const crop = PlantInstanceMother.boughtSeedling(
        { sownAt: '2026-03-01', plantedAt: '2026-04-10' },
        PlantInstanceMother.ending(CropEndReason.DEAD)
      );

      expect(crop.endedStays()[0]?.enteredAt.toString()).toBe('2026-04-10');
    });

    it('leaves the position out of a crop without one', () => {
      const crop = PlantInstanceMother.removedWith(
        CropEndReason.DEAD,
        '2026-09-15',
        { position: undefined }
      );

      expect(crop.endedStays()[0]).not.toHaveProperty('position');
    });

    it('places a crop removed before end reasons existed by its removal day', () => {
      const crop = PlantInstanceMother.legacyRemoved({
        removedAt: new Date('2026-07-01T23:30:00.000Z')
      });

      const [stay] = readable(crop.endedStays());

      expect(stay).not.toHaveProperty('endReason');
      expect(stay).not.toHaveProperty('endedAt');
      expect(stay?.lastDay).toBe('2026-07-01');
    });

    it('places a crop removed by mistake by its removal day without an end day', () => {
      const crop = PlantInstanceMother.removedWith(CropEndReason.MISTAKE);

      const [stay] = readable(crop.endedStays());

      expect(stay?.endReason).toBe(CropEndReason.MISTAKE);
      expect(stay).not.toHaveProperty('endedAt');
      expect(stay?.lastDay).toBe('2026-09-16');
    });
  });

  describe('a transplanted crop', () => {
    const bedA = randomBedId();
    const bedB = randomBedId();
    const movedFromAToB = (
      overrides: Partial<PlantInstanceProps> = {}
    ): PlantInstance =>
      PlantInstanceMother.withTransplants([bedA, bedB], ['2026-04-15'], {
        ...sownOn('2026-03-01'),
        ...overrides
      });

    const stayIn = (bedId: BedId, stays: ReturnType<typeof readable>) =>
      stays.filter((stay) => stay.bedId === bedId);

    it('ends its stay in the bed it left on the transplant day while it grows on', () => {
      expect(readable(movedFromAToB().endedStays())).toEqual([
        {
          bedId: bedA,
          enteredAt: '2026-03-01',
          endedAt: '2026-04-15',
          lastDay: '2026-04-15',
          endReason: 'transplanted'
        }
      ]);
    });

    it('lists both stays once it is harvested in the bed it moved to', () => {
      const crop = movedFromAToB(
        PlantInstanceMother.ending(CropEndReason.HARVESTED, '2026-08-20')
      );

      const stays = readable(crop.endedStays());

      expect(stayIn(bedA, stays)).toEqual([
        {
          bedId: bedA,
          enteredAt: '2026-03-01',
          endedAt: '2026-04-15',
          lastDay: '2026-04-15',
          endReason: 'transplanted'
        }
      ]);
      expect(stayIn(bedB, stays)).toEqual([
        {
          bedId: bedB,
          enteredAt: '2026-04-15',
          endedAt: '2026-08-20',
          lastDay: '2026-08-20',
          endReason: CropEndReason.HARVESTED,
          removedAt: REMOVED_AT,
          position: new Coordinates(50, 50)
        }
      ]);
    });

    it('marks every stay of a crop removed by mistake as a mistake', () => {
      const crop = movedFromAToB(
        PlantInstanceMother.ending(CropEndReason.MISTAKE)
      );

      const stays = readable(crop.endedStays());

      expect(stays.map((stay) => stay.endReason)).toEqual([
        CropEndReason.MISTAKE,
        CropEndReason.MISTAKE
      ]);
      expect(stayIn(bedA, stays)[0]?.endedAt).toBe('2026-04-15');
    });

    it('marks every stay of a crop removed as not_germinated with that reason', () => {
      const crop = movedFromAToB(
        PlantInstanceMother.ending(CropEndReason.NOT_GERMINATED)
      );

      const stays = readable(crop.endedStays());

      expect(stays.map((stay) => stay.endReason)).toEqual([
        CropEndReason.NOT_GERMINATED,
        CropEndReason.NOT_GERMINATED
      ]);
      expect(stayIn(bedB, stays)[0]).not.toHaveProperty('endedAt');
    });

    it('marks every stay of a crop removed as thinned with that reason and end day', () => {
      const crop = movedFromAToB(
        PlantInstanceMother.ending(CropEndReason.THINNED, '2026-05-10')
      );

      const stays = readable(crop.endedStays());

      expect(stays.map((stay) => stay.endReason)).toEqual([
        CropEndReason.THINNED,
        CropEndReason.THINNED
      ]);
      expect(stayIn(bedB, stays)[0]?.endedAt).toBe('2026-05-10');
      expect(stayIn(bedB, stays)[0]?.lastDay).toBe('2026-05-10');
    });

    it('keeps the transplants of a crop that was handed over', () => {
      const crop = PlantInstanceMother.withTransplants(
        [bedA, bedB],
        ['2026-04-01'],
        {
          ...sownOn('2026-03-01'),
          ...PlantInstanceMother.ending(CropEndReason.HANDED_OVER, '2026-05-12')
        }
      );

      expect(
        readable(crop.endedStays()).map(({ bedId, endReason, endedAt }) => [
          bedId,
          endReason,
          endedAt
        ])
      ).toEqual([
        [bedA, 'transplanted', '2026-04-01'],
        [bedB, 'handed_over', '2026-05-12']
      ]);
    });

    it('lists two stays in a bed it left and came back to', () => {
      const crop = PlantInstanceMother.withTransplants(
        [bedA, bedB, bedA],
        ['2026-04-01', '2026-05-01'],
        {
          ...sownOn('2026-03-01'),
          ...PlantInstanceMother.ending(CropEndReason.HARVESTED, '2026-08-20')
        }
      );

      expect(
        readable(crop.endedStays()).map(({ bedId, enteredAt, lastDay }) => [
          bedId,
          enteredAt,
          lastDay
        ])
      ).toEqual([
        [bedA, '2026-03-01', '2026-04-01'],
        [bedB, '2026-04-01', '2026-05-01'],
        [bedA, '2026-05-01', '2026-08-20']
      ]);
    });

    it('does not list a stay superseded on the day it started', () => {
      const wrongBed = randomBedId();
      const crop = PlantInstanceMother.create({
        bedId: bedB,
        ...sownOn('2026-03-01'),
        transplants: [
          TransplantRecordMother.between(bedA, wrongBed, '2026-04-15'),
          TransplantRecordMother.between(wrongBed, bedB, '2026-04-15')
        ]
      });

      expect(crop.endedStays().map((stay) => stay.bedId)).toEqual([bedA]);
    });
  });
});
