import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { CropResidence } from '../entities/types/index.js';

export type ThermalBed = Pick<Bed, 'environment' | 'locationId' | 'isSeedbed'>;

export type ThermalSite = Pick<Location, 'latitude' | 'longitude'>;

export type CropPlaces = {
  readonly bedsById: ReadonlyMap<string, ThermalBed>;
  readonly sitesById: ReadonlyMap<string, ThermalSite>;
};

export const siteIdOfResidence = (
  residence: CropResidence,
  bedsById: CropPlaces['bedsById']
): string | undefined =>
  residence.locationId ??
  bedsById.get(residence.bedId)?.locationId ??
  undefined;

export const siteIdOfBed = (bed: ThermalBed | undefined): string | undefined =>
  bed?.locationId ?? undefined;
