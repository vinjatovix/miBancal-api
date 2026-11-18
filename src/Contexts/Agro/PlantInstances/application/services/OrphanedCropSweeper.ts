import type { AppLogger } from '../../../../shared/plugins/index.js';
import type {
  BedRepository,
  SoftDeletedBedRef
} from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';

export type OrphanedCropSweeperDependencies = {
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  logger: AppLogger;
};

export type OrphanedCropSweepOutcome = {
  beds: number;
  crops: number;
};

/**
 * Outlasts the consumer's retry ladder (5 s + 30 s + 5 min by default; the
 * consumer config rejects longer ones), so the sweep only takes over beds the
 * cascade gave up on, never one still in flight.
 */
export const CASCADE_GRACE_PERIOD_MS = 10 * 60 * 1000;

export class OrphanedCropSweeper {
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly logger: AppLogger;

  constructor({
    bedRepository,
    plantInstanceRepository,
    logger
  }: OrphanedCropSweeperDependencies) {
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.logger = logger;
  }

  async sweep(now: Date = new Date()): Promise<OrphanedCropSweepOutcome> {
    const orphanedBeds =
      await this.bedRepository.findSoftDeletedWithActiveCrops(
        new Date(now.getTime() - CASCADE_GRACE_PERIOD_MS)
      );

    let beds = 0;
    let crops = 0;
    // One bed at a time keeps the sweep's write load on Mongo gentle.
    for (const bed of orphanedBeds) {
      const removedCrops = await this.retireCropsOf(bed);
      // None left: the cascade, or another worker's sweep, got there first.
      if (removedCrops === 0) continue;

      this.logger.warn('Orphaned crops retired by reconciliation sweep', {
        bedId: bed.id,
        removedCrops
      });
      beds += 1;
      crops += removedCrops;
    }

    return { beds, crops };
  }

  private retireCropsOf(bed: SoftDeletedBedRef): Promise<number> {
    return this.plantInstanceRepository.markAllInBedAsRemoved(
      bed.id,
      bed.ownerId,
      bed.deletedAt,
      bed.deletedBy
    );
  }
}
