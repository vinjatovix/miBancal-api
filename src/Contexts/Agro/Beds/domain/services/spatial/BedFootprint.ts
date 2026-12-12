import type {
  Figure,
  ShapeOutline
} from '../../../../shared/domain/spatial/Figure.js';
import { figuresOverlap } from '../../../../shared/domain/spatial/figuresOverlap.js';
import { Vector2D } from '../../../../shared/domain/spatial/Vector2D.js';
import type { BedPosition } from '../../entities/types/BedPosition.js';
import type { BedShape } from '../../valueObjects/BedShape.js';

export type PlacedFigure = { readonly id: string; readonly figure: Figure };

const rectangleVertices = (width: number, height: number): Vector2D[] => [
  new Vector2D(0, 0),
  new Vector2D(width, 0),
  new Vector2D(width, height),
  new Vector2D(0, height)
];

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
): Figure => {
  const origin = new Vector2D(position.x, position.y);
  switch (shape.kind) {
    case 'rectangle':
      return {
        kind: 'polygon',
        vertices: rectangleVertices(width, height).map((vertex) =>
          vertex.rotate(rotationDegrees).add(origin)
        )
      };
    case 'circle':
      return {
        kind: 'circle',
        center: origin.add(new Vector2D(width / 2, height / 2)),
        radius: width / 2
      };
  }
};

const firstOverlap = (
  target: Figure,
  others: readonly PlacedFigure[]
): PlacedFigure | undefined =>
  others.find((other) => figuresOverlap(target, other.figure));

export const BedFootprint = { outline, onCanvas, firstOverlap };
