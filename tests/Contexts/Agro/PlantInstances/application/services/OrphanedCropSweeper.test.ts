import type {
  BedRepository,
  SoftDeletedBedRef
} from '../../../../../../src/Contexts/Agro/Beds/domain/repositories/interfaces/BedRepository.js';
import { OrphanedCropSweeper } from '../../../../../../src/Contexts/Agro/PlantInstances/application/services/OrphanedCropSweeper.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('OrphanedCropSweeper', () => {
  const findSoftDeletedWithActiveCrops = jest.fn<
    Promise<SoftDeletedBedRef[]>,
    [Date]
  >();
  const markAllInBedAsRemoved = jest.fn<
    Promise<number>,
    [string, string, Date, string]
  >();
  const logger: AppLogger = {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn()
  };

  let sweeper: OrphanedCropSweeper;

  const softDeletedBed = (
    overrides: Partial<SoftDeletedBedRef> = {}
  ): SoftDeletedBedRef => ({
    id: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'gardener',
    deletedAt: new Date('2026-11-17T10:00:00.000Z'),
    ...overrides
  });

  beforeEach(() => {
    jest.clearAllMocks();
    findSoftDeletedWithActiveCrops.mockResolvedValue([]);
    markAllInBedAsRemoved.mockResolvedValue(0);

    sweeper = new OrphanedCropSweeper({
      bedRepository: {
        findSoftDeletedWithActiveCrops
      } as unknown as BedRepository,
      plantInstanceRepository: {
        markAllInBedAsRemoved
      } as unknown as PlantInstanceRepository,
      logger
    });
  });

  it('retires the crops of a soft-deleted bed on behalf of its deleter at its deletion instant', async () => {
    const bed = softDeletedBed();
    findSoftDeletedWithActiveCrops.mockResolvedValue([bed]);
    markAllInBedAsRemoved.mockResolvedValue(4);

    const outcome = await sweeper.sweep();

    expect(markAllInBedAsRemoved).toHaveBeenCalledTimes(1);
    expect(markAllInBedAsRemoved).toHaveBeenCalledWith(
      bed.id,
      bed.ownerId,
      bed.deletedAt,
      bed.deletedBy
    );
    expect(outcome).toEqual({ beds: 1, crops: 4 });
  });

  it('retires every orphaned bed it finds and reports the total of retired crops', async () => {
    const first = softDeletedBed({ deletedBy: 'first-deleter' });
    const second = softDeletedBed({
      deletedBy: 'second-deleter',
      deletedAt: new Date('2026-11-17T11:00:00.000Z')
    });
    findSoftDeletedWithActiveCrops.mockResolvedValue([first, second]);
    markAllInBedAsRemoved.mockResolvedValueOnce(2).mockResolvedValueOnce(5);

    const outcome = await sweeper.sweep();

    expect(markAllInBedAsRemoved.mock.calls).toEqual([
      [first.id, first.ownerId, first.deletedAt, 'first-deleter'],
      [second.id, second.ownerId, second.deletedAt, 'second-deleter']
    ]);
    expect(outcome).toEqual({ beds: 2, crops: 7 });
  });

  it('writes nothing and completes cleanly when no crop is orphaned', async () => {
    const outcome = await sweeper.sweep();

    expect(markAllInBedAsRemoved).not.toHaveBeenCalled();
    expect(outcome).toEqual({ beds: 0, crops: 0 });
  });

  it('leaves beds deleted in the last 10 minutes to the crop cascade consumer', async () => {
    await sweeper.sweep(new Date('2026-11-17T10:00:00.000Z'));

    expect(findSoftDeletedWithActiveCrops).toHaveBeenCalledWith(
      new Date('2026-11-17T09:50:00.000Z')
    );
  });

  it('warns operators about each bed whose crops the asynchronous cascade left active', async () => {
    const bed = softDeletedBed();
    findSoftDeletedWithActiveCrops.mockResolvedValue([bed]);
    markAllInBedAsRemoved.mockResolvedValue(2);

    await sweeper.sweep();

    expect(logger.warn).toHaveBeenCalledWith(
      'Orphaned crops retired by reconciliation sweep',
      expect.objectContaining({ bedId: bed.id, removedCrops: 2 })
    );
  });

  it('neither warns about nor counts a bed whose crops were retired before the sweep reached it', async () => {
    const raced = softDeletedBed({ deletedBy: 'raced-deleter' });
    const orphaned = softDeletedBed({ deletedBy: 'orphaned-deleter' });
    findSoftDeletedWithActiveCrops.mockResolvedValue([raced, orphaned]);
    markAllInBedAsRemoved.mockResolvedValueOnce(0).mockResolvedValueOnce(3);

    const outcome = await sweeper.sweep();

    expect(outcome).toEqual({ beds: 1, crops: 3 });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'Orphaned crops retired by reconciliation sweep',
      expect.objectContaining({ bedId: orphaned.id })
    );
  });

  it('stops and propagates a failure to retire the crops of a bed', async () => {
    const failure = new Error('database connection lost');
    findSoftDeletedWithActiveCrops.mockResolvedValue([
      softDeletedBed(),
      softDeletedBed()
    ]);
    markAllInBedAsRemoved.mockRejectedValueOnce(failure);

    await expect(sweeper.sweep()).rejects.toBe(failure);
    expect(markAllInBedAsRemoved).toHaveBeenCalledTimes(1);
  });
});
