import { CASCADE_GRACE_PERIOD_MS } from '../../../../shared/application/consumers/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { DeletedLocationReader } from '../queries/index.js';
import {
  DeletedLocationSweepFailure,
  type LocationSweepFailureItem
} from './DeletedLocationSweepFailure.js';
import type { LocationContentsCascade } from './LocationContentsCascade.js';

export type DeletedLocationSweeperDependencies = {
  deletedLocationReader: DeletedLocationReader;
  locationContentsCascade: LocationContentsCascade;
  logger: AppLogger;
};

export type DeletedLocationSweepOutcome = {
  locations: number;
  deletedGreenhouses: number;
  deletedBeds: number;
};

export class DeletedLocationSweeper {
  private readonly deletedLocationReader: DeletedLocationReader;
  private readonly locationContentsCascade: LocationContentsCascade;
  private readonly logger: AppLogger;

  constructor({
    deletedLocationReader,
    locationContentsCascade,
    logger
  }: DeletedLocationSweeperDependencies) {
    this.deletedLocationReader = deletedLocationReader;
    this.locationContentsCascade = locationContentsCascade;
    this.logger = logger;
  }

  async sweep(now: Date = new Date()): Promise<DeletedLocationSweepOutcome> {
    const cutoff = new Date(now.getTime() - CASCADE_GRACE_PERIOD_MS);
    const locationsToClean =
      await this.deletedLocationReader.findLocationsWithActiveContents(cutoff);

    let cleanedLocations = 0;
    let totalGreenhouses = 0;
    let totalBeds = 0;
    const failures: LocationSweepFailureItem[] = [];

    for (const location of locationsToClean) {
      try {
        const { deletedGreenhouses, deletedBeds } =
          await this.locationContentsCascade.deleteContentsOf(location);

        if (deletedGreenhouses === 0 && deletedBeds === 0) {
          continue;
        }

        this.logger.warn(
          'Deleted location contents removed by reconciliation sweep',
          {
            locationId: location.id,
            deletedGreenhouses,
            deletedBeds
          }
        );

        cleanedLocations += 1;
        totalGreenhouses += deletedGreenhouses;
        totalBeds += deletedBeds;
      } catch (error: unknown) {
        failures.push({ locationId: location.id, error });
        this.logger.error(
          'Deleted location contents could not be removed by reconciliation sweep',
          error,
          {
            locationId: location.id
          }
        );
      }
    }

    if (failures.length > 0) {
      throw new DeletedLocationSweepFailure(failures);
    }

    return {
      locations: cleanedLocations,
      deletedGreenhouses: totalGreenhouses,
      deletedBeds: totalBeds
    };
  }
}
