import type { Mock } from 'vitest';

import { RemovePlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/RemovePlantInstance.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  createUserId,
  randomUserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import type { EventBus } from '../../../../../../src/Contexts/shared/application/eventBus/index.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { CalendarDate } from '../../../../../../src/shared/domain/value-objects/CalendarDate.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { CropStartLogMock } from '../../__mocks__/CropStartLogMock.js';
import { PlantInstanceRepositoryMock } from '../../__mocks__/PlantInstanceRepositoryMock.js';
import { ThinningLogMock } from '../../__mocks__/ThinningLogMock.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

const BY_MISTAKE = { reason: CropEndReason.MISTAKE } as const;

describe('RemovePlantInstance', () => {
  let bedRepository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let publish: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
  let cropStartLog: CropStartLogMock;
  let thinningLog: ThinningLogMock;
  let useCase: RemovePlantInstance;

  const user: UserSessionInfo = {
    id: random.uuid(),
    username: 'gardener',
    email: random.email(),
    roles: ['user']
  };

  function seedCrop(): PlantInstance {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);
    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id
    });
    plantInstanceRepository.addToStorage(crop);

    return crop;
  }

  beforeEach(() => {
    bedRepository = new BedRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    publish = vi
      .fn<(...args: [DomainEvent[]]) => Promise<void>>()
      .mockResolvedValue();
    const eventBus: EventBus = { publish, subscribe: vi.fn() };
    cropStartLog = new CropStartLogMock();
    thinningLog = new ThinningLogMock();

    useCase = new RemovePlantInstance({
      gardenAccess: gardenAccessOver({
        bedRepository,
        plantInstanceRepository
      }),
      bedRepository,
      plantInstanceRepository,
      unitOfWork,
      eventBus,
      cropStartLog,
      thinningLog,
      clock: () => new Date()
    });
  });

  it('removes crop, increments parent bed version, and marks crop as removed', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id
    });
    plantInstanceRepository.addToStorage(crop);

    await useCase.execute(crop.id, user, [0], BY_MISTAKE);

    const storedCrop = plantInstanceRepository.getStored(crop.id);
    expect(storedCrop?.instanceStatus).toBe(
      PlantInstanceLifecycleStatus.REMOVED
    );
    expect(storedCrop?.removedAt).toBeInstanceOf(Date);

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version + 1);
  });

  it('throws DomainStaleVersionException when expected versions mismatch', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id
    });
    plantInstanceRepository.addToStorage(crop);

    await expect(
      useCase.execute(crop.id, user, [99], BY_MISTAKE)
    ).rejects.toThrow(DomainStaleVersionException);
  });

  it('throws DomainNotFoundException when crop does not exist', async () => {
    await expect(
      useCase.execute(random.uuid(), user, [0], BY_MISTAKE)
    ).rejects.toThrow(DomainNotFoundException);
  });

  it('throws DomainNotFoundException when crop belongs to another user', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const crop = PlantInstanceMother.create({
      userId: randomUserId(),
      bedId: bed.id
    });
    plantInstanceRepository.addToStorage(crop);

    await expect(
      useCase.execute(crop.id, user, [0], BY_MISTAKE)
    ).rejects.toThrow(DomainNotFoundException);
  });

  it('throws DomainConflictException when parent bed has a concurrent version conflict', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id
    });
    plantInstanceRepository.addToStorage(crop);

    vi.spyOn(
      bedRepository,
      'conditionalIncrementVersion'
    ).mockRejectedValueOnce(
      new DomainConflictException('Bed was modified concurrently')
    );

    await expect(
      useCase.execute(crop.id, user, [0], BY_MISTAKE)
    ).rejects.toThrow(DomainConflictException);
  });

  describe('the reason of the removal', () => {
    const seedCropSownOn = (day: string): PlantInstance => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: bed.id,
        sownAt: PlantInstanceMother.sownOn(day)
      });
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    it('stores the reason, the end day and the final growth status', async () => {
      const crop = seedCropSownOn('2026-03-10');

      await useCase.execute(crop.id, user, [0], {
        reason: CropEndReason.HARVESTED,
        endedAt: '2026-09-15'
      });

      const stored = plantInstanceRepository.getStored(crop.id);
      expect(stored?.instanceStatus).toBe(PlantInstanceLifecycleStatus.REMOVED);
      expect(stored?.endReason).toBe(CropEndReason.HARVESTED);
      expect(stored?.endedAt?.toString()).toBe('2026-09-15');
      expect(stored?.growthStatus).toBe(CropGrowthStatus.HARVESTED);
    });

    it.each([
      ['a malformed end day', '2026-02-30'],
      ['an end day before the sowing', '2026-03-09'],
      ['an end day not yet started anywhere', '2999-01-01']
    ])('refuses %s without writing anything', async (_case, endedAt) => {
      const crop = seedCropSownOn('2026-03-10');
      const bed = await bedRepository.findById(crop.bedId);

      const rejection = await useCase
        .execute(crop.id, user, [0], { reason: CropEndReason.DEAD, endedAt })
        .catch((error: unknown) => error);

      expect(rejection).toBeInstanceOf(InvalidArgumentException);
      expect(
        Object.keys((rejection as InvalidArgumentException).errors ?? {})
      ).toEqual(['endedAt']);
      expect(unitOfWork.runCount).toBe(0);
      expect(publish).not.toHaveBeenCalled();
      expect(plantInstanceRepository.getStored(crop.id)?.instanceStatus).toBe(
        PlantInstanceLifecycleStatus.ACTIVE
      );
      expect((await bedRepository.findById(crop.bedId))?.version).toBe(
        bed?.version
      );
    });
  });

  describe('unit of work', () => {
    it('raises the bed version and removes the crop inside one unit', async () => {
      const crop = seedCrop();
      const raiseBed = unitOfWork.trace(
        'raiseBed',
        bedRepository.conditionalIncrementVersion.bind(bedRepository)
      );
      vi.spyOn(bedRepository, 'conditionalIncrementVersion').mockImplementation(
        raiseBed
      );
      const removeCrop = unitOfWork.trace(
        'removeCrop',
        plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
      );
      vi.spyOn(plantInstanceRepository, 'updateWithDiff').mockImplementation(
        removeCrop
      );

      await useCase.execute(crop.id, user, [crop.version], BY_MISTAKE);

      expect(unitOfWork.runCount).toBe(1);
      expect(unitOfWork.tracedCalls).toEqual([
        { name: 'raiseBed', insideUnit: true, unit: 1 },
        { name: 'removeCrop', insideUnit: true, unit: 1 }
      ]);
    });

    it('never opens a unit for a missing crop', async () => {
      await expect(
        useCase.execute(random.uuid(), user, [0], BY_MISTAKE)
      ).rejects.toBeInstanceOf(DomainNotFoundException);

      expect(unitOfWork.runCount).toBe(0);
    });

    it.each([
      ['a missing If-Match', []],
      ['a stale If-Match', [99]]
    ])(
      'never opens a unit for %s',
      async (_case, expectedVersions: number[]) => {
        const crop = seedCrop();

        await expect(
          useCase.execute(crop.id, user, expectedVersions, BY_MISTAKE)
        ).rejects.toBeInstanceOf(DomainStaleVersionException);

        expect(unitOfWork.runCount).toBe(0);
        expect(publish).not.toHaveBeenCalled();
      }
    );
  });

  describe('announcing the removal', () => {
    it('publishes the single removal inside the unit, after the crop write', async () => {
      const crop = seedCrop();
      const removeCrop = unitOfWork.trace(
        'removeCrop',
        plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
      );
      vi.spyOn(plantInstanceRepository, 'updateWithDiff').mockImplementation(
        removeCrop
      );
      publish.mockImplementation(
        unitOfWork.trace('publish', (): Promise<void> => Promise.resolve())
      );

      await useCase.execute(crop.id, user, [crop.version], BY_MISTAKE);

      expect(unitOfWork.tracedCalls).toEqual([
        { name: 'removeCrop', insideUnit: true, unit: 1 },
        { name: 'publish', insideUnit: true, unit: 1 }
      ]);
      expect(publish).toHaveBeenCalledTimes(1);
      const published = publish.mock.calls[0]?.[0] ?? [];
      expect(published).toHaveLength(1);
      expect(published[0]).toBeInstanceOf(PlantInstanceRemoved);
      expect(published[0]?.aggregateId).toBe(crop.id);
      expect(published[0]?.payload).toMatchObject({
        ownerId: user.id,
        reason: CropEndReason.MISTAKE,
        removedBy: user.username
      });
    });

    it('announces the removal again when the unit retries its work', async () => {
      const crop = seedCrop();
      // The mock has no rollback, so a replayed bed raise would conflict.
      vi.spyOn(
        bedRepository,
        'conditionalIncrementVersion'
      ).mockResolvedValue();
      vi.spyOn(unitOfWork, 'run').mockImplementation(async (work) => {
        await work();
        return work();
      });

      await useCase.execute(crop.id, user, [crop.version], BY_MISTAKE);

      expect(
        publish.mock.calls.map(([events]) =>
          events.map((event) => event.aggregateId)
        )
      ).toEqual([[crop.id], [crop.id]]);
    });
  });

  describe('of a crop with a confirmed sowing', () => {
    const confirmedCrop = (): PlantInstance => {
      const bed = BedFactory.fromUser(user);
      const crop = PlantInstanceMother.sownHere({
        userId: createUserId(user.id),
        bedId: bed.id
      });
      bedRepository.addToStorage(bed);
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    it('takes the crop out of the log when it was a mistake, inside the unit of work', async () => {
      const crop = confirmedCrop();
      const follow = unitOfWork.trace(
        'follow',
        cropStartLog.follow.bind(cropStartLog)
      );
      vi.spyOn(cropStartLog, 'follow').mockImplementation(follow);

      await useCase.execute(crop.id, user, [0], BY_MISTAKE);

      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(cropStartLog.reports).toMatchObject([
        {
          ownerId: user.id,
          actor: user.username,
          crops: [
            {
              cropId: crop.id,
              before: { type: 'sowing', bedId: crop.bedId, day: crop.sownAt },
              after: undefined
            }
          ]
        }
      ]);
      expect(
        plantInstanceRepository.getStored(crop.id)?.sownHere
      ).toBeUndefined();
    });

    it.each([
      CropEndReason.HARVESTED,
      CropEndReason.DEAD,
      CropEndReason.NOT_GERMINATED,
      CropEndReason.THINNED
    ] as const)(
      'leaves the log as it is when it ends as %s',
      async (reason) => {
        const crop = confirmedCrop();

        await useCase.execute(crop.id, user, [0], { reason });

        expect(cropStartLog.reports).toEqual([]);
        expect(plantInstanceRepository.getStored(crop.id)?.sownHere).toBe(true);
      }
    );

    it('fails with the log and announces nothing', async () => {
      const failure = new DomainConflictException('busy');
      vi.spyOn(cropStartLog, 'follow').mockRejectedValue(failure);

      await expect(
        useCase.execute(confirmedCrop().id, user, [0], BY_MISTAKE)
      ).rejects.toBe(failure);
    });
  });

  describe('of a bought seedling', () => {
    const storedSeedling = (): PlantInstance => {
      const bed = BedFactory.fromUser(user);
      const crop = PlantInstanceMother.boughtSeedling(
        { plantedAt: '2026-05-10', sownAt: '2026-03-25' },
        { userId: createUserId(user.id), bedId: bed.id }
      );
      bedRepository.addToStorage(bed);
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    it('tells the log that the planting ends when it was a mistake', async () => {
      const crop = storedSeedling();
      const { start } = crop;

      await useCase.execute(crop.id, user, [0], BY_MISTAKE);

      expect(start).toBeDefined();
      expect(cropStartLog.reports.map(({ crops }) => crops)).toEqual([
        [
          {
            cropId: crop.id,
            plantId: crop.plantId,
            before: start,
            after: undefined
          }
        ]
      ]);
    });

    it.each([
      CropEndReason.HARVESTED,
      CropEndReason.DEAD,
      CropEndReason.NOT_GERMINATED,
      CropEndReason.THINNED
    ] as const)('leaves the planting when it ends as %s', async (reason) => {
      await useCase.execute(storedSeedling().id, user, [0], { reason });

      expect(cropStartLog.reports).toEqual([]);
    });
  });

  describe('thinning log', () => {
    it('records in the log when the crop is removed as thinned, inside the unit of work', async () => {
      const crop = seedCrop();
      const record = unitOfWork.trace(
        'record',
        thinningLog.record.bind(thinningLog)
      );
      vi.spyOn(thinningLog, 'record').mockImplementation(record);

      await useCase.execute(crop.id, user, [0], {
        reason: CropEndReason.THINNED,
        endedAt: '2026-06-10'
      });

      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(thinningLog.reports).toMatchObject([
        {
          ownerId: user.id,
          actor: user.username,
          bedId: crop.bedId,
          crops: [
            {
              id: crop.id,
              plantId: crop.plantId,
              endedAt: CalendarDate.parse('2026-06-10', 'endedAt')
            }
          ]
        }
      ]);
    });

    it.each([
      CropEndReason.HARVESTED,
      CropEndReason.DEAD,
      CropEndReason.MISTAKE,
      CropEndReason.NOT_GERMINATED
    ] as const)(
      'does not record in the thinning log when removed as %s',
      async (reason) => {
        const crop = seedCrop();

        await useCase.execute(crop.id, user, [0], { reason });

        expect(thinningLog.reports).toEqual([]);
      }
    );

    it('fails with the thinning log and announces nothing', async () => {
      const crop = seedCrop();
      const failure = new DomainConflictException('busy');
      vi.spyOn(thinningLog, 'record').mockRejectedValue(failure);

      await expect(
        useCase.execute(crop.id, user, [0], {
          reason: CropEndReason.THINNED,
          endedAt: '2026-06-10'
        })
      ).rejects.toBe(failure);

      expect(publish).not.toHaveBeenCalled();
    });
  });
});
