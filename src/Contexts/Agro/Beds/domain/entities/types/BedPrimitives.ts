import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type { BedEnvironment } from '../../valueObjects/BedEnvironment.js';
import type { BedType } from '../../valueObjects/BedType.js';

export type BedPrimitives = {
  id: string;
  userId: string;
  locationId: string | null;
  name: string;
  width: number;
  height: number;
  depth: number;
  latitude?: number;
  longitude?: number;
  position?: { x: number; y: number } | null;
  rotation?: number;
  netOrientation?: number;
  environment?: BedEnvironment;
  bedType?: BedType;
  metadata: MetadataPrimitives;
  deleted: boolean;
  deletedAt?: string;
  version: number;
};
