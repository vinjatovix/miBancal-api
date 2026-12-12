import type { BedClassificationChanges } from './BedClassificationChanges.js';
import type { BedGeometryChanges } from './BedGeometryChanges.js';

export type BedChanges = {
  name?: string;
  geometry: BedGeometryChanges;
  /** A uuid re-snapshots from that owned location (replace); `null` clears
   * the snapshot; omitted leaves it unchanged. */
  locationId?: string | null;
  position?: { x: number; y: number } | null;
  rotation?: number;
  classification: BedClassificationChanges;
};
