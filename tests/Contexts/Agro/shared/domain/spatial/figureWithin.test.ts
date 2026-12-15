import { figureWithin } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/figureWithin.js';
import { FigureMother } from './FigureMother.js';

const wall = FigureMother.rectangle({ x: 0, y: 0 }, 600, 300);
const tiltedWall = FigureMother.rectangle({ x: 0, y: 0 }, 600, 300, 30);

describe('figureWithin', () => {
  it.each([
    [
      'an identical footprint',
      FigureMother.rectangle({ x: 0, y: 0 }, 600, 300)
    ],
    [
      'a rectangle touching the wall from inside',
      FigureMother.rectangle({ x: 0, y: 0 }, 100, 100)
    ],
    [
      'a circle touching the wall from inside',
      FigureMother.circle({ x: 50, y: 150 }, 50)
    ]
  ])('accepts %s', (_case, inner) => {
    expect(figureWithin(inner, wall)).toBe(true);
  });

  it.each([
    [
      'a rectangle crossing the wall',
      FigureMother.rectangle({ x: 550, y: 0 }, 100, 100)
    ],
    ['a circle crossing the wall', FigureMother.circle({ x: 40, y: 150 }, 50)],
    [
      'a circle whose centre is outside',
      FigureMother.circle({ x: -100, y: 150 }, 20)
    ]
  ])('rejects %s', (_case, inner) => {
    expect(figureWithin(inner, wall)).toBe(false);
  });

  it('follows the walls of a rotated rectangle', () => {
    const aligned = FigureMother.rectangle({ x: 100, y: 200 }, 50, 50, 30);

    expect(figureWithin(aligned, tiltedWall)).toBe(true);
    expect(
      figureWithin(FigureMother.circle({ x: 229, y: 144 }, 30), tiltedWall)
    ).toBe(false);
  });
});
