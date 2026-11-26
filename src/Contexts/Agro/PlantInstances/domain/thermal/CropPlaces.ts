import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { CropResidence } from '../entities/types/index.js';

export type ThermalBed = Pick<Bed, 'environment' | 'locationId' | 'isSeedbed'>;

export type ThermalSite = Pick<Location, 'latitude' | 'longitude'>;

export type SiteCoordinates = {
  readonly latitude: number;
  readonly longitude: number;
};

export type CropPlaces = {
  readonly bedsById: ReadonlyMap<string, ThermalBed>;
  readonly sitesById: ReadonlyMap<string, ThermalSite>;
};

export const coordinatesOf = (
  site: ThermalSite | undefined
): SiteCoordinates | undefined =>
  site?.latitude === undefined || site.longitude === undefined
    ? undefined
    : { latitude: site.latitude, longitude: site.longitude };

export const siteIdOfResidence = (
  residence: CropResidence,
  bedsById: CropPlaces['bedsById']
): string | undefined =>
  residence.locationId ??
  bedsById.get(residence.bedId)?.locationId ??
  undefined;

export const siteIdOfBed = (bed: ThermalBed | undefined): string | undefined =>
  bed?.locationId ?? undefined;
