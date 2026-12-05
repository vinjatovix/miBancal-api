import type { OrphanedCropBed } from '../../../../../../src/Contexts/Agro/PlantInstances/application/queries/index.js';
import {
  OrphanedCropSweeper,
  OrphanedCropSweepFailure
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/services/index.js';
import type { PlantInstanceRepository } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { AppLogger } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { random } from '../../../../shared/fixtures/random.js';

describe('OrphanedCropSweeper', () => {
  const findBedsWithOrphanedCrops = jest.fn<
    Promise<readonly OrphanedCropBed[]>,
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
    overrides: Partial<OrphanedCropBed> = {}
  ): OrphanedCropBed => ({
    id: random.uuid(),
    ownerId: random.uuid(),
    deletedBy: 'gardener',
    deletedAt: new Date('2026-11-17T10:00:00.000Z'),
    ...overrides
  });

  beforeEach(() => {
    jest.clearAllMocks();
    findBedsWithOrphanedCrops.mockResolvedValue([]);
    markAllInBedAsRemoved.mockResolvedValue(0);

    sweeper = new OrphanedCropSweeper({
      orphanedCropReader: {
        findBedsWithOrphanedCrops
      },
      plantInstanceRepository: {
        markAllInBedAsRemoved
      } as unknown as PlantInstanceRepository,
      logger
    });
  });

  it('retires the crops of a soft-deleted bed on behalf of its deleter at its deletion instant', async () => {
    const bed = softDeletedBed();
    findBedsWithOrphanedCrops.mockResolvedValue([bed]);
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
    findBedsWithOrphanedCrops.mockResolvedValue([first, second]);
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

    expect(findBedsWithOrphanedCrops).toHaveBeenCalledWith(
      new Date('2026-11-17T09:50:00.000Z')
    );
  });

  it('warns operators about each bed whose crops the asynchronous cascade left active', async () => {
    const bed = softDeletedBed();
    findBedsWithOrphanedCrops.mockResolvedValue([bed]);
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
    findBedsWithOrphanedCrops.mockResolvedValue([raced, orphaned]);
    markAllInBedAsRemoved.mockResolvedValueOnce(0).mockResolvedValueOnce(3);

    const outcome = await sweeper.sweep();

    expect(outcome).toEqual({ beds: 1, crops: 3 });
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'Orphaned crops retired by reconciliation sweep',
      expect.objectContaining({ bedId: orphaned.id })
    );
  });

  it('retires preceding and following beds when one bed fails', async () => {
    const first = softDeletedBed({ deletedBy: 'first' });
    const second = softDeletedBed({ deletedBy: 'second' });
    const third = softDeletedBed({ deletedBy: 'third' });
    const failure = new Error('lock timeout on second bed');

    findBedsWithOrphanedCrops.mockResolvedValue([first, second, third]);
    markAllInBedAsRemoved
      .mockResolvedValueOnce(2)
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(3);

    let thrownError: unknown;
    try {
      await sweeper.sweep();
    } catch (error: unknown) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(OrphanedCropSweepFailure);
    expect(thrownError).toMatchObject({
      failures: [{ bedId: second.id, error: failure }]
    });
    expect(markAllInBedAsRemoved).toHaveBeenCalledTimes(3);
    expect(logger.warn).toHaveBeenCalledWith(
      'Orphaned crops retired by reconciliation sweep',
      expect.objectContaining({ bedId: first.id, removedCrops: 2 })
    );
    expect(logger.warn).toHaveBeenCalledWith(
      'Orphaned crops retired by reconciliation sweep',
      expect.objectContaining({ bedId: third.id, removedCrops: 3 })
    );
    expect(logger.error).toHaveBeenCalledWith(
      'Orphaned crops could not be retired by reconciliation sweep',
      failure,
      { bedId: second.id }
    );
  });

  it('rejects with a summary of every failed bed when every bed fails', async () => {
    const first = softDeletedBed({ deletedBy: 'first' });
    const second = softDeletedBed({ deletedBy: 'second' });
    const failure1 = new Error('db error 1');
    const failure2 = new Error('db error 2');

    findBedsWithOrphanedCrops.mockResolvedValue([first, second]);
    markAllInBedAsRemoved
      .mockRejectedValueOnce(failure1)
      .mockRejectedValueOnce(failure2);

    let thrownError: unknown;
    try {
      await sweeper.sweep();
    } catch (error: unknown) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(OrphanedCropSweepFailure);
    expect(thrownError).toMatchObject({
      failures: [
        { bedId: first.id, error: failure1 },
        { bedId: second.id, error: failure2 }
      ]
    });
    expect(logger.error).toHaveBeenCalledWith(
      'Orphaned crops could not be retired by reconciliation sweep',
      failure1,
      { bedId: first.id }
    );
    expect(logger.error).toHaveBeenCalledWith(
      'Orphaned crops could not be retired by reconciliation sweep',
      failure2,
      { bedId: second.id }
    );
  });

  it('propagates a failure of the orphaned-crop lookup without attempting any crop retirement', async () => {
    const lookupError = new Error('lookup connection failed');
    findBedsWithOrphanedCrops.mockRejectedValue(lookupError);

    await expect(sweeper.sweep()).rejects.toBe(lookupError);

    expect(markAllInBedAsRemoved).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });
});
