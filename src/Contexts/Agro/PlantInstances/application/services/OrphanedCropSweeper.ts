import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type { OrphanedCropBed, OrphanedCropReader } from '../queries/index.js';
import {
  type OrphanedBedFailure,
  OrphanedCropSweepFailure
} from './OrphanedCropSweepFailure.js';

export type OrphanedCropSweeperDependencies = {
  orphanedCropReader: OrphanedCropReader;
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
  private readonly orphanedCropReader: OrphanedCropReader;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly logger: AppLogger;

  constructor({
    orphanedCropReader,
    plantInstanceRepository,
    logger
  }: OrphanedCropSweeperDependencies) {
    this.orphanedCropReader = orphanedCropReader;
    this.plantInstanceRepository = plantInstanceRepository;
    this.logger = logger;
  }

  async sweep(now: Date = new Date()): Promise<OrphanedCropSweepOutcome> {
    const orphanedBeds =
      await this.orphanedCropReader.findBedsWithOrphanedCrops(
        new Date(now.getTime() - CASCADE_GRACE_PERIOD_MS)
      );

    let beds = 0;
    let crops = 0;
    const failures: OrphanedBedFailure[] = [];

    // One bed at a time keeps the sweep's write load on Mongo gentle.
    for (const bed of orphanedBeds) {
      try {
        const removedCrops = await this.retireCropsOf(bed);
        // None left: the cascade, or another worker's sweep, got there first.
        if (removedCrops === 0) continue;

        this.logger.warn('Orphaned crops retired by reconciliation sweep', {
          bedId: bed.id,
          removedCrops
        });
        beds += 1;
        crops += removedCrops;
      } catch (error: unknown) {
        failures.push({ bedId: bed.id, error });
        this.logger.error(
          'Orphaned crops could not be retired by reconciliation sweep',
          error,
          {
            bedId: bed.id
          }
        );
      }
    }

    if (failures.length > 0) {
      throw new OrphanedCropSweepFailure(failures);
    }

    return { beds, crops };
  }

  private retireCropsOf(bed: OrphanedCropBed): Promise<number> {
    return this.plantInstanceRepository.markAllInBedAsRemoved(
      bed.id,
      bed.ownerId,
      bed.deletedAt,
      bed.deletedBy
    );
  }
}
