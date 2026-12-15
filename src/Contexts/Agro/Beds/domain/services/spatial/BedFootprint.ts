import type {
  Figure,
  ShapeOutline
} from '../../../../shared/domain/spatial/Figure.js';
import {
  figureOnCanvas,
  rectangleVertices
} from '../../../../shared/domain/spatial/figureOnCanvas.js';
import { firstOverlap } from '../../../../shared/domain/spatial/firstOverlap.js';
import { Vector2D } from '../../../../shared/domain/spatial/Vector2D.js';
import type { BedPosition } from '../../entities/types/BedPosition.js';
import type { BedShape } from '../../valueObjects/BedShape.js';

export type { PlacedFigure } from '../../../../shared/domain/spatial/firstOverlap.js';

const outline = (
  shape: BedShape,
  width: number,
  height: number
): ShapeOutline => {
  switch (shape.kind) {
    case 'rectangle':
      return {
        width,
        height,
        figure: { kind: 'polygon', vertices: rectangleVertices(width, height) }
      };
    case 'circle':
      return {
        width,
        height,
        figure: {
          kind: 'circle',
          center: new Vector2D(width / 2, height / 2),
          radius: width / 2
        }
      };
  }
};

const onCanvas = (
  shape: BedShape,
  width: number,
  height: number,
  position: BedPosition,
  rotationDegrees: number
): Figure => figureOnCanvas(shape, width, height, position, rotationDegrees);

export const BedFootprint = { outline, onCanvas, firstOverlap };
