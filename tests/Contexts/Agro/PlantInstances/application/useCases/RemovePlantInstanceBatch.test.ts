import type { Mock } from 'vitest';

import { RemovePlantInstanceBatch } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/RemovePlantInstanceBatch.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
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
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { CropStartLogMock } from '../../__mocks__/CropStartLogMock.js';
import { PlantInstanceRepositoryMock } from '../../__mocks__/PlantInstanceRepositoryMock.js';
import { ThinningLogMock } from '../../__mocks__/ThinningLogMock.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

const BY_MISTAKE = { reason: CropEndReason.MISTAKE } as const;

describe('RemovePlantInstanceBatch', () => {
  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let publish: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
  let cropStartLog: CropStartLogMock;
  let thinningLog: ThinningLogMock;
  let useCase: RemovePlantInstanceBatch;

  const user: UserSessionInfo = {
    id: random.uuid(),
    username: 'gardener',
    email: random.email(),
    roles: ['user']
  };

  beforeEach(() => {
    bedRepository = new BedRepositoryMock();
    plantRepository = new PlantRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    publish = vi
      .fn<(...args: [DomainEvent[]]) => Promise<void>>()
      .mockResolvedValue();
    const eventBus: EventBus = { publish, subscribe: vi.fn() };
    cropStartLog = new CropStartLogMock();
    thinningLog = new ThinningLogMock();

    useCase = new RemovePlantInstanceBatch({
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

  it('marks multiple crops in a bed as removed and increments bed version', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop1 = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 0
    });
    const crop2 = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 1
    });
    plantInstanceRepository.addToStorage(crop1);
    plantInstanceRepository.addToStorage(crop2);

    const input = {
      items: [
        { id: crop1.id, version: 0, ...BY_MISTAKE },
        { id: crop2.id, version: 1, ...BY_MISTAKE }
      ]
    };

    await useCase.execute(input, user);

    const storedCrop1 = plantInstanceRepository.getStored(crop1.id);
    const storedCrop2 = plantInstanceRepository.getStored(crop2.id);

    expect(storedCrop1?.instanceStatus).toBe(
      PlantInstanceLifecycleStatus.REMOVED
    );
    expect(storedCrop1?.removedAt).toBeDefined();

    expect(storedCrop2?.instanceStatus).toBe(
      PlantInstanceLifecycleStatus.REMOVED
    );
    expect(storedCrop2?.removedAt).toBeDefined();

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version + 1);
  });

  it('marks crops as removed and raises bed version inside one unit of work', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop1 = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 0
    });
    plantInstanceRepository.addToStorage(crop1);

    const raiseBed = unitOfWork.trace(
      'raiseBed',
      bedRepository.conditionalIncrementVersion.bind(bedRepository)
    );
    vi.spyOn(bedRepository, 'conditionalIncrementVersion').mockImplementation(
      raiseBed
    );

    const updateWithDiff = unitOfWork.trace(
      'updateWithDiff',
      plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
    );
    vi.spyOn(plantInstanceRepository, 'updateWithDiff').mockImplementation(
      updateWithDiff
    );

    await useCase.execute(
      {
        items: [{ id: crop1.id, version: 0, ...BY_MISTAKE }]
      },
      user
    );

    expect(unitOfWork.runCount).toBe(1);
    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'raiseBed', insideUnit: true, unit: 1 },
      { name: 'updateWithDiff', insideUnit: true, unit: 1 }
    ]);
  });

  it('rejects with DomainNotFoundException if any requested crop is missing', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id
    });
    plantInstanceRepository.addToStorage(crop);

    const missingId = random.uuid();

    await expect(
      useCase.execute(
        {
          items: [
            { id: crop.id, version: 0, ...BY_MISTAKE },
            { id: missingId, version: 0, ...BY_MISTAKE }
          ]
        },
        user
      )
    ).rejects.toThrow(DomainNotFoundException);

    const storedCrop = plantInstanceRepository.getStored(crop.id);
    expect(storedCrop?.instanceStatus).toBe(
      PlantInstanceLifecycleStatus.ACTIVE
    );
    expect(storedCrop?.removedAt).toBeUndefined();
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('rejects with InvalidArgumentException if crops belong to multiple beds', async () => {
    const bed1 = BedFactory.fromUser(user);
    const bed2 = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed1);
    bedRepository.addToStorage(bed2);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop1 = PlantInstanceMother.create({
      bedId: bed1.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 0
    });
    const crop2 = PlantInstanceMother.create({
      bedId: bed2.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 0
    });
    plantInstanceRepository.addToStorage(crop1);
    plantInstanceRepository.addToStorage(crop2);

    await expect(
      useCase.execute(
        {
          items: [
            { id: crop1.id, version: 0, ...BY_MISTAKE },
            { id: crop2.id, version: 0, ...BY_MISTAKE }
          ]
        },
        user
      )
    ).rejects.toThrow(InvalidArgumentException);

    const storedCrop1 = plantInstanceRepository.getStored(crop1.id);
    const storedCrop2 = plantInstanceRepository.getStored(crop2.id);
    expect(storedCrop1?.instanceStatus).toBe(
      PlantInstanceLifecycleStatus.ACTIVE
    );
    expect(storedCrop2?.instanceStatus).toBe(
      PlantInstanceLifecycleStatus.ACTIVE
    );
    const storedBed1 = await bedRepository.findById(bed1.id);
    const storedBed2 = await bedRepository.findById(bed2.id);
    expect(storedBed1?.version).toBe(bed1.version);
    expect(storedBed2?.version).toBe(bed2.version);
  });

  it('rejects with DomainStaleVersionException when a crop version does not match', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 2
    });
    plantInstanceRepository.addToStorage(crop);

    await expect(
      useCase.execute(
        {
          items: [{ id: crop.id, version: 1, ...BY_MISTAKE }]
        },
        user
      )
    ).rejects.toThrow(DomainStaleVersionException);

    const storedCrop = plantInstanceRepository.getStored(crop.id);
    expect(storedCrop?.instanceStatus).toBe(
      PlantInstanceLifecycleStatus.ACTIVE
    );
    expect(storedCrop?.removedAt).toBeUndefined();
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  describe('the reason of each removal', () => {
    const seedCropsSownOn = (
      day: string,
      count: number
    ): { bedId: string; cropIds: string[]; bedVersion: number } => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crops = Array.from({ length: count }, () =>
        PlantInstanceMother.create({
          bedId: bed.id,
          userId: createUserId(user.id),
          sownAt: PlantInstanceMother.sownOn(day)
        })
      );
      crops.forEach((crop) => plantInstanceRepository.addToStorage(crop));

      return {
        bedId: bed.id,
        cropIds: crops.map((crop) => crop.id),
        bedVersion: bed.version
      };
    };

    it('stores the reason of each crop and raises the bed version once', async () => {
      const {
        bedId,
        cropIds: [harvestedId = '', deadId = '', mistakenId = ''],
        bedVersion
      } = seedCropsSownOn('2026-03-10', 3);

      await useCase.execute(
        {
          items: [
            {
              id: harvestedId,
              version: 0,
              reason: CropEndReason.HARVESTED,
              endedAt: '2026-09-15'
            },
            {
              id: deadId,
              version: 0,
              reason: CropEndReason.DEAD,
              endedAt: '2026-08-01'
            },
            { id: mistakenId, version: 0, reason: CropEndReason.MISTAKE }
          ]
        },
        user
      );

      const ending = (id: string) => {
        const crop = plantInstanceRepository.getStored(id);

        return [crop?.endReason, crop?.endedAt?.toString(), crop?.growthStatus];
      };
      expect(ending(harvestedId)).toEqual([
        CropEndReason.HARVESTED,
        '2026-09-15',
        CropGrowthStatus.HARVESTED
      ]);
      expect(ending(deadId)).toEqual([
        CropEndReason.DEAD,
        '2026-08-01',
        CropGrowthStatus.DEAD
      ]);
      expect(ending(mistakenId)).toEqual([
        CropEndReason.MISTAKE,
        undefined,
        CropGrowthStatus.PLANTED
      ]);
      expect((await bedRepository.findById(bedId))?.version).toBe(
        bedVersion + 1
      );
    });

    it.each([
      ['a malformed end day', '2026-02-30'],
      ['an end day before the sowing', '2026-03-09'],
      ['an end day not yet started anywhere', '2999-01-01']
    ])(
      'refuses the whole batch for %s naming the item',
      async (_case, endedAt) => {
        const {
          bedId,
          cropIds: [firstId = '', secondId = ''],
          bedVersion
        } = seedCropsSownOn('2026-03-10', 2);
        const writes = vi.spyOn(plantInstanceRepository, 'updateWithDiff');

        const rejection = await useCase
          .execute(
            {
              items: [
                { id: firstId, version: 0, reason: CropEndReason.DEAD },
                {
                  id: secondId,
                  version: 0,
                  reason: CropEndReason.HARVESTED,
                  endedAt
                }
              ]
            },
            user
          )
          .catch((error: unknown) => error);

        expect(rejection).toBeInstanceOf(InvalidArgumentException);
        expect(
          Object.keys((rejection as InvalidArgumentException).errors ?? {})
        ).toEqual(['items.1.endedAt']);
        expect(unitOfWork.runCount).toBe(0);
        expect(writes).not.toHaveBeenCalled();
        expect(publish).not.toHaveBeenCalled();
        expect((await bedRepository.findById(bedId))?.version).toBe(bedVersion);
      }
    );
  });

  describe('announcing the removals', () => {
    const seedCrops = (count: number): PlantInstance[] => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crops = Array.from({ length: count }, () =>
        PlantInstanceMother.create({
          bedId: bed.id,
          userId: createUserId(user.id),
          sownAt: PlantInstanceMother.sownOn('2026-03-10')
        })
      );
      crops.forEach((crop) => plantInstanceRepository.addToStorage(crop));

      return crops;
    };

    it('publishes one removal per crop with its own reason inside the unit, after the writes', async () => {
      const crops = seedCrops(3);
      const reasons = [
        CropEndReason.HARVESTED,
        CropEndReason.DEAD,
        CropEndReason.MISTAKE
      ] as const;
      const updateWithDiff = unitOfWork.trace(
        'updateWithDiff',
        plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
      );
      vi.spyOn(plantInstanceRepository, 'updateWithDiff').mockImplementation(
        updateWithDiff
      );
      publish.mockImplementation(
        unitOfWork.trace('publish', (): Promise<void> => Promise.resolve())
      );

      await useCase.execute(
        {
          items: crops.map((crop, index) => ({
            id: crop.id,
            version: crop.version,
            reason: reasons[index] ?? CropEndReason.MISTAKE
          }))
        },
        user
      );

      expect(unitOfWork.tracedCalls.map(({ name }) => name)).toEqual([
        'updateWithDiff',
        'updateWithDiff',
        'updateWithDiff',
        'publish'
      ]);
      expect(unitOfWork.tracedCalls.every(({ insideUnit }) => insideUnit)).toBe(
        true
      );
      expect(publish).toHaveBeenCalledTimes(1);
      const published = publish.mock.calls[0]?.[0] ?? [];
      expect(
        published.every((event) => event instanceof PlantInstanceRemoved)
      ).toBe(true);
      expect(
        published.map((event) => [
          event.aggregateId,
          (event as PlantInstanceRemoved).payload.reason
        ])
      ).toEqual(crops.map((crop, index) => [crop.id, reasons[index]]));
    });

    it('announces every removal again when the unit retries its work', async () => {
      const crops = seedCrops(2);
      // The mock has no rollback, so a replayed bed raise would conflict.
      vi.spyOn(
        bedRepository,
        'conditionalIncrementVersion'
      ).mockResolvedValue();
      vi.spyOn(unitOfWork, 'run').mockImplementation(async (work) => {
        await work();
        return work();
      });

      await useCase.execute(
        {
          items: crops.map((crop) => ({
            id: crop.id,
            version: crop.version,
            reason: CropEndReason.DEAD
          }))
        },
        user
      );

      const cropIds = crops.map((crop) => crop.id);
      expect(
        publish.mock.calls.map(([events]) =>
          events.map((event) => event.aggregateId)
        )
      ).toEqual([cropIds, cropIds]);
    });
  });

  it('takes out of the log at once the confirmed crops removed as a mistake', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);
    const [mistaken, harvested, unconfirmed] = [true, true, false].map(
      (confirmed) => {
        const crop = PlantInstanceMother.create({
          userId: createUserId(user.id),
          bedId: bed.id,
          ...(confirmed && { sownHere: true })
        });
        plantInstanceRepository.addToStorage(crop);

        return crop;
      }
    );
    const follow = unitOfWork.trace(
      'follow',
      cropStartLog.follow.bind(cropStartLog)
    );
    vi.spyOn(cropStartLog, 'follow').mockImplementation(follow);

    await useCase.execute(
      {
        items: [
          { id: mistaken!.id, version: 0, ...BY_MISTAKE },
          { id: harvested!.id, version: 0, reason: CropEndReason.HARVESTED },
          { id: unconfirmed!.id, version: 0, ...BY_MISTAKE }
        ]
      },
      user
    );

    expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
    expect(
      cropStartLog.reports.map(({ crops }) => crops.map(({ cropId }) => cropId))
    ).toEqual([[mistaken!.id]]);
  });

  it('ends in the log only the plantings removed as a mistake', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);
    const endings = [
      CropEndReason.MISTAKE,
      CropEndReason.HARVESTED,
      CropEndReason.DEAD,
      CropEndReason.NOT_GERMINATED,
      CropEndReason.THINNED
    ] as const;
    const crops = endings.map((reason) => {
      const crop = PlantInstanceMother.boughtSeedling(
        { plantedAt: '2026-05-10', sownAt: '2026-03-25' },
        { userId: createUserId(user.id), bedId: bed.id }
      );
      plantInstanceRepository.addToStorage(crop);

      return { crop, reason };
    });

    await useCase.execute(
      {
        items: crops.map(({ crop, reason }) => ({
          id: crop.id,
          version: 0,
          reason
        }))
      },
      user
    );

    expect(cropStartLog.reports.map((report) => report.crops)).toMatchObject([
      [
        {
          cropId: crops[0]!.crop.id,
          before: { type: 'seedlingPlanting' },
          after: undefined
        }
      ]
    ]);
    expect(cropStartLog.reports[0]?.crops).toHaveLength(1);
  });

  describe('thinning log', () => {
    it('records only thinned crops in the thinning log, inside the unit of work', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const [thinned1, harvested, thinned2] = [0, 1, 2].map(() => {
        const crop = PlantInstanceMother.create({
          userId: createUserId(user.id),
          bedId: bed.id
        });
        plantInstanceRepository.addToStorage(crop);
        return crop;
      });
      const record = unitOfWork.trace(
        'record',
        thinningLog.record.bind(thinningLog)
      );
      vi.spyOn(thinningLog, 'record').mockImplementation(record);

      await useCase.execute(
        {
          items: [
            {
              id: thinned1!.id,
              version: 0,
              reason: CropEndReason.THINNED,
              endedAt: '2026-06-10'
            },
            { id: harvested!.id, version: 0, reason: CropEndReason.HARVESTED },
            {
              id: thinned2!.id,
              version: 0,
              reason: CropEndReason.THINNED,
              endedAt: '2026-06-11'
            }
          ]
        },
        user
      );

      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(thinningLog.reports).toMatchObject([
        {
          ownerId: user.id,
          actor: user.username,
          bedId: bed.id,
          crops: [
            {
              id: thinned1!.id,
              endedAt: CalendarDate.parse('2026-06-10', 'endedAt')
            },
            {
              id: thinned2!.id,
              endedAt: CalendarDate.parse('2026-06-11', 'endedAt')
            }
          ]
        }
      ]);
    });

    it('does not call the thinning log when no items are thinned', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: bed.id
      });
      plantInstanceRepository.addToStorage(crop);

      await useCase.execute(
        {
          items: [{ id: crop.id, version: 0, reason: CropEndReason.HARVESTED }]
        },
        user
      );

      expect(thinningLog.reports).toEqual([]);
    });

    it('fails with the thinning log and announces nothing', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: bed.id
      });
      plantInstanceRepository.addToStorage(crop);
      const failure = new DomainConflictException('busy');
      vi.spyOn(thinningLog, 'record').mockRejectedValue(failure);

      await expect(
        useCase.execute(
          {
            items: [
              {
                id: crop.id,
                version: 0,
                reason: CropEndReason.THINNED,
                endedAt: '2026-06-10'
              }
            ]
          },
          user
        )
      ).rejects.toBe(failure);

      expect(publish).not.toHaveBeenCalled();
    });
  });
});
