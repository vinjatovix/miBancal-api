import {
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { Greenhouse } from '../../../Greenhouses/domain/entities/Greenhouse.js';
import type { PlacedFigure } from '../../../shared/domain/spatial/firstOverlap.js';
import type { CanvasWall } from '../../domain/services/canvasRules.js';
import type { LayoutPlacementItem } from './types/UpdateLocationLayoutDto.js';

export type Placement<T> = {
  readonly target: T;
  readonly item: LayoutPlacementItem;
};

/** Each item with the bed or greenhouse of the location it names. */
export const matchPlacements = <T extends { readonly id: string }>(
  stored: readonly T[],
  items: readonly LayoutPlacementItem[],
  entity: 'Bed' | 'Greenhouse'
): Placement<T>[] => {
  if (new Set(items.map(({ id }) => id)).size !== items.length) {
    throw new InvalidArgumentException(`${entity} ids must be unique`);
  }

  const byId = new Map<string, T>(stored.map((each) => [each.id, each]));

  return items.map((item) => {
    const target = byId.get(item.id);
    if (target === undefined) {
      throw new DomainNotFoundException(`${entity} not found: ${item.id}`);
    }

    return { target, item };
  });
};

const itemsById = <T extends { readonly id: string }>(
  placements: readonly Placement<T>[]
): Map<string, LayoutPlacementItem> =>
  new Map(placements.map(({ item }) => [item.id, item]));

export const resultingBedFigures = (
  beds: readonly Bed[],
  placements: readonly Placement<Bed>[]
): PlacedFigure[] => {
  const requested = itemsById(placements);

  return beds.flatMap((bed) => {
    const item = requested.get(bed.id);
    const position = item === undefined ? bed.position : item.position;
    if (!position) return [];

    const rotation = item?.rotation ?? bed.rotation ?? 0;

    return [{ id: bed.id, figure: bed.footprintAt(position, rotation) }];
  });
};

export const resultingWalls = (
  greenhouses: readonly Greenhouse[],
  placements: readonly Placement<Greenhouse>[]
): CanvasWall[] => {
  const requested = itemsById(placements);

  return greenhouses.flatMap((greenhouse) => {
    const item = requested.get(greenhouse.id);
    const position = item === undefined ? greenhouse.position : item.position;
    if (!position) return [];

    const rotation = item?.rotation ?? greenhouse.rotation;

    return [
      {
        id: greenhouse.id,
        figure: greenhouse.footprintAt(position, rotation)
      }
    ];
  });
};
