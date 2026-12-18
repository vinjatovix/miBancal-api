import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { CropEndReason } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';

const day = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

const bedA = randomBedId();
const bedB = randomBedId();
const bedC = randomBedId();

describe('the bed of a crop on a day', () => {
  it('is none before the crop is sown and its first bed from then on', () => {
    const crop = PlantInstanceMother.create({
      bedId: bedA,
      sownAt: PlantInstanceMother.sownOn('2026-04-01')
    });

    expect(crop.bedOn(day('2026-03-31'))).toBeUndefined();
    expect(crop.bedOn(day('2026-04-01'))).toBe(bedA);
    expect(crop.bedOn(day('2026-08-01'))).toBe(bedA);
  });

  it('starts on the planting day of a bought seedling', () => {
    const crop = PlantInstanceMother.boughtSeedling(
      { sownAt: '2026-03-01', plantedAt: '2026-04-10' },
      { bedId: bedA }
    );

    expect(crop.bedOn(day('2026-04-09'))).toBeUndefined();
    expect(crop.bedOn(day('2026-04-10'))).toBe(bedA);
  });

  it('follows the moves of the crop, each from its own day', () => {
    const crop = PlantInstanceMother.withTransplants(
      [bedA, bedB, bedC],
      ['2026-05-10', '2026-06-20']
    );

    expect(crop.bedOn(day('2026-05-09'))).toBe(bedA);
    expect(crop.bedOn(day('2026-05-10'))).toBe(bedB);
    expect(crop.bedOn(day('2026-06-19'))).toBe(bedB);
    expect(crop.bedOn(day('2026-06-20'))).toBe(bedC);
  });

  it('is the last one when two moves share a day', () => {
    const crop = PlantInstanceMother.withTransplants(
      [bedA, bedB, bedC],
      ['2026-05-10', '2026-05-10']
    );

    expect(crop.bedOn(day('2026-05-10'))).toBe(bedC);
  });

  it('is the last one on the day the crop ended, and none after it', () => {
    const crop = PlantInstanceMother.removedWith(
      CropEndReason.HARVESTED,
      '2026-07-20',
      { bedId: bedA }
    );

    expect(crop.bedOn(day('2026-07-20'))).toBe(bedA);
    expect(crop.bedOn(day('2026-07-21'))).toBeUndefined();
  });

  it('reaches the local day of a gardener ahead of UTC when a removal gives no end day', () => {
    const crop = PlantInstanceMother.removedWith(
      CropEndReason.MISTAKE,
      undefined,
      { bedId: bedA, removedAt: new Date('2026-07-20T22:30:00.000Z') }
    );

    expect(crop.bedOn(day('2026-07-21'))).toBe(bedA);
    expect(crop.bedOn(day('2026-07-22'))).toBeUndefined();
  });
});

describe('a recorded move of a crop', () => {
  const crop = PlantInstanceMother.create({
    bedId: bedC,
    transplants: [
      TransplantRecordMother.between(bedA, bedB, '2026-05-10'),
      TransplantRecordMother.between(bedB, bedC, '2026-05-10')
    ]
  });

  it('is found, also when another move followed on the same day', () => {
    const on = day('2026-05-10');

    expect(crop.hasMoved({ on, fromBedId: bedA, toBedId: bedB })).toBe(true);
    expect(crop.hasMoved({ on, fromBedId: bedB, toBedId: bedC })).toBe(true);
  });

  it.each([
    ['day', { on: day('2026-05-11'), fromBedId: bedA, toBedId: bedB }],
    ['origin', { on: day('2026-05-10'), fromBedId: bedC, toBedId: bedB }],
    ['destination', { on: day('2026-05-10'), fromBedId: bedA, toBedId: bedC }]
  ])('is not found with another %s', (_label, move) => {
    expect(crop.hasMoved(move)).toBe(false);
  });

  it('is not found for a crop that never moved', () => {
    expect(
      PlantInstanceMother.create({ bedId: bedB }).hasMoved({
        on: day('2026-05-10'),
        fromBedId: bedA,
        toBedId: bedB
      })
    ).toBe(false);
  });
});
