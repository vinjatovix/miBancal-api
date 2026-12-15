import type { MetadataPrimitives } from '../../../../../shared/domain/MetadataPrimitives.js';
import type { Point2D } from '../../../../shared/domain/spatial/types/Vector2DPrimitives.js';
import type { GreenhouseShape } from '../../valueObjects/GreenhouseShape.js';
import type { GreenhouseStatus } from './GreenhouseStatus.js';

export type GreenhousePrimitives = {
  id: string;
  userId: string;
  locationId: string;
  name: string;
  width: number;
  height: number;
  shape: GreenhouseShape;
  position?: Point2D;
  rotation?: number;
  status: GreenhouseStatus;
  deletedAt?: string;
  metadata: MetadataPrimitives;
  version: number;
};
