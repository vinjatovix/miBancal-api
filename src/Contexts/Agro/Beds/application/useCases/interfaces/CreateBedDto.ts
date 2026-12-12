import type { BedEnvironment } from '../../../domain/valueObjects/BedEnvironment.js';
import type { BedShape } from '../../../domain/valueObjects/BedShape.js';
import type { BedType } from '../../../domain/valueObjects/BedType.js';

export interface CreateBedDto {
  id: string;
  locationId: string;
  name: string;
  width: number;
  height: number;
  depth: number;
  shape?: BedShape;
  environment?: BedEnvironment;
  bedType?: BedType;
}
