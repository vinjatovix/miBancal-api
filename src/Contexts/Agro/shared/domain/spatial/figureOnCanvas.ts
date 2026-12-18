import type { ConvexPolygon, Figure } from './Figure.js';
import type { Point2D } from './types/Vector2DPrimitives.js';
import { Vector2D } from './Vector2D.js';

export type CanvasShape = { readonly kind: 'rectangle' | 'circle' };

export const rectangleVertices = (
  width: number,
  height: number
): Vector2D[] => [
  new Vector2D(0, 0),
  new Vector2D(width, 0),
  new Vector2D(width, height),
  new Vector2D(0, height)
];

/** Rotated around the top-left corner it had before rotating. */
export const rectangleOnCanvas = (
  width: number,
  height: number,
  position: Point2D,
  rotationDegrees: number
): ConvexPolygon => {
  const origin = Vector2D.fromPoint(position);

  return {
    kind: 'polygon',
    vertices: rectangleVertices(width, height).map((vertex) =>
      vertex.rotate(rotationDegrees).add(origin)
    )
  };
};

export const figureOnCanvas = (
  shape: CanvasShape,
  width: number,
  height: number,
  position: Point2D,
  rotationDegrees: number
): Figure => {
  switch (shape.kind) {
    case 'rectangle':
      return rectangleOnCanvas(width, height, position, rotationDegrees);
    case 'circle':
      return {
        kind: 'circle',
        center: Vector2D.fromPoint(position).add(
          new Vector2D(width / 2, height / 2)
        ),
        radius: width / 2
      };
  }
};
