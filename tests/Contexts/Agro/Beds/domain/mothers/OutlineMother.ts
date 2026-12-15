import { BedFootprint } from '../../../../../../src/Contexts/Agro/Beds/domain/services/spatial/BedFootprint.js';
import {
  type BedShape,
  RECTANGLE_SHAPE
} from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedShape.js';
import type { ShapeOutline } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/Figure.js';

const CIRCLE_SHAPE: BedShape = { kind: 'circle' };

export class OutlineMother {
  static rectangle(width: number, height: number): ShapeOutline {
    return BedFootprint.outline(RECTANGLE_SHAPE, width, height);
  }

  static circle(diameter: number): ShapeOutline {
    return BedFootprint.outline(CIRCLE_SHAPE, diameter, diameter);
  }
}
