import { BedFootprint } from '../../../../../../../src/Contexts/Agro/Beds/domain/services/spatial/BedFootprint.js';
import type { Figure } from '../../../../../../../src/Contexts/Agro/shared/domain/spatial/Figure.js';
import { FigureMother } from '../../../../shared/domain/spatial/FigureMother.js';

const verticesOf = (figure: Figure): { x: number; y: number }[] => {
  if (figure.kind !== 'polygon') throw new TypeError('A polygon was expected');
  return figure.vertices.map(({ x, y }) => ({ x, y }));
};

describe('BedFootprint', () => {
  describe('outline', () => {
    it('describes a rectangle as its four corners', () => {
      const outline = BedFootprint.outline({ kind: 'rectangle' }, 100, 50);

      expect(outline.width).toBe(100);
      expect(outline.height).toBe(50);
      expect(verticesOf(outline.figure)).toEqual([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 50 },
        { x: 0, y: 50 }
      ]);
    });

    it('describes a circle centred in its bounding rectangle', () => {
      const { figure } = BedFootprint.outline({ kind: 'circle' }, 40, 40);

      expect(figure).toEqual(FigureMother.circle({ x: 20, y: 20 }, 20));
    });
  });

  describe('onCanvas', () => {
    it('moves a rectangle to its position', () => {
      const figure = BedFootprint.onCanvas(
        { kind: 'rectangle' },
        100,
        50,
        { x: 10, y: 20 },
        0
      );

      expect(verticesOf(figure)).toEqual([
        { x: 10, y: 20 },
        { x: 110, y: 20 },
        { x: 110, y: 70 },
        { x: 10, y: 70 }
      ]);
    });

    it('turns a rectangle clockwise around its top-left corner', () => {
      const figure = BedFootprint.onCanvas(
        { kind: 'rectangle' },
        100,
        50,
        { x: 10, y: 20 },
        90
      );

      const expected = [
        { x: 10, y: 20 },
        { x: 10, y: 120 },
        { x: -40, y: 120 },
        { x: -40, y: 20 }
      ];
      const vertices = verticesOf(figure);
      expect(vertices).toHaveLength(expected.length);
      vertices.forEach((vertex, index) => {
        expect(vertex.x).toBeCloseTo(expected[index]?.x ?? Number.NaN);
        expect(vertex.y).toBeCloseTo(expected[index]?.y ?? Number.NaN);
      });
    });

    it('places a circle around the middle of its bounding rectangle whatever the rotation', () => {
      const expected = FigureMother.circle({ x: 30, y: 40 }, 20);

      expect(
        BedFootprint.onCanvas({ kind: 'circle' }, 40, 40, { x: 10, y: 20 }, 0)
      ).toEqual(expected);
      expect(
        BedFootprint.onCanvas({ kind: 'circle' }, 40, 40, { x: 10, y: 20 }, 77)
      ).toEqual(expected);
    });
  });

  describe('firstOverlap', () => {
    const target = FigureMother.circle({ x: 0, y: 0 }, 10);
    const near = {
      id: 'near',
      figure: FigureMother.circle({ x: 15, y: 0 }, 10)
    };
    const far = {
      id: 'far',
      figure: FigureMother.circle({ x: 100, y: 0 }, 10)
    };
    const touching = {
      id: 'touching',
      figure: FigureMother.circle({ x: 20, y: 0 }, 10)
    };

    it('finds the first figure that really overlaps', () => {
      expect(BedFootprint.firstOverlap(target, [far, touching, near])).toBe(
        near
      );
    });

    it('finds nothing when the figures are apart or only touch', () => {
      expect(
        BedFootprint.firstOverlap(target, [far, touching])
      ).toBeUndefined();
    });
  });
});
