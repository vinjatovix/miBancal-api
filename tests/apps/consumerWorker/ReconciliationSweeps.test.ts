import { ReconciliationSweeps } from '../../../src/apps/consumerWorker/ReconciliationSweeps.js';
import type { DeletedLocationSweeper } from '../../../src/Contexts/Agro/Locations/application/services/index.js';
import type { OrphanedCropSweeper } from '../../../src/Contexts/Agro/PlantInstances/application/services/index.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/index.js';

describe('ReconciliationSweeps', () => {
  const sweepCrops = jest.fn();
  const sweepLocations = jest.fn();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };
  let sweeps: ReconciliationSweeps;

  beforeEach(() => {
    jest.clearAllMocks();
    sweepCrops.mockResolvedValue({ beds: 1, crops: 4 });
    sweepLocations.mockResolvedValue({
      locations: 2,
      deletedGreenhouses: 3,
      deletedBeds: 5
    });

    sweeps = new ReconciliationSweeps({
      orphanedCropSweeper: {
        sweep: sweepCrops
      } as unknown as OrphanedCropSweeper,
      deletedLocationSweeper: {
        sweep: sweepLocations
      } as unknown as DeletedLocationSweeper,
      logger
    });
  });

  it('runs the crop sweep first, then the location sweep', async () => {
    const callOrder: string[] = [];
    sweepCrops.mockImplementation(() => {
      callOrder.push('crops');
      return Promise.resolve({ beds: 1, crops: 2 });
    });
    sweepLocations.mockImplementation(() => {
      callOrder.push('locations');
      return Promise.resolve({
        locations: 1,
        deletedGreenhouses: 1,
        deletedBeds: 1
      });
    });

    await sweeps.run();

    expect(callOrder).toEqual(['crops', 'locations']);
  });

  it('hands the same sweep instant to both sweeps', async () => {
    const now = new Date('2026-12-17T12:00:00.000Z');

    await sweeps.run(now);

    expect(sweepCrops).toHaveBeenCalledWith(now);
    expect(sweepLocations).toHaveBeenCalledWith(now);
  });

  it('merges both outcomes into a single result', async () => {
    const outcome = await sweeps.run();

    expect(outcome).toEqual({
      beds: 1,
      crops: 4,
      locations: 2,
      deletedGreenhouses: 3,
      deletedBeds: 5
    });
  });

  it('runs the location sweep even if the crop sweep fails, and rethrows the crop failure', async () => {
    const cropError = new Error('Crop sweep failed');
    sweepCrops.mockRejectedValue(cropError);

    await expect(sweeps.run()).rejects.toBe(cropError);

    expect(sweepLocations).toHaveBeenCalledTimes(1);
  });

  it('runs the crop sweep and rethrows the location sweep failure when location sweep fails', async () => {
    const locationError = new Error('Location sweep failed');
    sweepLocations.mockRejectedValue(locationError);

    await expect(sweeps.run()).rejects.toBe(locationError);

    expect(sweepCrops).toHaveBeenCalledTimes(1);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('rethrows the crop failure and logs the location failure when both sweeps fail', async () => {
    const cropError = new Error('Crop sweep failed');
    const locationError = new Error('Location sweep failed');
    sweepCrops.mockRejectedValue(cropError);
    sweepLocations.mockRejectedValue(locationError);

    await expect(sweeps.run()).rejects.toBe(cropError);

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Reconciliation sweep failed',
      locationError,
      { sweep: 'deletedLocations' }
    );
  });
});
