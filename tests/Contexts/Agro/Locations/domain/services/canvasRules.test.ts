import {
  assertEnvironmentInside,
  canvasConflicts
} from '../../../../../../src/Contexts/Agro/Locations/domain/services/canvasConflicts.js';
import {
  checkCanvas,
  firstGreenhouseOverlap,
  placeAmongGreenhouses
} from '../../../../../../src/Contexts/Agro/Locations/domain/services/canvasRules.js';
import { DomainConflictException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { FigureMother } from '../../../shared/domain/spatial/FigureMother.js';

const wall = (id: string, x: number) => ({
  id,
  figure: FigureMother.rectangle({ x, y: 0 }, 600, 300)
});
const bed = (id: string, x: number) => ({
  id,
  figure: FigureMother.rectangle({ x, y: 10 }, 100, 100)
});

const thrownBy = (run: () => unknown): unknown => {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('placeAmongGreenhouses', () => {
  const walls = [wall('north', 0), wall('south', 600)];

  it.each([
    [10, { kind: 'inside', greenhouseId: 'north' }],
    [610, { kind: 'inside', greenhouseId: 'south' }],
    [2000, { kind: 'outside' }],
    [-50, { kind: 'crossing', greenhouseId: 'north' }]
  ])('places a bed at x %s', (x, expected) => {
    expect(placeAmongGreenhouses(bed('bed', x).figure, walls)).toEqual(
      expected
    );
  });

  it('counts a bed touching two walls as inside the one holding it', () => {
    expect(placeAmongGreenhouses(bed('bed', 500).figure, walls)).toEqual({
      kind: 'inside',
      greenhouseId: 'north'
    });
  });
});

describe('firstGreenhouseOverlap', () => {
  it('ignores the greenhouse itself and accepts contact', () => {
    const target = wall('north', 0);

    expect(
      firstGreenhouseOverlap(target, [target, wall('south', 600)])
    ).toBeUndefined();
  });

  it('answers the greenhouse it overlaps', () => {
    expect(
      firstGreenhouseOverlap(wall('north', 0), [wall('south', 300)])?.id
    ).toBe('south');
  });
});

describe('checkCanvas', () => {
  it('lists the beds inside a greenhouse with that greenhouse', () => {
    const inside = checkCanvas({
      beds: [bed('in', 10), bed('out', 2000)],
      greenhouses: [wall('north', 0)]
    });

    expect([...inside]).toEqual([['in', 'north']]);
  });

  it.each([
    [
      'overlapping greenhouses before anything else',
      {
        beds: [bed('a', -50), bed('b', -50)],
        greenhouses: [wall('north', 0), wall('south', 300)]
      },
      {
        conflictType: 'greenhouseOverlap',
        greenhouseId: 'north',
        otherGreenhouseId: 'south'
      }
    ],
    [
      'overlapping beds before the walls',
      {
        beds: [bed('a', -50), bed('b', -50)],
        greenhouses: [wall('north', 0)]
      },
      { conflictType: 'bedOverlap', bedId: 'a', otherBedId: 'b' }
    ],
    [
      'a bed crossing a wall',
      { beds: [bed('a', -50)], greenhouses: [wall('north', 0)] },
      {
        conflictType: 'structureBoundary',
        bedId: 'a',
        greenhouseId: 'north'
      }
    ]
  ])('rejects %s', (_case, canvas, errors) => {
    expect(thrownBy(() => checkCanvas(canvas))).toMatchObject({ errors });
    expect(() => checkCanvas(canvas)).toThrow(DomainConflictException);
  });
});

describe('assertEnvironmentInside', () => {
  it.each([undefined, 'greenhouse'])('accepts %s', (requested) => {
    expect(() => assertEnvironmentInside(requested, 'north')).not.toThrow();
  });

  it.each([null, 'outdoor', 'indoor'])('rejects %s', (requested) => {
    expect(
      thrownBy(() => assertEnvironmentInside(requested, 'north'))
    ).toMatchObject({
      errors: canvasConflicts.greenhouseEnvironment('north').errors
    });
  });
});
