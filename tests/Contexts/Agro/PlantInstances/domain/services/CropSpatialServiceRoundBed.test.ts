import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { OutlineMother } from '../../../Beds/domain/mothers/OutlineMother.js';

const conflictOf = (run: () => void): DomainConflictException => {
  try {
    run();
  } catch (error) {
    if (error instanceof DomainConflictException) return error;
  }
  throw new TypeError('A conflict was expected');
};

describe('CropSpatialService in a round bed', () => {
  const service = new CropSpatialService();
  const bed = OutlineMother.circle(100);
  const crop = (x: number, y: number) => ({
    position: { x, y },
    vitalRadiusCm: 5
  });
  const place = (x: number, y: number): void =>
    service.validatePlacement({
      bed,
      proposed: crop(x, y),
      existingCrops: [],
      rule: 'spacing'
    });

  it.each([
    ['the center', 50, 50],
    ['a point near the edge', 95, 50],
    ['the edge of the circle', 100, 50],
    ['the edge at the top', 50, 0]
  ])('accepts a crop at %s', (_label, x, y) => {
    expect(() => place(x, y)).not.toThrow();
  });

  it('accepts a crop on the edge computed with floating point', () => {
    const onEdge = 50 + 50 * Math.SQRT1_2;

    expect(() => place(onEdge, 50 + 50 * Math.SQRT1_2)).not.toThrow();
  });

  it.each([
    ['the corner of the bounding square', 5, 5],
    ['the opposite corner', 100, 100],
    ['a point just beyond the edge', 100.5, 50]
  ])('refuses a crop at %s as outside the bed', (_label, x, y) => {
    const conflict = conflictOf(() => place(x, y));

    expect(conflict.errors).toMatchObject({
      conflictType: 'bounds',
      coordinates: `(${x}, ${y})`,
      bedBounds: '100x100'
    });
  });

  it('names the crop that is being moved when it is refused', () => {
    const conflict = conflictOf(() =>
      service.validatePlacement({
        bed,
        proposed: crop(5, 5),
        existingCrops: [],
        excludeCropId: 'crop-1',
        rule: 'spacing'
      })
    );

    expect(conflict.errors).toMatchObject({ cropId: 'crop-1' });
  });

  it('refuses the item of a batch in the corner and says which one', () => {
    const conflict = conflictOf(() =>
      service.validateBatchPlacement({
        bed,
        items: [
          { itemIndex: 0, ...crop(50, 50) },
          { itemIndex: 1, ...crop(5, 5) }
        ],
        existingCrops: [],
        rule: 'spacing'
      })
    );

    expect(conflict.errors).toMatchObject({
      conflictType: 'bounds',
      itemIndex: '1'
    });
  });

  it('refuses a crop moved into the corner in a batch movement', () => {
    const conflict = conflictOf(() =>
      service.validateBatchMovement({
        bed,
        items: [{ itemIndex: 0, id: 'crop-1', ...crop(95, 95) }],
        existingCrops: [],
        excludeCropIds: ['crop-1'],
        rule: 'spacing'
      })
    );

    expect(conflict.errors).toMatchObject({
      conflictType: 'bounds',
      cropId: 'crop-1'
    });
  });

  it('keeps one crop per position in a round seedbed', () => {
    const conflict = conflictOf(() =>
      service.validatePlacement({
        bed,
        proposed: crop(50, 50),
        existingCrops: [{ id: 'crop-1', ...crop(50, 50) }],
        rule: 'onePerPosition'
      })
    );

    expect(conflict.message).toContain('takes the position');
  });

  describe('assertCropsInside', () => {
    it('accepts crops that all lie inside the shape', () => {
      expect(() =>
        service.assertCropsInside({
          bed,
          crops: [
            { id: 'a', ...crop(50, 50) },
            { id: 'b', ...crop(100, 50) },
            { id: 'c' }
          ]
        })
      ).not.toThrow();
    });

    it('refuses the first crop outside the shape and names it', () => {
      const conflict = conflictOf(() =>
        service.assertCropsInside({
          bed,
          crops: [
            { id: 'a', ...crop(50, 50) },
            { id: 'b', ...crop(2, 2) },
            { id: 'c', ...crop(1, 1) }
          ]
        })
      );

      expect(conflict.errors).toMatchObject({
        conflictType: 'bounds',
        cropId: 'b',
        coordinates: '(2, 2)',
        bedBounds: '100x100'
      });
    });
  });
});
