import type { Vector2D } from './Vector2D.js';

export type ConvexPolygon = {
  readonly kind: 'polygon';
  readonly vertices: readonly Vector2D[];
};

export type Circle = {
  readonly kind: 'circle';
  readonly center: Vector2D;
  readonly radius: number;
};

export type Figure = ConvexPolygon | Circle;

export type ShapeOutline = {
  readonly width: number;
  readonly height: number;
  readonly figure: Figure;
};
