import type { Circle, ConvexPolygon, Figure } from './Figure.js';
import { figureContainsPoint } from './figureContainsPoint.js';
import { nearestEdgeDistance } from './figuresOverlap.js';
import { GEOMETRY_TOLERANCE } from './geometryTolerance.js';

const circleWithin = (circle: Circle, outer: ConvexPolygon): boolean =>
  figureContainsPoint(outer, circle.center) &&
  nearestEdgeDistance(circle, outer) >= circle.radius - GEOMETRY_TOLERANCE;

/** Touching the outer wall from inside still counts as within. */
export const figureWithin = (inner: Figure, outer: ConvexPolygon): boolean => {
  switch (inner.kind) {
    case 'polygon':
      return inner.vertices.every((vertex) =>
        figureContainsPoint(outer, vertex)
      );
    case 'circle':
      return circleWithin(inner, outer);
  }
};
