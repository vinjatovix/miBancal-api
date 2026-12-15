import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { CalendarDate } from '../../../../../../src/shared/domain/value-objects/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const AT = new Date('2026-12-06T12:00:00.000Z');
const germinatedOn = (day: string): CalendarDate =>
  PlantInstanceMother.germinatedOn(day);

describe('PlantInstance germination day', () => {
  it('sets, corrects and clears the day without touching the growth status', () => {
    const crop = PlantInstanceMother.withGrowthStatus(CropGrowthStatus.SEEDED);

    crop.updateDetails({ germinatedAt: germinatedOn('2026-03-09') }, 'g', AT);
    expect(crop.germinatedAt?.toString()).toBe('2026-03-09');
    expect(crop.toPrimitives().germinatedAt).toBe('2026-03-09');

    crop.updateDetails({ germinatedAt: germinatedOn('2026-03-11') }, 'g', AT);
    expect(crop.germinatedAt?.toString()).toBe('2026-03-11');

    crop.updateDetails({ germinatedAt: null }, 'g', AT);
    expect(crop.germinatedAt).toBeUndefined();
    expect(crop.toPrimitives()).not.toHaveProperty('germinatedAt');
    expect(crop.growthStatus).toBe(CropGrowthStatus.SEEDED);
  });

  it('refuses a day before the sowing', () => {
    const crop = PlantInstanceMother.create();

    const errors = invalidArgumentErrorsOf(() =>
      crop.updateDetails({ germinatedAt: germinatedOn('2026-02-20') }, 'g', AT)
    );

    expect(Object.keys(errors)).toEqual(['germinatedAt']);
  });

  it('refuses a day not yet started anywhere on Earth', () => {
    const crop = PlantInstanceMother.create();

    const errors = invalidArgumentErrorsOf(() =>
      crop.updateDetails({ germinatedAt: germinatedOn('2026-12-08') }, 'g', AT)
    );

    expect(Object.keys(errors)).toEqual(['germinatedAt']);
  });

  it('refuses on the sowing day a correction that passes the germination day', () => {
    const crop = PlantInstanceMother.create({
      germinatedAt: germinatedOn('2026-03-09')
    });

    const errors = invalidArgumentErrorsOf(() =>
      crop.updateDetails(
        { sownAt: PlantInstanceMother.sownOn('2026-03-12') },
        'g',
        AT
      )
    );

    expect(Object.keys(errors)).toEqual(['sownAt']);
  });

  it('refuses on the germination day both days sent in the wrong order', () => {
    const crop = PlantInstanceMother.create();

    const errors = invalidArgumentErrorsOf(() =>
      crop.updateDetails(
        {
          sownAt: PlantInstanceMother.sownOn('2026-03-12'),
          germinatedAt: germinatedOn('2026-03-09')
        },
        'g',
        AT
      )
    );

    expect(Object.keys(errors)).toEqual(['germinatedAt']);
  });

  it('refuses to load a crop that sprouted before it was sown', () => {
    const primitives = {
      ...PlantInstanceMother.create().toPrimitives(),
      germinatedAt: '2026-02-01'
    };

    const errors = invalidArgumentErrorsOf(() =>
      PlantInstance.fromPrimitives(primitives)
    );

    expect(Object.keys(errors)).toEqual(['germinatedAt']);
  });

  it('cannot be recorded on a removed crop', () => {
    const crop = PlantInstanceMother.removedWith(CropEndReason.THINNED);

    expect(() =>
      crop.updateDetails({ germinatedAt: germinatedOn('2026-03-09') }, 'g', AT)
    ).toThrow(DomainConflictException);
  });
});
