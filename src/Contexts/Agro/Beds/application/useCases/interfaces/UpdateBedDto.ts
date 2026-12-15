import type { BedEnvironment } from '../../../domain/valueObjects/BedEnvironment.js';
import type { BedShape } from '../../../domain/valueObjects/BedShape.js';
import type { BedType } from '../../../domain/valueObjects/BedType.js';

export interface UpdateBedDto {
  name?: string;
  width?: number;
  height?: number;
  depth?: number;
  shape?: BedShape;
  locationId?: string;
  position?: { x: number; y: number } | null;
  rotation?: number;
  environment?: BedEnvironment | null;
  bedType?: BedType | null;
}
