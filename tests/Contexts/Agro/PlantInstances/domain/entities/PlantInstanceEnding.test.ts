import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus,
  type PlantInstancePrimitives
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { InvalidArgumentException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';

const REMOVED_AT = '2026-09-16T08:00:00.000Z';

const storedCrop = (
  overrides: Partial<PlantInstancePrimitives>
): PlantInstancePrimitives => ({
  ...PlantInstanceMother.create({
    sownAt: PlantInstanceMother.sownOn('2026-03-10')
  }).toPrimitives(),
  ...overrides
});

const removedCrop = (
  overrides: Partial<PlantInstancePrimitives>
): PlantInstancePrimitives =>
  storedCrop({
    instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
    removedAt: REMOVED_AT,
    ...overrides
  });

describe('PlantInstance ending invariants', () => {
  it.each([
    [
      'an end reason on a crop still in its bed',
      storedCrop({ endReason: CropEndReason.MISTAKE })
    ],
    [
      'a harvest without an end day',
      removedCrop({
        endReason: CropEndReason.HARVESTED,
        growthStatus: CropGrowthStatus.HARVESTED
      })
    ],
    [
      'a death without an end day',
      removedCrop({
        endReason: CropEndReason.DEAD,
        growthStatus: CropGrowthStatus.DEAD
      })
    ],
    [
      'a harvest whose growth status is not harvested',
      removedCrop({
        endReason: CropEndReason.HARVESTED,
        endedAt: '2026-09-15',
        growthStatus: CropGrowthStatus.GROWING
      })
    ],
    [
      'a death whose growth status is harvested',
      removedCrop({
        endReason: CropEndReason.DEAD,
        endedAt: '2026-09-15',
        growthStatus: CropGrowthStatus.HARVESTED
      })
    ],
    [
      'a mistake with an end day',
      removedCrop({ endReason: CropEndReason.MISTAKE, endedAt: '2026-09-15' })
    ],
    [
      'a not_germinated with an end day',
      removedCrop({
        endReason: CropEndReason.NOT_GERMINATED,
        endedAt: '2026-09-15'
      })
    ],
    [
      'a handover without a day',
      removedCrop({ endReason: CropEndReason.HANDED_OVER })
    ],
    [
      'a handover of a harvested crop',
      removedCrop({
        endReason: CropEndReason.HANDED_OVER,
        endedAt: '2026-09-15',
        growthStatus: CropGrowthStatus.HARVESTED
      })
    ],
    ['an end day without an end reason', removedCrop({ endedAt: '2026-09-15' })]
  ])('refuses to load %s', (_case, primitives) => {
    expect(() => PlantInstance.fromPrimitives(primitives)).toThrow(
      InvalidArgumentException
    );
  });

  it('loads a crop removed before end reasons existed', () => {
    const crop = PlantInstance.fromPrimitives(removedCrop({}));

    expect(crop.endReason).toBeUndefined();
    expect(crop.endedAt).toBeUndefined();
  });

  it('loads a crop removed by mistake keeping its living growth status', () => {
    const crop = PlantInstance.fromPrimitives(
      removedCrop({
        endReason: CropEndReason.MISTAKE,
        growthStatus: CropGrowthStatus.GROWING
      })
    );

    expect(crop.endReason).toBe(CropEndReason.MISTAKE);
    expect(crop.growthStatus).toBe(CropGrowthStatus.GROWING);
  });

  it('loads a stored thinned crop without endedAt keeping its growth status', () => {
    const crop = PlantInstance.fromPrimitives(
      removedCrop({
        endReason: CropEndReason.THINNED,
        growthStatus: CropGrowthStatus.GROWING
      })
    );

    expect(crop.endReason).toBe(CropEndReason.THINNED);
    expect(crop.endedAt).toBeUndefined();
    expect(crop.growthStatus).toBe(CropGrowthStatus.GROWING);
  });

  it('loads a thinned crop with endedAt keeping its growth status', () => {
    const crop = PlantInstance.fromPrimitives(
      removedCrop({
        endReason: CropEndReason.THINNED,
        endedAt: '2026-09-15',
        growthStatus: CropGrowthStatus.GROWING
      })
    );

    expect(crop.endReason).toBe(CropEndReason.THINNED);
    expect(crop.endedAt?.toString()).toBe('2026-09-15');
    expect(crop.growthStatus).toBe(CropGrowthStatus.GROWING);
  });

  it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
    'loads again a crop that was already %s when it was thinned',
    (growthStatus) => {
      const crop = PlantInstanceMother.withGrowthStatus(growthStatus);
      crop.markAsRemoved(
        { reason: CropEndReason.THINNED },
        'test-user',
        new Date('2026-09-15T08:00:00.000Z')
      );

      const loaded = PlantInstance.fromPrimitives(crop.toPrimitives());

      expect(loaded.endReason).toBe(CropEndReason.THINNED);
      expect(loaded.growthStatus).toBe(growthStatus);
    }
  );

  it('loads a harvested crop with its end day', () => {
    const crop = PlantInstance.fromPrimitives(
      removedCrop({
        endReason: CropEndReason.HARVESTED,
        endedAt: '2026-09-15',
        growthStatus: CropGrowthStatus.HARVESTED
      })
    );

    expect(crop.endReason).toBe(CropEndReason.HARVESTED);
    expect(crop.endedAt?.toString()).toBe('2026-09-15');
  });
});
