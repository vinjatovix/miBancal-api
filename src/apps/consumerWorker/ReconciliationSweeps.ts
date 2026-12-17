import type {
  DeletedLocationSweeper,
  DeletedLocationSweepOutcome
} from '../../Contexts/Agro/Locations/application/services/index.js';
import type {
  OrphanedCropSweeper,
  OrphanedCropSweepOutcome
} from '../../Contexts/Agro/PlantInstances/application/services/index.js';
import type { AppLogger } from '../../Contexts/shared/plugins/index.js';
import { createError } from '../../shared/errors/index.js';

export type ReconciliationSweepsDependencies = {
  orphanedCropSweeper: OrphanedCropSweeper;
  deletedLocationSweeper: DeletedLocationSweeper;
  logger: AppLogger;
};

export type ReconciliationSweepOutcome = OrphanedCropSweepOutcome &
  DeletedLocationSweepOutcome;

const asError = (error: unknown): Error =>
  error instanceof Error ? error : createError.internal(String(error));

export class ReconciliationSweeps {
  private readonly orphanedCropSweeper: OrphanedCropSweeper;
  private readonly deletedLocationSweeper: DeletedLocationSweeper;
  private readonly logger: AppLogger;

  constructor({
    orphanedCropSweeper,
    deletedLocationSweeper,
    logger
  }: ReconciliationSweepsDependencies) {
    this.orphanedCropSweeper = orphanedCropSweeper;
    this.deletedLocationSweeper = deletedLocationSweeper;
    this.logger = logger;
  }

  async run(now?: Date): Promise<ReconciliationSweepOutcome> {
    let cropOutcome: OrphanedCropSweepOutcome = { beds: 0, crops: 0 };
    let locationOutcome: DeletedLocationSweepOutcome = {
      locations: 0,
      deletedGreenhouses: 0,
      deletedBeds: 0
    };
    let firstError: Error | undefined;

    try {
      cropOutcome = await this.orphanedCropSweeper.sweep(now);
    } catch (error: unknown) {
      firstError = asError(error);
    }

    try {
      locationOutcome = await this.deletedLocationSweeper.sweep(now);
    } catch (error: unknown) {
      if (firstError === undefined) {
        firstError = asError(error);
      } else {
        // Only the first failure reaches the periodic task's log.
        this.logger.error('Reconciliation sweep failed', error, {
          sweep: 'deletedLocations'
        });
      }
    }

    if (firstError !== undefined) {
      throw firstError;
    }

    return {
      ...cropOutcome,
      ...locationOutcome
    };
  }
}
