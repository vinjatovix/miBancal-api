import { classifyAgainst } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/classifyAgainst.js';
import { FigureMother } from './FigureMother.js';

const wall = FigureMother.rectangle({ x: 0, y: 0 }, 600, 300);

describe('classifyAgainst', () => {
  it.each([
    ['inside', FigureMother.rectangle({ x: 10, y: 10 }, 100, 100)],
    ['outside', FigureMother.rectangle({ x: 700, y: 0 }, 100, 100)],
    ['outside', FigureMother.rectangle({ x: 600, y: 0 }, 100, 100)],
    ['outside', FigureMother.circle({ x: 650, y: 150 }, 50)],
    ['crossing', FigureMother.rectangle({ x: 550, y: 0 }, 100, 100)],
    ['crossing', FigureMother.rectangle({ x: -10, y: -10 }, 900, 900)],
    ['crossing', FigureMother.circle({ x: 600, y: 150 }, 50)]
  ] as const)('answers %s', (expected, inner) => {
    expect(classifyAgainst(inner, wall)).toBe(expected);
  });
});
