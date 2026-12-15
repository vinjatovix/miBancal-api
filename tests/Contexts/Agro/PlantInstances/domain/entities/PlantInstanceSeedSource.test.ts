import { randomUUID } from 'node:crypto';

import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { createHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { BoughtSeedling } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { random } from '../../../../shared/fixtures/random.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const AT = new Date('2026-12-06T12:00:00.000Z');

const boughtSeedling = (): BoughtSeedling =>
  BoughtSeedling.fromPrimitives({ plantedAt: '2026-04-10' });

describe('PlantInstance seed source', () => {
  it('keeps the lot and the hole it was sown from in its primitives', () => {
    const crop = PlantInstanceMother.sownFromLot();

    expect(crop.toPrimitives()).toMatchObject({
      seedLotId: crop.seedLotId,
      holeId: crop.holeId
    });
  });

  it('leaves both keys out of a crop sown without them', () => {
    const primitives = PlantInstanceMother.create().toPrimitives();

    expect(primitives).not.toHaveProperty('seedLotId');
    expect(primitives).not.toHaveProperty('holeId');
  });

  it('loads back the same lot and hole from its primitives', () => {
    const crop = PlantInstanceMother.sownFromLot();

    expect(
      PlantInstance.fromPrimitives(crop.toPrimitives()).toPrimitives()
    ).toEqual(crop.toPrimitives());
  });

  it.each([
    ['seedLotId', { seedLotId: randomSeedLotId() }],
    ['holeId', { holeId: createHoleId(random.uuid()) }]
  ])('refuses %s on a bought seedling', (field, source) => {
    const errors = invalidArgumentErrorsOf(() =>
      PlantInstanceMother.create({
        boughtSeedling: boughtSeedling(),
        sownAt: CalendarDate.parse('2026-03-01', 'sownAt'),
        ...source
      })
    );

    expect(Object.keys(errors)).toEqual([field]);
  });

  it.each([
    ['seedLotId', 'a lot', { holeId: undefined }],
    ['holeId', 'a hole', { seedLotId: undefined }]
  ])(
    'refuses on %s to turn a crop sown in %s into a bought seedling',
    (field, _source, overrides) => {
      const crop = PlantInstanceMother.sownFromLot(overrides);

      const errors = invalidArgumentErrorsOf(() =>
        crop.updateDetails({ boughtSeedling: boughtSeedling() }, 'gardener', AT)
      );

      expect(Object.keys(errors)).toEqual([field]);
    }
  );

  it('refuses a lot on a bought seedling', () => {
    const crop = PlantInstanceMother.create({
      boughtSeedling: boughtSeedling()
    });

    const errors = invalidArgumentErrorsOf(() =>
      crop.updateDetails({ seedLotId: randomSeedLotId() }, 'gardener', AT)
    );

    expect(Object.keys(errors)).toEqual(['seedLotId']);
  });

  it('corrects the lot and then clears it with null, keeping the hole', () => {
    const crop = PlantInstanceMother.sownFromLot();
    const holeId = crop.holeId;
    const seedLotId = randomSeedLotId();

    crop.updateDetails({ seedLotId }, 'gardener', AT);
    expect(crop.seedLotId).toBe(seedLotId);

    crop.updateDetails({ seedLotId: null }, 'gardener', AT);
    expect(crop.seedLotId).toBeUndefined();
    expect(crop.holeId).toBe(holeId);
  });

  it('keeps the lot and the hole when transplanted', () => {
    const crop = PlantInstanceMother.sownFromLot();
    const { seedLotId, holeId } = crop;

    crop.transplantTo(
      {
        from: { bedId: crop.bedId, locationId: randomUUID() },
        to: { bedId: randomBedId(), locationId: randomUUID() },
        position: new Coordinates(20, 30),
        on: CalendarDate.parse('2026-04-01', 'transplantedAt')
      },
      'gardener',
      AT
    );

    expect(crop.seedLotId).toBe(seedLotId);
    expect(crop.holeId).toBe(holeId);
  });
});
