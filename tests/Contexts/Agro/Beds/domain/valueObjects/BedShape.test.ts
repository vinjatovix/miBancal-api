import {
  assertBedShape,
  assertShapeFitsSize,
  BED_SHAPE_KINDS
} from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedShape.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';

describe('BedShape', () => {
  describe('assertBedShape', () => {
    it.each(BED_SHAPE_KINDS)('accepts %s', (kind) => {
      expect(assertBedShape({ kind })).toEqual({ kind });
    });

    it.each([
      ['an unknown kind', { kind: 'hexagon' }],
      ['a kind with other casing', { kind: 'Circle' }],
      ['a missing kind', {}],
      ['a kind that is not text', { kind: 3 }],
      ['null', null],
      ['a text', 'circle']
    ])('rejects %s naming the kind', (_label, value) => {
      const errors = invalidArgumentErrorsOf(() => assertBedShape(value));

      expect(Object.keys(errors)).toEqual(['shape.kind']);
    });
  });

  describe('assertShapeFitsSize', () => {
    it('accepts a circle with equal width and height', () => {
      expect(() =>
        assertShapeFitsSize({ kind: 'circle' }, 40, 40)
      ).not.toThrow();
    });

    it('rejects a circle with different width and height naming the shape', () => {
      const errors = invalidArgumentErrorsOf(() =>
        assertShapeFitsSize({ kind: 'circle' }, 60, 40)
      );

      expect(Object.keys(errors)).toEqual(['shape']);
    });

    it('accepts a rectangle of any size', () => {
      expect(() =>
        assertShapeFitsSize({ kind: 'rectangle' }, 60, 40)
      ).not.toThrow();
    });
  });
});
