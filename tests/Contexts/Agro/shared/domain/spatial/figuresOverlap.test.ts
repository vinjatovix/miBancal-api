import { figuresOverlap } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/figuresOverlap.js';
import { FigureMother } from './FigureMother.js';

describe('figuresOverlap', () => {
  describe('two rectangles', () => {
    it.each([
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 10, 10, 0),
        second: FigureMother.rectangle({ x: 20, y: 0 }, 10, 10, 0),
        expected: false
      },
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 10, 10, 0),
        second: FigureMother.rectangle({ x: 10, y: 0 }, 10, 10, 0),
        expected: false
      },
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 10, 10, 0),
        second: FigureMother.rectangle({ x: 5, y: 5 }, 10, 10, 0),
        expected: true
      },
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 20, 20, 0),
        second: FigureMother.rectangle({ x: 5, y: 5 }, 5, 5, 0),
        expected: true
      },
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 10, 10, 45),
        second: FigureMother.rectangle({ x: 20, y: 0 }, 10, 10, 45),
        expected: false
      },
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 10, 10, 45),
        second: FigureMother.rectangle({ x: 7, y: 7 }, 10, 10, 45),
        expected: true
      },
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 10, 10, 0),
        second: FigureMother.rectangle({ x: 9, y: 9 }, 10, 10, 0),
        expected: true
      },
      {
        first: FigureMother.rectangle({ x: 0, y: 0 }, 10, 10, 0),
        second: FigureMother.rectangle({ x: 10.01, y: 10.01 }, 10, 10, 0),
        expected: false
      },
      {
        first: FigureMother.rectangle({ x: -100, y: -100 }, 50, 50, 0),
        second: FigureMother.rectangle({ x: -80, y: -80 }, 50, 50, 0),
        expected: true
      },
      {
        first: FigureMother.rectangle({ x: -100, y: -100 }, 50, 50, 0),
        second: FigureMother.rectangle({ x: -40, y: -40 }, 50, 50, 0),
        expected: false
      },
      {
        first: FigureMother.rectangle({ x: -30, y: -30 }, 50, 50, 0),
        second: FigureMother.rectangle({ x: 10, y: 10 }, 50, 50, 0),
        expected: true
      },
      {
        first: FigureMother.rectangle({ x: -50, y: 10 }, 50, 50, 0),
        second: FigureMother.rectangle({ x: 10, y: 10 }, 50, 50, 0),
        expected: false
      }
    ])(
      'tells whether the rectangles really overlap',
      ({ first, second, expected }) => {
        expect(figuresOverlap(first, second)).toBe(expected);
      }
    );
  });

  describe('two circles', () => {
    const circleAt = (x: number): ReturnType<typeof FigureMother.circle> =>
      FigureMother.circle({ x, y: 0 }, 20);

    it('accepts circles that only touch', () => {
      expect(figuresOverlap(circleAt(0), circleAt(40))).toBe(false);
    });

    it('refuses circles that are closer than touching', () => {
      expect(figuresOverlap(circleAt(0), circleAt(39))).toBe(true);
    });

    it('accepts circles that are apart', () => {
      expect(figuresOverlap(circleAt(0), circleAt(100))).toBe(false);
    });

    it('refuses a circle inside another one', () => {
      expect(
        figuresOverlap(circleAt(0), FigureMother.circle({ x: 2, y: 0 }, 5))
      ).toBe(true);
    });
  });

  describe('a circle and a rectangle', () => {
    const circle = FigureMother.circle({ x: 70, y: 20 }, 20);

    it('accepts a circle touching a side of the rectangle', () => {
      const rectangle = FigureMother.rectangle({ x: 0, y: 0 }, 50, 40);
      expect(figuresOverlap(circle, rectangle)).toBe(false);
      expect(figuresOverlap(rectangle, circle)).toBe(false);
    });

    it('refuses a circle that crosses a side of the rectangle', () => {
      const rectangle = FigureMother.rectangle({ x: 0, y: 0 }, 51, 40);
      expect(figuresOverlap(circle, rectangle)).toBe(true);
      expect(figuresOverlap(rectangle, circle)).toBe(true);
    });

    it('refuses a circle whose center lies inside the rectangle', () => {
      const rectangle = FigureMother.rectangle({ x: 60, y: 10 }, 40, 40);
      expect(figuresOverlap(circle, rectangle)).toBe(true);
    });

    it('refuses a circle that lies wholly inside the rectangle', () => {
      const rectangle = FigureMother.rectangle({ x: 0, y: 0 }, 100, 100);
      const inner = FigureMother.circle({ x: 50, y: 50 }, 5);
      expect(figuresOverlap(inner, rectangle)).toBe(true);
      expect(figuresOverlap(rectangle, inner)).toBe(true);
    });

    it('accepts a circle in the empty corner of a rectangle bounding box', () => {
      const corner = FigureMother.circle({ x: 22, y: 6 }, 5);
      const diamond = FigureMother.rectangle({ x: 50, y: 0 }, 50, 50, 45);
      expect(figuresOverlap(corner, diamond)).toBe(false);
    });

    it('accepts a circle tangent to a rectangle rotated 45 degrees', () => {
      const diamond = FigureMother.rectangle({ x: 0, y: 0 }, 40, 40, 45);
      const edgeMidpoint = { x: -20 / Math.SQRT2, y: 20 / Math.SQRT2 };
      const offset = 10 / Math.SQRT2;
      const center = { x: edgeMidpoint.x - offset, y: edgeMidpoint.y - offset };
      const tangent = FigureMother.circle(center, 10);
      const slightlyCloser = FigureMother.circle(
        { x: center.x + 0.1, y: center.y + 0.1 },
        10
      );
      expect(figuresOverlap(tangent, diamond)).toBe(false);
      expect(figuresOverlap(slightlyCloser, diamond)).toBe(true);
    });
  });
});
