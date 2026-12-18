import type { DeletedLocation } from '../../../../../../src/Contexts/Agro/Locations/application/queries/index.js';
import {
  DeletedLocationSweeper,
  DeletedLocationSweepFailure,
  type LocationContentsCascade,
  type LocationContentsDeletion
} from '../../../../../../src/Contexts/Agro/Locations/application/services/index.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('DeletedLocationSweeper', () => {
  const findLocationsWithActiveContents = jest.fn<
    Promise<readonly DeletedLocation[]>,
    [Date]
  >();
  const deleteContentsOf = jest.fn<
    Promise<LocationContentsDeletion>,
    [DeletedLocation]
  >();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let sweeper: DeletedLocationSweeper;

  const deletedLocation = (
    overrides: Partial<DeletedLocation> = {}
  ): DeletedLocation => ({
    id: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'location-deleter',
    deletedAt: new Date('2026-12-17T10:00:00.000Z'),
    ...overrides
  });

  beforeEach(() => {
    jest.clearAllMocks();
    findLocationsWithActiveContents.mockResolvedValue([]);
    deleteContentsOf.mockResolvedValue({
      deletedGreenhouses: 0,
      deletedBeds: 0
    });

    sweeper = new DeletedLocationSweeper({
      deletedLocationReader: {
        findLocationsWithActiveContents
      },
      locationContentsCascade: {
        deleteContentsOf
      } as unknown as LocationContentsCascade,
      logger
    });
  });

  it('asks the reader for locations deleted before now - CASCADE_GRACE_PERIOD_MS (10 min)', async () => {
    const now = new Date('2026-12-17T12:00:00.000Z');

    await sweeper.sweep(now);

    expect(findLocationsWithActiveContents).toHaveBeenCalledWith(
      new Date('2026-12-17T11:50:00.000Z')
    );
  });

  it('calls deleteContentsOf once per location and reports the totals', async () => {
    const first = deletedLocation({ id: 'loc-1' });
    const second = deletedLocation({ id: 'loc-2' });
    findLocationsWithActiveContents.mockResolvedValue([first, second]);
    deleteContentsOf
      .mockResolvedValueOnce({ deletedGreenhouses: 2, deletedBeds: 3 })
      .mockResolvedValueOnce({ deletedGreenhouses: 1, deletedBeds: 0 });

    const outcome = await sweeper.sweep();

    expect(deleteContentsOf).toHaveBeenCalledTimes(2);
    expect(deleteContentsOf).toHaveBeenNthCalledWith(1, first);
    expect(deleteContentsOf).toHaveBeenNthCalledWith(2, second);
    expect(outcome).toEqual({
      locations: 2,
      deletedGreenhouses: 3,
      deletedBeds: 3
    });
  });

  it('logs a warning for each location that had items removed, and nothing when zero items were deleted', async () => {
    const cleaned = deletedLocation({ id: 'loc-cleaned' });
    const empty = deletedLocation({ id: 'loc-empty' });
    findLocationsWithActiveContents.mockResolvedValue([cleaned, empty]);
    deleteContentsOf
      .mockResolvedValueOnce({ deletedGreenhouses: 1, deletedBeds: 2 })
      .mockResolvedValueOnce({ deletedGreenhouses: 0, deletedBeds: 0 });

    const outcome = await sweeper.sweep();

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'Deleted location contents removed by reconciliation sweep',
      {
        locationId: cleaned.id,
        deletedGreenhouses: 1,
        deletedBeds: 2
      }
    );
    expect(outcome).toEqual({
      locations: 1,
      deletedGreenhouses: 1,
      deletedBeds: 2
    });
  });

  it('logs an error on failure, continues with other locations, and throws DeletedLocationSweepFailure after the loop', async () => {
    const first = deletedLocation({ id: 'loc-fail' });
    const second = deletedLocation({ id: 'loc-ok' });
    const failureError = new Error('Cascade transaction failed');
    findLocationsWithActiveContents.mockResolvedValue([first, second]);
    deleteContentsOf
      .mockRejectedValueOnce(failureError)
      .mockResolvedValueOnce({ deletedGreenhouses: 1, deletedBeds: 1 });

    await expect(sweeper.sweep()).rejects.toThrow(DeletedLocationSweepFailure);

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Deleted location contents could not be removed by reconciliation sweep',
      failureError,
      {
        locationId: first.id
      }
    );
    expect(deleteContentsOf).toHaveBeenCalledTimes(2);
    expect(deleteContentsOf).toHaveBeenNthCalledWith(2, second);
  });

  it('returns zeros and writes nothing when no location needs cleanup', async () => {
    const outcome = await sweeper.sweep();

    expect(deleteContentsOf).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      locations: 0,
      deletedGreenhouses: 0,
      deletedBeds: 0
    });
  });
});
