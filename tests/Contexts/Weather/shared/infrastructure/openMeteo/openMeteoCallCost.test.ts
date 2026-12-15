import { describe, expect, it } from '@jest/globals';

import { openMeteoCallCost } from '../../../../../../src/Contexts/Weather/shared/infrastructure/openMeteo/openMeteoCallCost.js';

describe('openMeteoCallCost', () => {
  it.each([
    [14, 15, 1.5],
    [28, 15, 3],
    [1, 26, 2.6],
    [5, 4, 1]
  ])(
    'prices %i days of %i variables at %d calls',
    (days, variables, expected) => {
      expect(openMeteoCallCost({ days, variables })).toBeCloseTo(expected, 10);
    }
  );

  it('keeps the fraction of a 90-day agronomic request', () => {
    expect(openMeteoCallCost({ days: 90, variables: 26 })).toBeCloseTo(
      16.714,
      3
    );
  });

  it('keeps the fraction of a 90-day base request', () => {
    expect(openMeteoCallCost({ days: 90, variables: 4 })).toBeCloseTo(6.429, 3);
  });
});
