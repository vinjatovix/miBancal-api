import type { Point2D } from '../../../../shared/domain/spatial/types/Vector2DPrimitives.js';

export type UpdateGreenhouseInput = {
  id: string;
  locationId: string;
  userId: string;
  name?: string;
  width?: number;
  height?: number;
  shape?: { kind: 'rectangle' };
  position?: Point2D | null;
  rotation?: number;
};
