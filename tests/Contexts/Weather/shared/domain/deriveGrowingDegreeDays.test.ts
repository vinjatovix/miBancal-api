import { describe, expect, it } from '@jest/globals';

import { deriveGrowingDegreeDays } from '../../../../../src/Contexts/Weather/shared/domain/index.js';

describe('deriveGrowingDegreeDays', () => {
  it('averages the daily extremes above the 0 °C base', () => {
    expect(deriveGrowingDegreeDays({ min: 7.4, max: 20.4 })).toBe(13.9);
  });

  it('caps the maximum at the 50 °C limit', () => {
    expect(deriveGrowingDegreeDays({ min: 30, max: 58 })).toBe(40);
  });

  it('floors the minimum at the base', () => {
    expect(deriveGrowingDegreeDays({ min: -6, max: 10 })).toBe(5);
  });

  it('is never negative', () => {
    expect(deriveGrowingDegreeDays({ min: -10, max: -2 })).toBe(0);
  });

  it.each([{ max: 20 }, { min: 5 }, {}])(
    'is undefined without both extremes %p',
    (temperature) => {
      expect(deriveGrowingDegreeDays(temperature)).toBeUndefined();
    }
  );
});
