import type { Circle, ConvexPolygon, Figure } from './Figure.js';
import { GEOMETRY_TOLERANCE } from './geometryTolerance.js';
import type { Point2D } from './types/Vector2DPrimitives.js';
import { Vector2D } from './Vector2D.js';

const circleContains = (circle: Circle, point: Point2D): boolean =>
  circle.center.distanceTo(point) <= circle.radius + GEOMETRY_TOLERANCE;

const signedDistanceToEdge = (
  from: Vector2D,
  to: Vector2D,
  point: Vector2D
): number => {
  const edge = to.subtract(from);
  const length = edge.magnitude();
  if (length === 0) return 0;
  return (edge.x * (point.y - from.y) - edge.y * (point.x - from.x)) / length;
};

const polygonContains = (polygon: ConvexPolygon, point: Point2D): boolean => {
  const target = Vector2D.fromPoint(point);
  const distances = polygon.vertices.map((vertex, index) =>
    signedDistanceToEdge(
      vertex,
      polygon.vertices[(index + 1) % polygon.vertices.length] ?? vertex,
      target
    )
  );

  return (
    distances.every((distance) => distance >= -GEOMETRY_TOLERANCE) ||
    distances.every((distance) => distance <= GEOMETRY_TOLERANCE)
  );
};

export const figureContainsPoint = (
  figure: Figure,
  point: Point2D
): boolean => {
  switch (figure.kind) {
    case 'circle':
      return circleContains(figure, point);
    case 'polygon':
      return polygonContains(figure, point);
  }
};
