import { Latitude } from './Latitude.js';
import { Longitude } from './Longitude.js';

export type CoordinatesPrimitives = {
  latitude: number;
  longitude: number;
};

export class Coordinates {
  constructor(
    readonly latitude: Latitude,
    readonly longitude: Longitude
  ) {}

  static fromPrimitives({
    latitude,
    longitude
  }: CoordinatesPrimitives): Coordinates {
    return new Coordinates(new Latitude(latitude), new Longitude(longitude));
  }

  equals(other: Coordinates): boolean {
    return (
      this.latitude.equals(other.latitude) &&
      this.longitude.equals(other.longitude)
    );
  }

  toPrimitives(): CoordinatesPrimitives {
    return {
      latitude: this.latitude.value,
      longitude: this.longitude.value
    };
  }
}
