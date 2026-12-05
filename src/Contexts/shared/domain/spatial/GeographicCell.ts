import { InvalidArgumentException } from '../errors/index.js';
import { Coordinates } from './Coordinates.js';

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
const BITS_PER_CHARACTER = 5;

export const DEFAULT_GEOHASH_PRECISION = 6;

type Bounds = {
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
};

const assertPrecision = (precision: number): void => {
  if (!Number.isInteger(precision) || precision < 1 || precision > 12) {
    throw new InvalidArgumentException(
      '<GeographicCell> precision must be an integer between 1 and 12'
    );
  }
};

const refine = (
  value: number,
  min: number,
  max: number,
  index: number
): { index: number; min: number; max: number } => {
  const mid = (min + max) / 2;
  if (value >= mid) {
    return { index: index * 2 + 1, min: mid, max };
  }
  return { index: index * 2, min, max: mid };
};

const encode = (
  coordinates: Coordinates,
  precision: number
): { hash: string; bounds: Bounds } => {
  const { latitude, longitude } = coordinates.toPrimitives();
  const bounds: Bounds = { latMin: -90, latMax: 90, lonMin: -180, lonMax: 180 };

  let hash = '';
  let index = 0;
  let bit = 0;
  let evenBit = true;

  while (hash.length < precision) {
    if (evenBit) {
      const next = refine(longitude, bounds.lonMin, bounds.lonMax, index);
      index = next.index;
      bounds.lonMin = next.min;
      bounds.lonMax = next.max;
    } else {
      const next = refine(latitude, bounds.latMin, bounds.latMax, index);
      index = next.index;
      bounds.latMin = next.min;
      bounds.latMax = next.max;
    }

    evenBit = !evenBit;
    bit += 1;

    if (bit === BITS_PER_CHARACTER) {
      hash += BASE32[index];
      bit = 0;
      index = 0;
    }
  }

  return { hash, bounds };
};

const centroidOf = (bounds: Bounds): Coordinates =>
  Coordinates.fromPrimitives({
    latitude: (bounds.latMin + bounds.latMax) / 2,
    longitude: (bounds.lonMin + bounds.lonMax) / 2
  });

export class GeographicCell {
  private constructor(
    readonly value: string,
    readonly coordinates: Coordinates
  ) {}

  static fromCoordinates(
    coordinates: Coordinates,
    precision: number = DEFAULT_GEOHASH_PRECISION
  ): GeographicCell {
    assertPrecision(precision);
    const { hash, bounds } = encode(coordinates, precision);
    return new GeographicCell(hash, centroidOf(bounds));
  }

  equals(other: GeographicCell): boolean {
    return this.value === other.value;
  }

  toString(): string {
    return this.value;
  }
}
