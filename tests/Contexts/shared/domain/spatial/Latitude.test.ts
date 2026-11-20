import { describe, expect, it } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { Latitude } from '../../../../../src/Contexts/shared/domain/spatial/Latitude.js';

describe('Latitude', () => {
  it.each([-90, -45.5, 0, 40.4168, 90])(
    'instantiates with a valid latitude %p',
    (validValue) => {
      const latitude = new Latitude(validValue);

      expect(latitude.value).toBe(validValue);
      expect(latitude.toPrimitives()).toBe(validValue);
    }
  );

  it('returns true when comparing latitudes with the same value', () => {
    const latitude = new Latitude(40.4168);
    const sameLatitude = new Latitude(40.4168);

    expect(latitude.equals(sameLatitude)).toBe(true);
  });

  it('returns false when comparing latitudes with different values', () => {
    const latitude = new Latitude(40.4168);
    const differentLatitude = new Latitude(41.3879);

    expect(latitude.equals(differentLatitude)).toBe(false);
  });

  it.each([
    -90.0001,
    -91,
    90.0001,
    91,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY
  ])('rejects an out-of-range or non-finite latitude %p', (invalidValue) => {
    expect(() => new Latitude(invalidValue)).toThrow(InvalidArgumentException);
  });
});
