import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import { canvasConflicts } from '../../../Locations/domain/services/canvasConflicts.js';
import {
  firstGreenhouseOverlap,
  placedWalls
} from '../../../Locations/domain/services/canvasRules.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhouseRepository } from '../../domain/repositories/interfaces/GreenhouseRepository.js';
import { settleBedsAgainstGreenhouses } from './settleBedsAgainstGreenhouses.js';

export type GreenhouseCanvasDependencies = {
  greenhouseRepository: GreenhouseRepository;
  bedRepository: BedRepository;
};

/**
 * Applies the canvas rules to a greenhouse about to be written where it is, and
 * returns the beds that the write turns into greenhouse beds.
 */
export const checkGreenhouseOnCanvas = async (
  { greenhouseRepository, bedRepository }: GreenhouseCanvasDependencies,
  greenhouse: Greenhouse,
  actor: string,
  at: Date
): Promise<Bed[]> => {
  const figure = greenhouse.footprint();
  if (figure === undefined) return [];

  const others = placedWalls(
    await greenhouseRepository.findActiveByLocation(
      greenhouse.locationId,
      greenhouse.userId
    )
  ).filter(({ id }) => id !== greenhouse.id);
  const target = { id: greenhouse.id, figure };

  const overlapped = firstGreenhouseOverlap(target, others);
  if (overlapped !== undefined) {
    throw canvasConflicts.greenhouseOverlap({ greenhouseId: overlapped.id });
  }

  return settleBedsAgainstGreenhouses(
    bedRepository,
    {
      locationId: greenhouse.locationId,
      userId: greenhouse.userId,
      walls: [...others, target]
    },
    actor,
    at
  );
};
