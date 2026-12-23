import type { LocationPermission } from '../../../../LocationSharing/domain/entities/LocationAccess.js';
import type { Location } from '../../../domain/entities/Location.js';

/** A location with what the person who reads it can do. */
export type LocationForReader = {
  readonly location: Location;
  readonly permission: LocationPermission;
  /** Only for someone who is not the owner. */
  readonly ownerUsername?: string;
};
