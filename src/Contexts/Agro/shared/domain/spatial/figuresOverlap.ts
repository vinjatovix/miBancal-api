import type { Circle, ConvexPolygon, Figure } from './Figure.js';
import { figureContainsPoint } from './figureContainsPoint.js';
import { GEOMETRY_TOLERANCE } from './geometryTolerance.js';
import { Vector2D } from './Vector2D.js';

const projectPolygon = (
  vertices: readonly Vector2D[],
  axis: Vector2D
): readonly [number, number] => {
  const projections = vertices.map((vertex) => axis.dot(vertex));
  return [Math.min(...projections), Math.max(...projections)];
};

const edgeNormals = (polygon: ConvexPolygon): Vector2D[] =>
  polygon.vertices.map((vertex, index) => {
    const next = polygon.vertices[(index + 1) % polygon.vertices.length];
    const edge = (next ?? vertex).subtract(vertex);
    return new Vector2D(-edge.y, edge.x).normalize();
  });

const polygonsOverlap = (a: ConvexPolygon, b: ConvexPolygon): boolean =>
  [...edgeNormals(a), ...edgeNormals(b)].every((axis) => {
    const [minA, maxA] = projectPolygon(a.vertices, axis);
    const [minB, maxB] = projectPolygon(b.vertices, axis);
    return !(
      maxA <= minB + GEOMETRY_TOLERANCE || maxB <= minA + GEOMETRY_TOLERANCE
    );
  });

const circlesOverlap = (a: Circle, b: Circle): boolean =>
  a.center.distanceTo(b.center) < a.radius + b.radius - GEOMETRY_TOLERANCE;

const distanceToSegment = (
  point: Vector2D,
  from: Vector2D,
  to: Vector2D
): number => {
  const segment = to.subtract(from);
  const lengthSquared = segment.dot(segment);
  if (lengthSquared === 0) return point.distanceTo(from);
  const ratio = Math.max(
    0,
    Math.min(1, point.subtract(from).dot(segment) / lengthSquared)
  );
  return point.distanceTo(from.add(segment.multiply(ratio)));
};

export const nearestEdgeDistance = (
  circle: Circle,
  polygon: ConvexPolygon
): number =>
  Math.min(
    ...polygon.vertices.map((vertex, index) =>
      distanceToSegment(
        circle.center,
        vertex,
        polygon.vertices[(index + 1) % polygon.vertices.length] ?? vertex
      )
    )
  );

const circleOverlapsPolygon = (
  circle: Circle,
  polygon: ConvexPolygon
): boolean =>
  figureContainsPoint(polygon, circle.center) ||
  nearestEdgeDistance(circle, polygon) < circle.radius - GEOMETRY_TOLERANCE;

export const figuresOverlap = (a: Figure, b: Figure): boolean => {
  switch (a.kind) {
    case 'polygon':
      return b.kind === 'polygon'
        ? polygonsOverlap(a, b)
        : circleOverlapsPolygon(b, a);
    case 'circle':
      return b.kind === 'circle'
        ? circlesOverlap(a, b)
        : circleOverlapsPolygon(a, b);
  }
};
