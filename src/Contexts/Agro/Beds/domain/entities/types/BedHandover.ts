import type { UserId } from '../../../../../Auth/domain/UserId.js';
import type { BedGeographicSnapshot } from './BedGeographicSnapshot.js';

/** Where a bed goes when it changes owner. */
export type BedHandover = {
  readonly receiverId: UserId;
  readonly locationId: string;
  /** `null` for a location without coordinates. */
  readonly geo: BedGeographicSnapshot | null;
};
