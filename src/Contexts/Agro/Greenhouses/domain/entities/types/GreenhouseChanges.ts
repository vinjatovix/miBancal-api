import type { GreenhouseShape } from '../../valueObjects/GreenhouseShape.js';

export type GreenhouseSizeChanges = {
  width?: number;
  height?: number;
  shape?: GreenhouseShape;
};
