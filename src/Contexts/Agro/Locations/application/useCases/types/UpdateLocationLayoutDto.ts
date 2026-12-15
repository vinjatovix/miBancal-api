import type { BedPosition } from '../../../../Beds/domain/entities/types/BedPosition.js';

export type LayoutPlacementItem = {
  readonly id: string;
  readonly position: BedPosition | null;
  readonly rotation?: number;
};

export type UpdateLocationLayoutInput = {
  readonly locationId: string;
  readonly userId: string;
  readonly beds: readonly LayoutPlacementItem[];
  readonly greenhouses: readonly LayoutPlacementItem[];
};
