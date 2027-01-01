import { cropStartChangesOf } from '../../../../../../src/Contexts/Agro/PlantInstances/application/services/cropStartChangesOf.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceDetailChanges } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

const AT = new Date('2026-12-08T11:00:00.000Z');
const YESTERDAY = '2026-12-07';
const LATEST_DAY_ON_EARTH = '2026-12-09';
const DAY_AFTER = '2026-12-10';
const SOWN = '2026-11-01';

const bought = (plantedAt: string): PlantInstance =>
  PlantInstanceMother.boughtSeedling({ plantedAt, sownAt: SOWN });

const sown = (): PlantInstance =>
  PlantInstanceMother.sownHere({ sownAt: PlantInstanceMother.sownOn(SOWN) });

const afterUpdate = (
  crop: PlantInstance,
  changes: PlantInstanceDetailChanges
) => {
  const startBefore = crop.start;
  crop.updateDetails(changes, 'gardener', AT);

  return cropStartChangesOf(
    [
      {
        crop,
        startBefore,
        savesSeedling: changes.boughtSeedling !== undefined
      }
    ],
    AT
  );
};

const plantedOn = (day: string) => ({
  boughtSeedling: {
    plantedAt: PlantInstanceMother.seedlingRecord(day).plantedAt
  }
});

describe('cropStartChangesOf', () => {
  it('tells the planting of a day that has started somewhere on Earth', () => {
    const crop = bought(LATEST_DAY_ON_EARTH);

    expect(cropStartChangesOf([{ crop }], AT)).toEqual([
      {
        cropId: crop.id,
        plantId: crop.plantId,
        before: undefined,
        after: crop.start
      }
    ]);
  });

  it('tells nothing of a planting planned for a later day', () => {
    expect(cropStartChangesOf([{ crop: bought(DAY_AFTER) }], AT)).toEqual([]);
  });

  it.each([
    ['the same day', plantedOn(YESTERDAY)],
    ['an empty record', { boughtSeedling: {} }]
  ])('tells a started planting again when %s is saved', (_case, changes) => {
    const crop = bought(YESTERDAY);
    const { start } = crop;

    expect(afterUpdate(crop, changes)).toEqual([
      {
        cropId: crop.id,
        plantId: crop.plantId,
        before: start,
        after: start
      }
    ]);
  });

  it('tells nothing of a started planting whose notes change', () => {
    expect(
      afterUpdate(bought(YESTERDAY), { notes: 'Watered by hand' })
    ).toEqual([]);
  });

  it('tells nothing of a confirmed sowing that is saved again', () => {
    expect(afterUpdate(sown(), { sownHere: true })).toEqual([]);
  });

  it('tells that a planting put off to a later day has no start', () => {
    const crop = bought(YESTERDAY);
    const { start } = crop;

    expect(afterUpdate(crop, plantedOn(DAY_AFTER))).toMatchObject([
      { before: start, after: undefined }
    ]);
  });

  it.each([
    ['its notes change', { notes: 'Order them on Friday' }],
    ['its record is saved again', { boughtSeedling: {} }]
  ])('tells nothing of a planned planting when %s', (_case, changes) => {
    expect(afterUpdate(bought(DAY_AFTER), changes)).toEqual([]);
  });

  it('tells a change for each crop from sown to bought, and back', () => {
    const crop = sown();
    const sowing = crop.start;

    const toBought = afterUpdate(crop, plantedOn(YESTERDAY));
    const planting = crop.start;
    const toSown = afterUpdate(crop, { boughtSeedling: null, sownHere: true });

    expect(planting?.type).toBe('seedlingPlanting');
    expect(toBought).toMatchObject([{ before: sowing, after: planting }]);
    expect(toSown).toMatchObject([{ before: planting, after: sowing }]);
  });
});
