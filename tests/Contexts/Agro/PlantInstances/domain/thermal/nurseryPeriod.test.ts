import { randomUUID } from 'node:crypto';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { nurseryPeriodOf } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';

describe('nurseryPeriodOf', () => {
  it('has no nursery period for a crop sown in place', () => {
    expect(nurseryPeriodOf(PlantInstanceMother.create())).toBeUndefined();
  });

  it('has no nursery period for a seedling sown and planted the same day', () => {
    const crop = PlantInstanceMother.boughtSeedling({
      plantedAt: '2026-05-10',
      sownAt: '2026-05-10'
    });

    expect(nurseryPeriodOf(crop)).toBeUndefined();
  });

  it('runs from the sowing day until the planting day in the first bed', () => {
    const crop = PlantInstanceMother.boughtSeedling({
      plantedAt: '2026-05-10',
      sownAt: '2026-03-25'
    });

    const nursery = nurseryPeriodOf(crop);

    expect(nursery?.from.toString()).toBe('2026-03-25');
    expect(nursery?.until.toString()).toBe('2026-05-10');
    expect(nursery?.residence.bedId).toBe(crop.bedId);
  });

  it('uses the target bed of a move on the planting day', () => {
    const tray = randomBedId();
    const garden = randomBedId();
    const gardenSite = randomUUID();
    const crop = PlantInstanceMother.boughtSeedling(
      { plantedAt: '2026-05-10', sownAt: '2026-03-25' },
      {
        bedId: garden,
        transplants: [
          TransplantRecordMother.between(tray, garden, '2026-05-10', {
            withoutLocations: true,
            toLocationId: gardenSite
          })
        ]
      }
    );

    expect(nurseryPeriodOf(crop)?.residence).toMatchObject({
      bedId: garden,
      locationId: gardenSite
    });
  });
});
