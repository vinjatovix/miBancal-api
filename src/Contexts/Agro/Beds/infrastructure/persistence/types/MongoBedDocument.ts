import type { Binary, UUID } from 'mongodb';
import type { BedPrimitives } from '../../../domain/entities/types/BedPrimitives.js';
import type { BedEnvironment } from '../../../domain/valueObjects/BedEnvironment.js';
import type { BedShape } from '../../../domain/valueObjects/BedShape.js';
import type { BedType } from '../../../domain/valueObjects/BedType.js';

export type MongoBedDocument = {
  _id: string | Binary | UUID;
  userId: string | Binary | UUID;
  locationId?: string | Binary | UUID | null;
  name: string;
  width: number;
  height: number;
  depth: number;
  shape: BedShape;
  latitude?: number;
  longitude?: number;
  position?: { x: number; y: number } | null;
  rotation?: number;
  netOrientation?: number;
  environment?: BedEnvironment;
  bedType?: BedType;
  metadata: BedPrimitives['metadata'];
  deleted: boolean;
  deletedAt?: string;
  version: number;
  /** Only serialises the changes of the sowings of the bed; never answered. */
  sowingsRevision?: number;
};
