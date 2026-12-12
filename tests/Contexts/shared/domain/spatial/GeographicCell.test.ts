import { describe, expect, it } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { Coordinates } from '../../../../../src/Contexts/shared/domain/spatial/Coordinates.js';
import { GeographicCell } from '../../../../../src/Contexts/shared/domain/spatial/GeographicCell.js';

const madrid = Coordinates.fromPrimitives({
  latitude: 40.4168,
  longitude: -3.7038
});
const madridNearby = Coordinates.fromPrimitives({
  latitude: 40.4171,
  longitude: -3.7035
});
const barcelona = Coordinates.fromPrimitives({
  latitude: 41.3879,
  longitude: 2.1699
});

describe('GeographicCell', () => {
  it('encodes a coordinate to its canonical geohash at the default precision', () => {
    const cell = GeographicCell.fromCoordinates(madrid);

    expect(cell.value).toBe('ezjmgt');
    expect(cell.value).toHaveLength(6);
    expect(cell.toString()).toBe('ezjmgt');
  });

  it('places two coordinates in the same ~1 km cell under the same geohash', () => {
    const cell = GeographicCell.fromCoordinates(madrid);
    const nearbyCell = GeographicCell.fromCoordinates(madridNearby);

    expect(nearbyCell.value).toBe(cell.value);
    expect(nearbyCell.equals(cell)).toBe(true);
  });

  it('encodes distant coordinates to different cells', () => {
    const cell = GeographicCell.fromCoordinates(madrid);
    const otherCell = GeographicCell.fromCoordinates(barcelona);

    expect(otherCell.value).not.toBe(cell.value);
    expect(otherCell.equals(cell)).toBe(false);
  });

  it('exposes a representative centroid inside the encoded cell', () => {
    const cell = GeographicCell.fromCoordinates(madrid);
    const { latitude, longitude } = cell.coordinates.toPrimitives();

    expect(latitude).toBeCloseTo(40.416, 2);
    expect(longitude).toBeCloseTo(-3.708, 2);
  });

  it('honors a configurable precision', () => {
    const coarse = GeographicCell.fromCoordinates(madrid, 1);

    expect(coarse.value).toBe('e');
    expect(coarse.value).toHaveLength(1);
  });

  it.each([0, -1, 13, 2.5, Number.NaN])(
    'rejects an invalid precision %p',
    (precision) => {
      expect(() => GeographicCell.fromCoordinates(madrid, precision)).toThrow(
        InvalidArgumentException
      );
    }
  );
});
