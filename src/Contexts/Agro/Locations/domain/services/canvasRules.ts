import { classifyAgainst } from '../../../shared/domain/spatial/classifyAgainst.js';
import type {
  ConvexPolygon,
  Figure
} from '../../../shared/domain/spatial/Figure.js';
import {
  firstOverlap,
  type PlacedFigure
} from '../../../shared/domain/spatial/firstOverlap.js';
import { canvasConflicts } from './canvasConflicts.js';

export type CanvasWall = {
  readonly id: string;
  readonly figure: ConvexPolygon;
};

export type BedPlacement =
  | { readonly kind: 'inside'; readonly greenhouseId: string }
  | { readonly kind: 'outside' }
  | { readonly kind: 'crossing'; readonly greenhouseId: string };

export type Canvas = {
  readonly beds: readonly PlacedFigure[];
  readonly greenhouses: readonly CanvasWall[];
};

type Walled = {
  readonly id: string;
  footprint(): ConvexPolygon | undefined;
};

export const placedWalls = (structures: readonly Walled[]): CanvasWall[] =>
  structures.flatMap((structure) => {
    const figure = structure.footprint();

    return figure === undefined ? [] : [{ id: structure.id, figure }];
  });

export const placeAmongGreenhouses = (
  bedFigure: Figure,
  greenhouses: readonly CanvasWall[]
): BedPlacement => {
  for (const { id, figure } of greenhouses) {
    const containment = classifyAgainst(bedFigure, figure);
    if (containment !== 'outside') {
      return { kind: containment, greenhouseId: id };
    }
  }

  return { kind: 'outside' };
};

export const firstGreenhouseOverlap = (
  target: CanvasWall,
  others: readonly CanvasWall[]
): CanvasWall | undefined =>
  firstOverlap(
    target.figure,
    others.filter(({ id }) => id !== target.id)
  );

const firstOverlappingPair = <T extends PlacedFigure>(
  items: readonly T[]
): [T, T] | undefined => {
  for (const [index, item] of items.entries()) {
    const other = firstOverlap(item.figure, items.slice(index + 1));
    if (other !== undefined) return [item, other];
  }

  return undefined;
};

const assertGreenhousesApart = (greenhouses: readonly CanvasWall[]): void => {
  const pair = firstOverlappingPair(greenhouses);
  if (pair === undefined) return;

  throw canvasConflicts.greenhouseOverlap({
    greenhouseId: pair[0].id,
    otherGreenhouseId: pair[1].id
  });
};

const assertBedsApart = (beds: readonly PlacedFigure[]): void => {
  const pair = firstOverlappingPair(beds);
  if (pair === undefined) return;

  throw canvasConflicts.bedOverlap({
    bedId: pair[0].id,
    otherBedId: pair[1].id
  });
};

/**
 * The beds that lie inside a greenhouse, each with that greenhouse, once the
 * whole canvas has passed every rule; otherwise throws the first conflict.
 */
export const checkCanvas = ({
  beds,
  greenhouses
}: Canvas): Map<string, string> => {
  assertGreenhousesApart(greenhouses);
  assertBedsApart(beds);

  const inside = new Map<string, string>();
  for (const bed of beds) {
    const placement = placeAmongGreenhouses(bed.figure, greenhouses);

    if (placement.kind === 'crossing') {
      throw canvasConflicts.structureBoundary({
        bedId: bed.id,
        greenhouseId: placement.greenhouseId
      });
    }
    if (placement.kind === 'inside') {
      inside.set(bed.id, placement.greenhouseId);
    }
  }

  return inside;
};
