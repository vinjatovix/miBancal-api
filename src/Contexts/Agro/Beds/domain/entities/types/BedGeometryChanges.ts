import type { BedShape } from '../../valueObjects/BedShape.js';

export type BedGeometryChanges = {
  shape?: BedShape;
  width?: number;
  height?: number;
  depth?: number;
};
