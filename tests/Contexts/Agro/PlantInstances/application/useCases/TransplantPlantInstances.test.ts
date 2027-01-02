import type { Mock, MockInstance } from 'vitest';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedType } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import type { CropMove } from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/CropMoveFollower.js';
import type { CropMoveReport } from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/CropMoveLog.js';
import {
  TransplantPlantInstances,
  type TransplantPlantInstanceItemInput
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/TransplantPlantInstances.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropGrowthStatus,
  type PlantInstancePrimitives
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceTransplanted } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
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
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { Coordinates } from '../../../../../../src/shared/domain/value-objects/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { CropMoveLogMock } from '../../__mocks__/CropMoveLogMock.js';
import { PlantInstanceRepositoryMock } from '../../__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

const DAY = '2026-04-15';

describe('TransplantPlantInstances', () => {
  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let spatialService: CropSpatialService;
  let unitOfWork: UnitOfWorkMock;
  let cropMoveLog: CropMoveLogMock;
  let publish: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
  let follow: Mock<(...args: [CropMove]) => Promise<void>>;
  let useCase: TransplantPlantInstances;
  let plant: Plant;

  const user: UserSessionInfo = {
    id: random.uuid(),
    username: 'gardener',
    email: random.email(),
    roles: ['user']
  };

  const bed = (bedType?: BedType, size = 100): Bed => {
    const created = BedFactory.fromUser(user, {
      width: PositiveNumber.create(size),
      height: PositiveNumber.create(size),
      ...(bedType !== undefined && { bedType })
    });
    bedRepository.addToStorage(created);
    return created;
  };

  const cropIn = (
    target: Bed,
    x: number,
    y: number,
    growthStatus = CropGrowthStatus.PLANTED
  ): PlantInstance => {
    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: target.id,
      plantId: plant.id,
      position: new Coordinates(x, y),
      growthStatus
    });
    plantInstanceRepository.addToStorage(crop);
    return crop;
  };

  const itemFor = (
    crop: PlantInstance,
    target: Bed,
    position?: { x: number; y: number }
  ): TransplantPlantInstanceItemInput => ({
    id: crop.id,
    version: crop.version,
    bedId: target.id,
    ...(position !== undefined && { position })
  });

  const transplant = (
    items: TransplantPlantInstanceItemInput[],
    transplantedAt = DAY
  ): Promise<PlantInstance[]> =>
    useCase.execute({ transplantedAt, items }, user);

  const storedVersionOf = async (target: Bed): Promise<number | undefined> =>
    (await bedRepository.findById(target.id))?.version;

  beforeEach(() => {
    bedRepository = new BedRepositoryMock();
    plantRepository = new PlantRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    spatialService = new CropSpatialService();
    unitOfWork = new UnitOfWorkMock();
    publish = vi
      .fn<(...args: [DomainEvent[]]) => Promise<void>>()
      .mockResolvedValue();
    follow = vi
      .fn<(...args: [CropMove]) => Promise<void>>()
      .mockResolvedValue();
    const eventBus: EventBus = { publish, subscribe: vi.fn() };
    plant = PlantFactory.withMinSpacing(20);
    plantRepository.addToStorage(plant);

    cropMoveLog = new CropMoveLogMock();

    useCase = new TransplantPlantInstances({
      gardenAccess: gardenAccessOver({
        bedRepository,
        plantInstanceRepository
      }),
      bedRepository,
      plantRepository,
      plantInstanceRepository,
      cropSpatialService: spatialService,
      cropMoveFollower: { follow },
      cropMoveLog,
      unitOfWork,
      eventBus
    });
  });

  describe('moving crops', () => {
    it('moves the crops to the target bed and returns them in request order', async () => {
      const seedbed = bed('seedbed');
      const garden = bed('raised_bed');
      const first = cropIn(seedbed, 10, 10, CropGrowthStatus.SEEDED);
      const second = cropIn(seedbed, 40, 40, CropGrowthStatus.GROWING);

      const moved = await transplant([
        itemFor(second, garden, { x: 70, y: 70 }),
        itemFor(first, garden, { x: 20, y: 20 })
      ]);

      expect(moved.map((crop) => crop.id)).toEqual([second.id, first.id]);
      const storedFirst = plantInstanceRepository.getStored(first.id);
      expect(storedFirst?.bedId).toBe(garden.id);
      expect(storedFirst?.position).toEqual(new Coordinates(20, 20));
      expect(storedFirst?.growthStatus).toBe(CropGrowthStatus.PLANTED);
      expect(storedFirst?.sownAt.toString()).toBe(first.sownAt.toString());
      expect(storedFirst?.transplantedAt?.toString()).toBe(DAY);
      expect(plantInstanceRepository.getStored(second.id)?.growthStatus).toBe(
        CropGrowthStatus.GROWING
      );
    });

    it('records the move with both beds and their locations', async () => {
      const seedbed = bed('seedbed');
      const garden = bed();
      const crop = cropIn(seedbed, 10, 10);

      await transplant([itemFor(crop, garden)]);

      expect(
        plantInstanceRepository
          .getStored(crop.id)
          ?.transplants.map((entry) => entry.toPrimitives())
      ).toEqual([
        {
          transplantedAt: DAY,
          fromBedId: seedbed.id,
          fromLocationId: seedbed.locationId,
          toBedId: garden.id,
          toLocationId: garden.locationId
        }
      ]);
    });

    it('reads crops and beds once, with every origin and target bed in one query', async () => {
      const originA = bed();
      const originB = bed();
      const targetA = bed();
      const targetB = bed();
      const crops = [cropIn(originA, 10, 10), cropIn(originB, 10, 10)];
      const findCrops = vi.spyOn(
        plantInstanceRepository,
        'findActiveOfAnyOwnerByIds'
      );
      const findBeds = vi.spyOn(bedRepository, 'findActiveOfAnyOwnerByIds');

      await transplant([
        itemFor(crops[0]!, targetA),
        itemFor(crops[1]!, targetB)
      ]);

      expect(findCrops).toHaveBeenCalledTimes(1);
      expect(findBeds).toHaveBeenCalledTimes(1);
      expect(new Set(findBeds.mock.calls[0]?.[0])).toEqual(
        new Set([originA.id, originB.id, targetA.id, targetB.id])
      );
    });

    it('raises every touched bed version once even when several crops share it', async () => {
      const origin = bed();
      const target = bed();
      const crops = [cropIn(origin, 10, 10), cropIn(origin, 60, 60)];
      const raise = vi.spyOn(bedRepository, 'conditionalIncrementVersion');

      await transplant(crops.map((crop) => itemFor(crop, target)));

      expect(raise).toHaveBeenCalledTimes(2);
      expect(raise).toHaveBeenCalledWith(origin.id, origin.version);
      expect(raise).toHaveBeenCalledWith(target.id, target.version);
      expect(await storedVersionOf(origin)).toBe(origin.version + 1);
      expect(await storedVersionOf(target)).toBe(target.version + 1);
    });

    it('writes each crop once as a diff from its state before the move, inside one unit', async () => {
      const origin = bed();
      const target = bed();
      const crop = cropIn(origin, 10, 10);
      const before = crop.toPrimitives();
      const write = vi.spyOn(plantInstanceRepository, 'updateWithDiff');

      await transplant([itemFor(crop, target)]);

      expect(unitOfWork.runCount).toBe(1);
      expect(write).toHaveBeenCalledTimes(1);
      const [current, updated] = write.mock.calls[0] as [
        PlantInstancePrimitives,
        PlantInstancePrimitives
      ];
      expect(current).toEqual(before);
      expect(updated.bedId).toBe(target.id);
    });

    it('returns the crops with the version advanced by the write', async () => {
      const origin = bed();
      const target = bed();
      const crop = cropIn(origin, 10, 10);
      const versionBefore = crop.version;

      const [moved] = await transplant([itemFor(crop, target)]);

      expect(moved?.version).toBe(versionBefore + 1);
    });

    it('moves crops from two origin beds to two target beds in one request', async () => {
      const originA = bed();
      const originB = bed();
      const targetA = bed();
      const targetB = bed();
      const fromA = cropIn(originA, 10, 10);
      const fromB = cropIn(originB, 10, 10);

      await transplant([
        itemFor(fromA, targetB, { x: 50, y: 50 }),
        itemFor(fromB, targetA, { x: 50, y: 50 })
      ]);

      expect(plantInstanceRepository.getStored(fromA.id)?.bedId).toBe(
        targetB.id
      );
      expect(plantInstanceRepository.getStored(fromB.id)?.bedId).toBe(
        targetA.id
      );
    });
  });

  describe('checking the target beds', () => {
    it('refuses a position outside the target bed as a conflict', async () => {
      const crop = cropIn(bed(), 10, 10);

      await expect(
        transplant([itemFor(crop, bed(undefined, 100), { x: 150, y: 50 })])
      ).rejects.toThrow(DomainConflictException);
      expect(unitOfWork.runCount).toBe(0);
    });

    it('refuses a position too close to a crop already in the target bed', async () => {
      const target = bed();
      cropIn(target, 50, 50);
      const crop = cropIn(bed(), 10, 10);

      await expect(
        transplant([itemFor(crop, target, { x: 55, y: 50 })])
      ).rejects.toThrow(DomainConflictException);
    });

    it('refuses two items going too close to each other in the same bed', async () => {
      const origin = bed();
      const target = bed();
      const first = cropIn(origin, 10, 10);
      const second = cropIn(origin, 60, 60);

      await expect(
        transplant([
          itemFor(first, target, { x: 50, y: 50 }),
          itemFor(second, target, { x: 52, y: 50 })
        ])
      ).rejects.toThrow(DomainConflictException);
    });

    it('checks only edges and equal positions in a seedbed', async () => {
      const seedbed = bed('seedbed');
      cropIn(seedbed, 50, 50, CropGrowthStatus.SEEDED);
      const origin = bed();
      const near = cropIn(origin, 10, 10);
      const same = cropIn(origin, 70, 70);

      await transplant([itemFor(near, seedbed, { x: 51, y: 50 })]);

      await expect(
        transplant([itemFor(same, seedbed, { x: 50, y: 50 })])
      ).rejects.toThrow(DomainConflictException);
    });

    it('lets crops leaving a bed free their place for crops of the same request', async () => {
      const bedA = bed();
      const bedB = bed();
      const inA = cropIn(bedA, 50, 50);
      const inB = cropIn(bedB, 50, 50);

      await transplant([
        itemFor(inA, bedB, { x: 50, y: 50 }),
        itemFor(inB, bedA, { x: 50, y: 50 })
      ]);

      expect(plantInstanceRepository.getStored(inA.id)?.bedId).toBe(bedB.id);
      expect(plantInstanceRepository.getStored(inB.id)?.bedId).toBe(bedA.id);
    });

    it('loads neighbours and plants only for target beds that receive a position', async () => {
      const origin = bed();
      const positionedTarget = bed();
      const positionlessTarget = bed();
      const crops = [cropIn(origin, 10, 10), cropIn(origin, 60, 60)];
      const otherPlant = PlantFactory.withMinSpacing(30);
      plantRepository.addToStorage(otherPlant);
      const unpositioned = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: origin.id,
        plantId: otherPlant.id
      });
      plantInstanceRepository.addToStorage(unpositioned);
      const neighbours = vi.spyOn(plantInstanceRepository, 'findActiveByBedId');
      const plants = vi.spyOn(plantRepository, 'findByIds');

      await transplant([
        itemFor(crops[0]!, positionedTarget, { x: 20, y: 20 }),
        itemFor(crops[1]!, positionedTarget, { x: 70, y: 70 }),
        itemFor(unpositioned, positionlessTarget)
      ]);

      expect(neighbours).toHaveBeenCalledTimes(1);
      expect(neighbours).toHaveBeenCalledWith(positionedTarget.id, user.id);
      expect(plants).toHaveBeenCalledWith([plant.id]);
      expect(plants).not.toHaveBeenCalledWith(
        expect.arrayContaining([otherPlant.id])
      );
    });

    it('names the request item in a spatial refusal, not its place within its target bed', async () => {
      const origin = bed();
      const fine = cropIn(origin, 10, 10);
      const outside = cropIn(origin, 60, 60);

      const refusal = await transplant([
        itemFor(fine, bed(), { x: 20, y: 20 }),
        itemFor(outside, bed(), { x: 500, y: 20 })
      ]).catch((error: unknown) => error);

      expect(refusal).toBeInstanceOf(DomainConflictException);
      expect((refusal as DomainConflictException).errors).toMatchObject({
        itemIndex: '1',
        cropId: outside.id
      });
    });
  });

  describe('announcing the moves', () => {
    it('publishes one transplanted event per crop inside the unit, after the writes', async () => {
      const origin = bed();
      const target = bed();
      const crops = [cropIn(origin, 10, 10), cropIn(origin, 60, 60)];
      const tracedWrite = unitOfWork.trace(
        'updateWithDiff',
        plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
      );
      vi.spyOn(plantInstanceRepository, 'updateWithDiff').mockImplementation(
        tracedWrite
      );
      publish.mockImplementation(
        unitOfWork.trace('publish', (): Promise<void> => Promise.resolve())
      );

      await transplant(crops.map((crop) => itemFor(crop, target)));

      expect(unitOfWork.tracedCalls.map(({ name }) => name)).toEqual([
        'updateWithDiff',
        'updateWithDiff',
        'publish'
      ]);
      expect(unitOfWork.tracedCalls.every(({ insideUnit }) => insideUnit)).toBe(
        true
      );
      const published = publish.mock.calls[0]?.[0] ?? [];
      expect(published).toHaveLength(2);
      expect(
        published.every((event) => event instanceof PlantInstanceTransplanted)
      ).toBe(true);
      expect(published.map((event) => event.aggregateId)).toEqual(
        crops.map((crop) => crop.id)
      );
    });
  });

  describe('telling what follows the crops', () => {
    it('tells once, inside the unit, after the crops and before the events', async () => {
      const [origin, targetA, targetB] = [bed(), bed(), bed()];
      const crops = [cropIn(origin, 10, 10), cropIn(origin, 60, 60)];
      const tracedWrite = unitOfWork.trace(
        'crop',
        plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
      );
      vi.spyOn(plantInstanceRepository, 'updateWithDiff').mockImplementation(
        tracedWrite
      );
      follow.mockImplementation(
        unitOfWork.trace('follow', (): Promise<void> => Promise.resolve())
      );
      publish.mockImplementation(
        unitOfWork.trace('publish', (): Promise<void> => Promise.resolve())
      );

      await transplant([
        itemFor(crops[0]!, targetA),
        itemFor(crops[1]!, targetB)
      ]);

      expect(
        unitOfWork.tracedCalls.map(({ name, insideUnit }) => [name, insideUnit])
      ).toEqual([
        ['crop', true],
        ['crop', true],
        ['follow', true],
        ['publish', true]
      ]);
      const [move] = follow.mock.calls[0]!;
      expect(move).toMatchObject({
        ownerId: user.id,
        crops: [
          { id: crops[0]!.id, toSeedbed: targetA.isSeedbed() },
          { id: crops[1]!.id, toSeedbed: targetB.isSeedbed() }
        ]
      });
      expect(move.on.toString()).toBe(DAY);
      const [events] = publish.mock.calls[0]!;
      expect(
        new Set(events.map(({ occurredAt }) => occurredAt.getTime()))
      ).toEqual(new Set([move.at.getTime()]));
    });

    it('tells nothing of a refused transplant', async () => {
      const crop = cropIn(bed(), 10, 10);

      await expect(
        transplant([{ ...itemFor(crop, bed()), version: crop.version + 1 }])
      ).rejects.toThrow(DomainStaleVersionException);
      await expect(
        transplant([itemFor(crop, bed(), { x: 500, y: 50 })])
      ).rejects.toThrow(DomainConflictException);
      expect(follow).not.toHaveBeenCalled();
    });
  });

  describe('recording the moves', () => {
    it('gives the port every move, once, inside the unit of work', async () => {
      const origin = bed();
      const gardenBed = bed('raised_bed');
      const seedbed = bed('seedbed');
      const toGarden = cropIn(origin, 10, 10);
      const toSeedbed = cropIn(origin, 60, 60);

      const record = vi
        .fn<(...args: [CropMoveReport]) => Promise<void>>()
        .mockResolvedValue();
      const tracedRecord = unitOfWork.trace('cropMoveLog', record);
      cropMoveLog.record = tracedRecord;

      await transplant([
        itemFor(toGarden, gardenBed),
        itemFor(toSeedbed, seedbed)
      ]);

      expect(record).toHaveBeenCalledTimes(1);
      const [report] = record.mock.calls[0]!;
      expect(report).toMatchObject({
        ownerId: user.id,
        actor: user.username,
        crops: [
          {
            id: toGarden.id,
            plantId: toGarden.plantId,
            fromBedId: origin.id,
            toBedId: gardenBed.id,
            toSeedbed: false
          },
          {
            id: toSeedbed.id,
            plantId: toSeedbed.plantId,
            fromBedId: origin.id,
            toBedId: seedbed.id,
            toSeedbed: true
          }
        ]
      });
      expect(report.on.toString()).toBe(DAY);
      expect(
        unitOfWork.tracedCalls.find(({ name }) => name === 'cropMoveLog')
          ?.insideUnit
      ).toBe(true);
    });

    it('moves nothing when the port fails', async () => {
      const origin = bed();
      const seedbed = bed('seedbed');
      const crop = cropIn(origin, 10, 10);

      cropMoveLog.record = vi
        .fn()
        .mockRejectedValue(new Error('Log write failed'));

      await expect(transplant([itemFor(crop, seedbed)])).rejects.toThrow(
        'Log write failed'
      );
      expect(plantInstanceRepository.getStored(crop.id)?.bedId).toBe(origin.id);
    });
  });

  describe('refusing the whole request', () => {
    let raise: MockInstance;
    let write: MockInstance;

    beforeEach(() => {
      raise = vi.spyOn(bedRepository, 'conditionalIncrementVersion');
      write = vi.spyOn(plantInstanceRepository, 'updateWithDiff');
    });

    const expectNothingWritten = (): void => {
      expect(unitOfWork.runCount).toBe(0);
      expect(raise).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
      expect(publish).not.toHaveBeenCalled();
    };

    it.each([
      ['not a real day', '2026-02-30'],
      ['not a calendar day', '15/04/2026']
    ])(
      'refuses a transplant day that is %s',
      async (_label, transplantedAt) => {
        const crop = cropIn(bed(), 10, 10);

        await expect(
          transplant([itemFor(crop, bed())], transplantedAt)
        ).rejects.toThrow(InvalidArgumentException);
        expectNothingWritten();
      }
    );

    describe('on a day that has not started everywhere', () => {
      beforeEach(() => {
        vi.useFakeTimers({
          now: new Date('2026-05-20T10:00:00.000Z'),
          toNotFake: ['nextTick', 'queueMicrotask', 'setImmediate']
        });
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it.each<[string, BedType]>([
        ['a garden bed', 'raised_bed'],
        ['a seedbed', 'seedbed']
      ])(
        'refuses a move to %s on a day that has started nowhere, naming only the day',
        async (_label, bedType) => {
          const crop = cropIn(bed(), 10, 10);

          await expect(
            transplant([itemFor(crop, bed(bedType))], '2026-05-22')
          ).rejects.toHaveProperty('errors', {
            transplantedAt: expect.any(String) as string
          });
          expectNothingWritten();
        }
      );

      it.each<[string, BedType]>([
        ['a garden bed', 'raised_bed'],
        ['a seedbed', 'seedbed']
      ])(
        'accepts a move to %s on the day that has only started in the furthest time zone',
        async (_label, bedType) => {
          const crop = cropIn(bed(), 10, 10);
          const target = bed(bedType);

          await transplant([itemFor(crop, target)], '2026-05-21');

          expect(plantInstanceRepository.getStored(crop.id)?.bedId).toBe(
            target.id
          );
        }
      );
    });

    it('refuses a foreign crop after reading only the bed that would share it', async () => {
      const crop = cropIn(bed(), 10, 10);
      const foreign = PlantInstanceMother.create();
      plantInstanceRepository.addToStorage(foreign);

      await expect(
        transplant([
          itemFor(crop, bed()),
          { id: foreign.id, version: 0, bedId: random.uuid() }
        ])
      ).rejects.toThrow(DomainNotFoundException);
      bedRepository.assertAnyOwnerQueriesCount(1);
      expectNothingWritten();
    });

    it.each([
      ['missing', (): Bed => BedFactory.fromUser(user), false],
      [
        'deleted',
        (): Bed =>
          BedFactory.fromUser(user, { deleted: true, deletedAt: new Date() }),
        true
      ],
      ['of another user', (): Bed => BedFactory.create(), true]
    ])(
      'refuses a %s target bed as not found',
      async (_label, targetOf, stored) => {
        const target = targetOf();
        if (stored) {
          bedRepository.addToStorage(target);
        }
        const crop = cropIn(bed(), 10, 10);

        await expect(transplant([itemFor(crop, target)])).rejects.toThrow(
          DomainNotFoundException
        );
        expectNothingWritten();
      }
    );

    it('checks beds before versions', async () => {
      const crop = cropIn(bed(), 10, 10);

      await expect(
        transplant([
          { ...itemFor(crop, BedFactory.fromUser(user)), version: 9 }
        ])
      ).rejects.toThrow(DomainNotFoundException);
    });

    it('refuses a stale crop version before any move', async () => {
      const crop = cropIn(bed(), 10, 10);

      await expect(
        transplant([{ ...itemFor(crop, bed()), version: crop.version + 1 }])
      ).rejects.toThrow(DomainStaleVersionException);
      expectNothingWritten();
    });

    it('checks versions before the crop rules', async () => {
      const origin = bed();
      const crop = cropIn(origin, 10, 10);

      await expect(
        transplant([{ ...itemFor(crop, origin), version: crop.version + 1 }])
      ).rejects.toThrow(DomainStaleVersionException);
    });

    it('refuses the crop current bed as target', async () => {
      const origin = bed();
      const crop = cropIn(origin, 10, 10);

      await expect(transplant([itemFor(crop, origin)])).rejects.toThrow(
        InvalidArgumentException
      );
      expectNothingWritten();
    });

    it('refuses a harvested crop as a conflict', async () => {
      const crop = cropIn(bed(), 10, 10, CropGrowthStatus.HARVESTED);

      await expect(transplant([itemFor(crop, bed())])).rejects.toThrow(
        DomainConflictException
      );
      expectNothingWritten();
    });

    it('refuses a day before a crop sowing day', async () => {
      const crop = cropIn(bed(), 10, 10);

      await expect(
        transplant([itemFor(crop, bed())], '2026-02-01')
      ).rejects.toThrow(InvalidArgumentException);
      expectNothingWritten();
    });

    it('refuses a spatial conflict without writing or publishing', async () => {
      const crop = cropIn(bed(), 10, 10);

      await expect(
        transplant([itemFor(crop, bed(), { x: 500, y: 500 })])
      ).rejects.toThrow(DomainConflictException);
      expectNothingWritten();
    });

    it('propagates a bed changed concurrently and publishes nothing', async () => {
      const origin = bed();
      const target = bed();
      const crop = cropIn(origin, 10, 10);
      raise.mockRejectedValueOnce(
        new DomainConflictException('Bed was modified concurrently')
      );

      await expect(transplant([itemFor(crop, target)])).rejects.toThrow(
        DomainConflictException
      );
      expect(publish).not.toHaveBeenCalled();
      expect(write).not.toHaveBeenCalled();
    });
  });
});
