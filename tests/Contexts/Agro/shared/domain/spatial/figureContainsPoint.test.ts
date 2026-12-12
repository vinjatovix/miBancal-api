import { figureContainsPoint } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/figureContainsPoint.js';
import { FigureMother } from './FigureMother.js';

describe('figureContainsPoint', () => {
  describe('circle', () => {
    const circle = FigureMother.circle({ x: 50, y: 50 }, 50);

    it.each([
      ['its center', { x: 50, y: 50 }],
      ['a point inside', { x: 70, y: 60 }],
      ['a point on the boundary', { x: 100, y: 50 }],
      [
        'a point on the boundary at 45 degrees',
        { x: 50 + 50 * Math.SQRT1_2, y: 50 + 50 * Math.SQRT1_2 }
      ]
    ])('contains %s', (_label, point) => {
      expect(figureContainsPoint(circle, point)).toBe(true);
    });

    it.each([
      ['a corner of the bounding square', { x: 5, y: 5 }],
      ['a point just beyond the boundary', { x: 100.01, y: 50 }]
    ])('does not contain %s', (_label, point) => {
      expect(figureContainsPoint(circle, point)).toBe(false);
    });
  });

  describe('polygon', () => {
    const rectangle = FigureMother.rectangle({ x: 0, y: 0 }, 100, 60);
    const reversed = FigureMother.reversed(rectangle);

    it.each([
      ['a point inside', { x: 50, y: 30 }],
      ['a corner', { x: 0, y: 0 }],
      ['a point on an edge', { x: 100, y: 30 }]
    ])('contains %s', (_label, point) => {
      expect(figureContainsPoint(rectangle, point)).toBe(true);
    });

    it.each([
      ['a point beyond an edge', { x: 100.01, y: 30 }],
      ['a point above the shape', { x: 50, y: -1 }]
    ])('does not contain %s', (_label, point) => {
      expect(figureContainsPoint(rectangle, point)).toBe(false);
    });

    it('handles a polygon whose vertices run the other way round', () => {
      expect(figureContainsPoint(reversed, { x: 50, y: 30 })).toBe(true);
      expect(figureContainsPoint(reversed, { x: 150, y: 30 })).toBe(false);
    });
  });
});
