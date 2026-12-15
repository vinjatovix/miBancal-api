import { describe, expect, it } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { Coordinates } from '../../../../../src/Contexts/shared/domain/spatial/Coordinates.js';
import { Latitude } from '../../../../../src/Contexts/shared/domain/spatial/Latitude.js';
import { Longitude } from '../../../../../src/Contexts/shared/domain/spatial/Longitude.js';

describe('Coordinates', () => {
  it('exposes its latitude and longitude as primitives', () => {
    const coordinates = new Coordinates(
      new Latitude(40.4168),
      new Longitude(-3.7038)
    );

    expect(coordinates.toPrimitives()).toEqual({
      latitude: 40.4168,
      longitude: -3.7038
    });
  });

  it('builds from primitive values', () => {
    const coordinates = Coordinates.fromPrimitives({
      latitude: 40.4168,
      longitude: -3.7038
    });

    expect(coordinates.latitude.value).toBe(40.4168);
    expect(coordinates.longitude.value).toBe(-3.7038);
  });

  it('returns true when comparing coordinates with identical components', () => {
    const madrid = Coordinates.fromPrimitives({
      latitude: 40.4168,
      longitude: -3.7038
    });
    const sameMadrid = Coordinates.fromPrimitives({
      latitude: 40.4168,
      longitude: -3.7038
    });

    expect(madrid.equals(sameMadrid)).toBe(true);
  });

  it('returns false when comparing coordinates with different components', () => {
    const madrid = Coordinates.fromPrimitives({
      latitude: 40.4168,
      longitude: -3.7038
    });
    const barcelona = Coordinates.fromPrimitives({
      latitude: 41.3879,
      longitude: 2.1699
    });

    expect(madrid.equals(barcelona)).toBe(false);
  });

  it('rejects an out-of-range component', () => {
    expect(() =>
      Coordinates.fromPrimitives({ latitude: 91, longitude: 0 })
    ).toThrow(InvalidArgumentException);
  });
});
