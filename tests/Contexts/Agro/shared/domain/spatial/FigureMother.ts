import type {
  Circle,
  ConvexPolygon
} from '../../../../../../src/Contexts/Agro/shared/domain/spatial/Figure.js';
import { Vector2D } from '../../../../../../src/Contexts/Agro/shared/domain/spatial/Vector2D.js';

export const FigureMother = {
  rectangle(
    origin: { x: number; y: number },
    width: number,
    height: number,
    rotationDegrees = 0
  ): ConvexPolygon {
    const originVector = new Vector2D(origin.x, origin.y);
    return {
      kind: 'polygon',
      vertices: [
        new Vector2D(0, 0),
        new Vector2D(width, 0),
        new Vector2D(width, height),
        new Vector2D(0, height)
      ].map((vertex) => vertex.rotate(rotationDegrees).add(originVector))
    };
  },

  reversed(polygon: ConvexPolygon): ConvexPolygon {
    return { kind: 'polygon', vertices: [...polygon.vertices].reverse() };
  },

  circle(center: { x: number; y: number }, radius: number): Circle {
    return {
      kind: 'circle',
      center: new Vector2D(center.x, center.y),
      radius
    };
  }
};
