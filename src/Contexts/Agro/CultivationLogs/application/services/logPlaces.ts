import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';

export type LocationNames = ReadonlyMap<string, string>;

export type LogBed = {
  readonly name: string;
  /** `null` for a bed that is in no location. */
  readonly locationId: Nullable<string>;
};

export type LogPlace = {
  readonly bedName: string;
  readonly locationId?: string;
  readonly locationName?: string;
};

export const logPlaceOf = (
  { name, locationId }: LogBed,
  names: LocationNames
): LogPlace => {
  if (locationId === null) return { bedName: name };
  const locationName = names.get(locationId);

  return {
    bedName: name,
    locationId,
    ...(locationName !== undefined && { locationName })
  };
};

export const readLocationNames = async (
  locationRepository: LocationRepository,
  beds: readonly LogBed[],
  ownerId: string
): Promise<LocationNames> => {
  const ids = new Set(beds.flatMap(({ locationId }) => locationId ?? []));
  const locations =
    ids.size === 0
      ? []
      : await locationRepository.findOwnedByIds([...ids], ownerId);

  return new Map(locations.map(({ id, name }) => [id, name]));
};

/** The present names of the beds and their locations, deleted ones included. */
export const readLogPlaces = async (
  {
    bedRepository,
    locationRepository
  }: {
    bedRepository: BedRepository;
    locationRepository: LocationRepository;
  },
  bedIds: readonly string[],
  ownerId: string
): Promise<ReadonlyMap<string, LogPlace>> => {
  const beds = (
    await bedRepository.findOwnedByIds([...new Set(bedIds)], ownerId)
  ).map(({ id, name, locationId }) => ({ id, name: name.value, locationId }));
  const names = await readLocationNames(locationRepository, beds, ownerId);

  return new Map(beds.map((bed) => [bed.id, logPlaceOf(bed, names)]));
};
