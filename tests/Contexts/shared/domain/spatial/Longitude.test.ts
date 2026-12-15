import { describe, expect, it } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { Longitude } from '../../../../../src/Contexts/shared/domain/spatial/Longitude.js';

describe('Longitude', () => {
  it.each([-180, -90, 0, -3.7038, 180])(
    'instantiates with a valid longitude %p',
    (validValue) => {
      const longitude = new Longitude(validValue);

      expect(longitude.value).toBe(validValue);
      expect(longitude.toPrimitives()).toBe(validValue);
    }
  );

  it('returns true when comparing longitudes with the same value', () => {
    const longitude = new Longitude(-3.7038);
    const sameLongitude = new Longitude(-3.7038);

    expect(longitude.equals(sameLongitude)).toBe(true);
  });

  it('returns false when comparing longitudes with different values', () => {
    const longitude = new Longitude(-3.7038);
    const differentLongitude = new Longitude(2.1699);

    expect(longitude.equals(differentLongitude)).toBe(false);
  });

  it.each([
    -180.0001,
    -181,
    180.0001,
    181,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY
  ])('rejects an out-of-range or non-finite longitude %p', (invalidValue) => {
    expect(() => new Longitude(invalidValue)).toThrow(InvalidArgumentException);
  });
});
