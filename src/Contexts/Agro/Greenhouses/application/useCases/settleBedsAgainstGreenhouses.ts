import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import { canvasConflicts } from '../../../Locations/domain/services/canvasConflicts.js';
import {
  type CanvasWall,
  placeAmongGreenhouses
} from '../../../Locations/domain/services/canvasRules.js';

export type CanvasScope = {
  readonly locationId: string;
  readonly userId: string;
  readonly walls: readonly CanvasWall[];
};

const entersGreenhouse = (
  bed: Bed,
  walls: readonly CanvasWall[],
  actor: string,
  at: Date
): boolean => {
  if (bed.position === undefined) return false;

  const placement = placeAmongGreenhouses(
    bed.footprintAt(bed.position, bed.rotation ?? 0),
    walls
  );

  if (placement.kind === 'crossing') {
    throw canvasConflicts.structureBoundary({
      bedId: bed.id,
      greenhouseId: placement.greenhouseId
    });
  }
  if (placement.kind === 'outside' || bed.environment === 'greenhouse') {
    return false;
  }

  bed.enterGreenhouse(actor, at);
  return true;
};

/**
 * Checks every placed bed of the location against the walls a greenhouse write
 * leaves, and returns the ones that became greenhouse beds, still unwritten.
 */
export const settleBedsAgainstGreenhouses = async (
  bedRepository: BedRepository,
  { locationId, userId, walls }: CanvasScope,
  actor: string,
  at: Date
): Promise<Bed[]> => {
  const beds = await bedRepository.findByUserId(userId, { locationId });

  return beds.filter((bed) => entersGreenhouse(bed, walls, actor, at));
};
