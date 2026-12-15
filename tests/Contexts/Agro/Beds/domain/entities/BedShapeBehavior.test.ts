import { bedDomainMapper } from '../../../../../../src/Contexts/Agro/Beds/mappers/bedDomainMapper.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { FigureMother } from '../../../shared/domain/spatial/FigureMother.js';
import { BedFactory } from '../mothers/BedFactory.js';

const WHEN = new Date('2026-12-11T10:00:00.000Z');

describe('Bed shape', () => {
  describe('construction', () => {
    it('refuses a circle whose width and height differ naming the shape', () => {
      const errors = invalidArgumentErrorsOf(() =>
        BedFactory.circle(40, { height: PositiveNumber.create(50) })
      );

      expect(Object.keys(errors)).toEqual(['shape']);
    });

    it('accepts a rectangle of any size and a circle with equal sides', () => {
      expect(BedFactory.create().shape).toEqual({ kind: 'rectangle' });
      expect(BedFactory.circle(40).shape).toEqual({ kind: 'circle' });
    });
  });

  describe('geometry', () => {
    it('exposes the circle that fills its bounding square', () => {
      const bed = BedFactory.circle(40);

      expect(bed.outline.figure).toEqual(
        FigureMother.circle({ x: 20, y: 20 }, 20)
      );
    });

    it('exposes where a circle lies on the canvas', () => {
      const bed = BedFactory.circle(40);

      expect(bed.footprintAt({ x: 10, y: 20 }, 0)).toEqual(
        FigureMother.circle({ x: 30, y: 40 }, 20)
      );
    });
  });

  describe('reshape', () => {
    it('turns a square rectangle into a circle and back', () => {
      const bed = BedFactory.create({
        width: PositiveNumber.create(60),
        height: PositiveNumber.create(60)
      });

      bed.reshape({ shape: { kind: 'circle' } }, 'grower', WHEN);
      expect(bed.shape).toEqual({ kind: 'circle' });

      bed.reshape({ shape: { kind: 'rectangle' } }, 'grower', WHEN);
      expect(bed.shape).toEqual({ kind: 'rectangle' });
    });

    it('changes shape and size together without passing through an invalid state', () => {
      const bed = BedFactory.create({
        width: PositiveNumber.create(60),
        height: PositiveNumber.create(40)
      });

      bed.reshape(
        { shape: { kind: 'circle' }, width: 40, height: 40 },
        'grower',
        WHEN
      );

      expect(bed.shape).toEqual({ kind: 'circle' });
      expect(bed.width.value).toBe(40);
      expect(bed.height.value).toBe(40);
    });

    it('refuses a circle with unequal sides and leaves the bed unchanged', () => {
      const bed = BedFactory.create({
        width: PositiveNumber.create(60),
        height: PositiveNumber.create(40)
      });
      const before = bedDomainMapper.toPrimitives(bed);

      const errors = invalidArgumentErrorsOf(() =>
        bed.reshape({ shape: { kind: 'circle' } }, 'grower', WHEN)
      );

      expect(Object.keys(errors)).toEqual(['shape']);
      expect(bedDomainMapper.toPrimitives(bed)).toEqual(before);
    });

    it('refuses resizing a circle to unequal sides', () => {
      const bed = BedFactory.circle(40);

      const errors = invalidArgumentErrorsOf(() =>
        bed.reshape({ width: 50 }, 'grower', WHEN)
      );

      expect(Object.keys(errors)).toEqual(['shape']);
      expect(bed.width.value).toBe(40);
    });

    it('does nothing when the shape and size are the ones it already has', () => {
      const bed = BedFactory.circle(40);
      const before = bedDomainMapper.toPrimitives(bed);

      bed.reshape(
        { shape: { kind: 'circle' }, width: 40, height: 40 },
        'someone-else',
        WHEN
      );

      expect(bedDomainMapper.toPrimitives(bed)).toEqual(before);
    });

    it('sets a placed bed to no rotation and restores its orientation when it becomes a circle', () => {
      const bed = BedFactory.create({
        width: PositiveNumber.create(60),
        height: PositiveNumber.create(60)
      });
      bed.place({ x: 10, y: 10 }, 90, 45, 'grower', WHEN);

      bed.reshape({ shape: { kind: 'circle' } }, 'grower', WHEN);

      expect(bed.rotation).toBe(0);
      expect(bed.netOrientation).toBe(45);
    });

    it('keeps the orientation within a full turn when the rotation is larger than it', () => {
      const bed = BedFactory.create({
        width: PositiveNumber.create(60),
        height: PositiveNumber.create(60)
      });
      bed.place({ x: 10, y: 10 }, 300, 100, 'grower', WHEN);

      bed.reshape({ shape: { kind: 'circle' } }, 'grower', WHEN);

      expect(bed.netOrientation).toBe(100);
    });

    it('takes a placed bed without a stored orientation as facing its own rotation', () => {
      const bed = BedFactory.create({
        width: PositiveNumber.create(60),
        height: PositiveNumber.create(60),
        position: { x: 10, y: 10 },
        rotation: 90
      });

      bed.reshape({ shape: { kind: 'circle' } }, 'grower', WHEN);

      expect(bed.rotation).toBe(0);
      expect(bed.netOrientation).toBe(0);
    });

    it('leaves a bed that was not placed without rotation', () => {
      const bed = BedFactory.create({
        width: PositiveNumber.create(60),
        height: PositiveNumber.create(60)
      });

      bed.reshape({ shape: { kind: 'circle' } }, 'grower', WHEN);

      expect(bed.rotation).toBeUndefined();
      expect(bed.netOrientation).toBeUndefined();
    });
  });

  describe('place', () => {
    it('accepts a rotation for a circle and stores none', () => {
      const bed = BedFactory.circle(40);

      bed.place({ x: 10, y: 10 }, 30, 15, 'grower', WHEN);

      expect(bed.rotation).toBe(0);
      expect(bed.netOrientation).toBe(15);
    });

    it('stores the rotation of a rectangle', () => {
      const bed = BedFactory.create();

      bed.place({ x: 10, y: 10 }, 30, 15, 'grower', WHEN);

      expect(bed.rotation).toBe(30);
      expect(bed.netOrientation).toBe(45);
    });
  });
});
