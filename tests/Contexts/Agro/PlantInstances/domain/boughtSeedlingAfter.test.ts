import { boughtSeedlingAfter } from '../../../../../src/Contexts/Agro/PlantInstances/domain/boughtSeedlingAfter.js';
import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../../src/shared/domain/value-objects/index.js';
import { domainErrorFields } from '../../../../shared/domain/errors/domainErrorFields.js';
import { PlantInstanceMother } from './mothers/PlantInstanceMother.js';

const day = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'boughtSeedling.plantedAt');

describe('boughtSeedlingAfter', () => {
  const estimated = PlantInstanceMother.seedlingRecord('2026-05-10', true);

  it('keeps the current record when no change is sent', () => {
    expect(boughtSeedlingAfter(undefined, estimated)).toBe(estimated);
  });

  it('keeps a crop sown in place when no change is sent', () => {
    expect(boughtSeedlingAfter(undefined, undefined)).toBeUndefined();
  });

  it('clears the record of a bought seedling', () => {
    expect(boughtSeedlingAfter(null, estimated)).toBeUndefined();
  });

  it('leaves a crop sown in place without a record when cleared', () => {
    expect(boughtSeedlingAfter(null, undefined)).toBeUndefined();
  });

  it.each([{}, { sownAtEstimated: true }, { nursery: 'Vivero del barrio' }])(
    'refuses to convert a crop sown in place with %o on the planting day',
    (change) => {
      expect(() => boughtSeedlingAfter(change, undefined)).toThrow(
        InvalidArgumentException
      );
      expect(
        domainErrorFields(() => boughtSeedlingAfter(change, undefined))
      ).toEqual(['boughtSeedling.plantedAt']);
    }
  );

  it('converts a crop sown in place with a recorded sowing day by default', () => {
    const record = boughtSeedlingAfter(
      { plantedAt: day('2026-05-10') },
      undefined
    );

    expect(record?.toPrimitives()).toEqual({ plantedAt: '2026-05-10' });
  });

  it('converts a crop sown in place with an estimated sowing day', () => {
    const record = boughtSeedlingAfter(
      { plantedAt: day('2026-05-10'), sownAtEstimated: true },
      undefined
    );

    expect(record?.toPrimitives()).toEqual({
      plantedAt: '2026-05-10',
      sownAtEstimated: true
    });
  });

  it('resets only the estimated flag of a bought seedling', () => {
    expect(
      boughtSeedlingAfter({ sownAtEstimated: false }, estimated)?.toPrimitives()
    ).toEqual({ plantedAt: '2026-05-10' });
  });

  it('corrects only the planting day of a bought seedling', () => {
    expect(
      boughtSeedlingAfter(
        { plantedAt: day('2026-05-12') },
        estimated
      )?.toPrimitives()
    ).toEqual({ plantedAt: '2026-05-12', sownAtEstimated: true });
  });

  it('keeps both fields of a bought seedling for an empty change', () => {
    expect(boughtSeedlingAfter({}, estimated)?.toPrimitives()).toEqual({
      plantedAt: '2026-05-10',
      sownAtEstimated: true
    });
  });

  describe('with a nursery name', () => {
    const named = PlantInstanceMother.seedlingRecord(
      '2026-05-10',
      false,
      'Vivero del barrio'
    );

    it('keeps the name when only the planting day changes', () => {
      expect(
        boughtSeedlingAfter(
          { plantedAt: day('2026-05-12') },
          named
        )?.toPrimitives()
      ).toEqual({ plantedAt: '2026-05-12', nursery: 'Vivero del barrio' });
    });

    it('removes only the name when it is cleared', () => {
      const primitives = boughtSeedlingAfter(
        { nursery: null },
        named
      )?.toPrimitives();

      expect(primitives).toEqual({ plantedAt: '2026-05-10' });
      expect(primitives).not.toHaveProperty('nursery');
    });

    it('replaces the name with another one', () => {
      expect(
        boughtSeedlingAfter({ nursery: 'Semillas Ana' }, named)?.toPrimitives()
      ).toEqual({ plantedAt: '2026-05-10', nursery: 'Semillas Ana' });
    });

    it('removes the name together with the record', () => {
      expect(boughtSeedlingAfter(null, named)).toBeUndefined();
    });

    it('converts a crop sown in place with its planting day and name', () => {
      expect(
        boughtSeedlingAfter(
          { plantedAt: day('2026-05-10'), nursery: 'Vivero del barrio' },
          undefined
        )?.toPrimitives()
      ).toEqual({ plantedAt: '2026-05-10', nursery: 'Vivero del barrio' });
    });

    it('converts a crop sown in place without a name when it is sent cleared', () => {
      expect(
        boughtSeedlingAfter(
          { plantedAt: day('2026-05-10'), nursery: null },
          undefined
        )?.toPrimitives()
      ).not.toHaveProperty('nursery');
    });
  });
});
