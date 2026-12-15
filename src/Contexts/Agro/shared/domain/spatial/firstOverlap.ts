import type { Figure } from './Figure.js';
import { figuresOverlap } from './figuresOverlap.js';

export type PlacedFigure = { readonly id: string; readonly figure: Figure };

export const firstOverlap = <T extends PlacedFigure>(
  target: Figure,
  others: readonly T[]
): T | undefined =>
  others.find((other) => figuresOverlap(target, other.figure));
