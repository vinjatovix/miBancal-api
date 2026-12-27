import type { SharedLocations } from '../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { SharedBeds } from '../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';

/** What a user can open at one moment. Only the access rule makes it. */
export type GardenReach = {
  /** The user. Absent when only shared places were asked for. */
  readonly ownerId?: string;
  /** One item per owner. Empty when only own places were asked for. */
  readonly shared: readonly SharedLocations[];
};

/** The same scope for records that know their bed and not their location. */
export type BedReach = {
  /** The user. Absent when only shared places were asked for. */
  readonly ownerId?: string;
  /** One item per owner. Empty when only own places were asked for. */
  readonly sharedBeds: readonly SharedBeds[];
};

export const sharesLocation = (
  { shared }: GardenReach,
  ownerId: string,
  locationId: string | null | undefined
): boolean =>
  typeof locationId === 'string' &&
  shared.some(
    (place) =>
      place.ownerId === ownerId && place.locationIds.includes(locationId)
  );
