import type { ConvexPolygon, Figure } from './Figure.js';
import { figuresOverlap } from './figuresOverlap.js';
import { figureWithin } from './figureWithin.js';

export type Containment = 'inside' | 'outside' | 'crossing';

// Containment goes first: a figure wholly inside also overlaps.
export const classifyAgainst = (
  inner: Figure,
  outer: ConvexPolygon
): Containment => {
  if (figureWithin(inner, outer)) return 'inside';

  return figuresOverlap(inner, outer) ? 'crossing' : 'outside';
};
