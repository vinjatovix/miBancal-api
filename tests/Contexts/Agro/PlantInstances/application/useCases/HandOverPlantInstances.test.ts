import type { Mock, MockInstance } from 'vitest';

import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { Handover } from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/HandoverLog.js';
import {
  type HandOverPlantInstanceItemInput,
  HandOverPlantInstances
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/HandOverPlantInstances.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  type PlantInstancePrimitives,
  type PlantInstanceProps
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { Plant } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/Plant.js';
import { createSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainForbiddenException,
  DomainNotFoundException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { SeedLotLookupMock } from '../../__mocks__/SeedLotLookupMock.js';

const NOW = new Date('2026-05-20T10:00:00.000Z');
const SOWN = '2026-03-01';
const DAY = '2026-05-12';
const BEFORE_SOWING = '2026-02-01';
const FUTURE = '2026-05-23';

const day = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

describe('HandOverPlantInstances', () => {
  let garden: SharedGarden;
  let plantRepository: PlantRepositoryMock;
  let seedLotLookup: SeedLotLookupMock;
  let unitOfWork: UnitOfWorkMock;
  let publish: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
  let record: Mock<(...args: [Handover]) => Promise<void>>;
  let useCase: HandOverPlantInstances;
  let giver: UserSessionInfo;
  let plant: Plant;
  let origin: Bed;
  let target: Bed;

  const squareBed = (
    location: Parameters<SharedGarden['addBed']>[0],
    overrides: Parameters<SharedGarden['addBed']>[1] = {}
  ): Bed =>
    garden.addBed(location, {
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100),
      ...overrides
    });

  const cropIn = (
    bed: Bed,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance =>
    garden.addCrop(bed, {
      plantId: plant.id,
      position: new Coordinates(50, 50),
      sownAt: day(SOWN),
      growthStatus: CropGrowthStatus.GROWING,
      ...overrides
    });

  const itemFor = (
    crop: PlantInstance,
    overrides: Partial<HandOverPlantInstanceItemInput> = {}
  ): HandOverPlantInstanceItemInput => ({
    id: crop.id,
    version: crop.version,
    bedId: target.id,
    ...overrides
  });

  const handOver = (
    items: HandOverPlantInstanceItemInput[],
    handedOverAt = DAY
  ): Promise<PlantInstance[]> =>
    useCase.execute({ handedOverAt, items }, giver);

  const refusalOf = async (
    items: HandOverPlantInstanceItemInput[],
    handedOverAt?: string
  ): Promise<unknown> =>
    handOver(items, handedOverAt).then(
      () => undefined,
      (error: unknown) => error
    );

  beforeEach(() => {
    garden = new SharedGarden();
    giver = garden.editor;
    plantRepository = new PlantRepositoryMock();
    plant = PlantFactory.withMinSpacing(20);
    plantRepository.addToStorage(plant);
    seedLotLookup = new SeedLotLookupMock();
    unitOfWork = new UnitOfWorkMock();
    publish = vi
      .fn<(...args: [DomainEvent[]]) => Promise<void>>()
      .mockResolvedValue();
    record = vi
      .fn<(...args: [Handover]) => Promise<void>>()
      .mockResolvedValue();
    origin = squareBed(garden.editorsOwn);
    target = squareBed(garden.shared);
    useCase = new HandOverPlantInstances({
      gardenAccess: garden.gardenAccess,
      bedRepository: garden.bedRepository,
      plantRepository,
      plantInstanceRepository: garden.plantInstanceRepository,
      seedLotLookup,
      cropSpatialService: new CropSpatialService(),
      handoverLog: { record },
      unitOfWork,
      eventBus: { publish, subscribe: vi.fn() },
      clock: () => NOW
    });
  });

  describe('giving crops', () => {
    it('returns new crops of the receiver in request order', async () => {
      const first = cropIn(origin);
      const second = cropIn(origin, { position: new Coordinates(10, 10) });

      const arrived = await handOver([
        itemFor(second, { position: { x: 80, y: 80 } }),
        itemFor(first, { position: { x: 20, y: 20 } })
      ]);

      expect(arrived.map(({ position }) => position)).toEqual([
        new Coordinates(80, 80),
        new Coordinates(20, 20)
      ]);
      for (const crop of arrived) {
        expect([first.id, second.id]).not.toContain(crop.id);
        expect(crop.toPrimitives()).toMatchObject({
          userId: garden.owner.id,
          bedId: target.id,
          sownAt: SOWN,
          arrival: { arrivedAt: DAY },
          metadata: { createdBy: giver.username },
          version: 0
        });
        expect(garden.plantInstanceRepository.getStored(crop.id)).toBe(crop);
      }
    });

    it('closes the crops of the giver with the day of the handover', async () => {
      const crop = cropIn(origin);

      await handOver([itemFor(crop)]);

      expect(
        garden.plantInstanceRepository.getStored(crop.id)?.toPrimitives()
      ).toMatchObject({
        userId: giver.id,
        bedId: origin.id,
        instanceStatus: 'removed',
        endReason: CropEndReason.HANDED_OVER,
        endedAt: DAY
      });
    });

    it('takes the variety of the lot only for a crop that has none', async () => {
      const lotId = createSeedLotId(random.uuid());
      seedLotLookup.given({
        id: lotId,
        plantId: plant.id,
        userId: giver.id,
        variety: 'Marmande',
        isDeleted: true
      });
      const named = cropIn(origin, { variety: 'Cherry', seedLotId: lotId });
      const unnamed = cropIn(origin, {
        seedLotId: lotId,
        position: new Coordinates(10, 10)
      });

      const arrived = await handOver([itemFor(named), itemFor(unnamed)]);

      expect(arrived.map(({ variety }) => variety)).toEqual([
        'Cherry',
        'Marmande'
      ]);
      expect(arrived.map(({ seedLotId }) => seedLotId)).toEqual([
        undefined,
        undefined
      ]);
    });

    it('tells the log what left each bed and what arrived in its place', async () => {
      const otherOrigin = squareBed(garden.editorsOwn);
      const crops = [cropIn(origin), cropIn(otherOrigin)];

      const arrived = await handOver(crops.map((crop) => itemFor(crop)));

      const places = [origin, otherOrigin];
      expect(record).toHaveBeenCalledTimes(1);
      expect(record.mock.calls[0]?.[0]).toEqual({
        giverId: giver.id,
        giverName: giver.username,
        receiverId: garden.owner.id,
        on: day(DAY),
        at: NOW,
        items: crops.map((crop, index) => ({
          scope: 'instance',
          from: {
            id: places[index]?.id,
            name: places[index]?.name.value,
            locationId: garden.editorsOwn.id
          },
          to: {
            id: target.id,
            name: target.name.value,
            locationId: garden.shared.id
          },
          crop: {
            plantId: plant.id,
            leftAs: crop.id,
            arrivedAs: arrived[index]?.id
          }
        }))
      });
    });

    it('announces only the removal of each crop, in the name of the giver', async () => {
      const crop = cropIn(origin);

      await handOver([itemFor(crop)]);

      const [events] = publish.mock.calls[0]!;
      expect(publish).toHaveBeenCalledTimes(1);
      expect(events).toHaveLength(1);
      expect(events[0]).toBeInstanceOf(PlantInstanceRemoved);
      expect((events[0] as PlantInstanceRemoved).payload).toMatchObject({
        plantInstanceId: crop.id,
        ownerId: giver.id,
        bedId: origin.id,
        reason: CropEndReason.HANDED_OVER,
        removedBy: giver.username
      });
    });

    it('raises every bed of origin and destination once', async () => {
      const otherTarget = squareBed(garden.shared);
      const crops = [
        cropIn(origin),
        cropIn(origin, { position: new Coordinates(10, 10) })
      ];
      const raise = vi.spyOn(
        garden.bedRepository,
        'conditionalIncrementVersion'
      );

      await handOver([
        itemFor(crops[0]!),
        itemFor(crops[1]!, { bedId: otherTarget.id })
      ]);

      expect(raise).toHaveBeenCalledTimes(3);
      for (const bed of [origin, target, otherTarget]) {
        expect(raise).toHaveBeenCalledWith(bed.id, bed.version);
      }
    });

    it('raises the version that was checked, not one read again later', async () => {
      const crop = cropIn(origin);
      const checkedVersion = target.version;
      const raise = vi.spyOn(
        garden.bedRepository,
        'conditionalIncrementVersion'
      );
      const run = unitOfWork.run.bind(unitOfWork);
      vi.spyOn(unitOfWork, 'run').mockImplementation(async (work) => {
        await garden.bedRepository.conditionalIncrementVersion(
          target.id,
          checkedVersion
        );
        raise.mockClear();
        return run(work);
      });

      await handOver([itemFor(crop)]).catch(() => undefined);

      expect(raise).toHaveBeenCalledWith(target.id, checkedVersion);
      expect(raise).not.toHaveBeenCalledWith(target.id, checkedVersion + 1);
    });

    it('writes the same records when the unit runs again', async () => {
      const crop = cropIn(origin);
      const close = vi.spyOn(garden.plantInstanceRepository, 'updateWithDiff');
      vi.spyOn(
        garden.bedRepository,
        'conditionalIncrementVersion'
      ).mockResolvedValue();
      unitOfWork.retryWorkOnce();

      await handOver([itemFor(crop)]);

      const twice = <T>(calls: T[][]): void => {
        expect(calls).toHaveLength(2);
        expect(calls[1]).toEqual(calls[0]);
      };
      twice<PlantInstancePrimitives>(close.mock.calls);
      twice(garden.plantInstanceRepository.saveManyCalls);
      twice(record.mock.calls);
      twice(publish.mock.calls);
    });
  });

  describe('refusing the whole request', () => {
    let raise: MockInstance;
    let close: MockInstance;

    beforeEach(() => {
      raise = vi.spyOn(garden.bedRepository, 'conditionalIncrementVersion');
      close = vi.spyOn(garden.plantInstanceRepository, 'updateWithDiff');
    });

    const expectNothingWritten = (): void => {
      expect(raise).not.toHaveBeenCalled();
      expect(close).not.toHaveBeenCalled();
      expect(garden.plantInstanceRepository.saveManyCalls).toEqual([]);
      expect(record).not.toHaveBeenCalled();
      expect(publish).not.toHaveBeenCalled();
    };

    const expectConflict = (
      error: unknown,
      conflictType: string | undefined
    ): void => {
      expect(error).toBeInstanceOf(DomainConflictException);
      expect((error as DomainConflictException).errors?.conflictType).toBe(
        conflictType
      );
    };

    const secondEditorsTarget = (): Bed => {
      const theirs = garden.addLocation(garden.stranger, 'Huerta de Eva');
      garden.share(theirs, garden.editor);

      return squareBed(theirs);
    };

    it.each([
      ['has not started anywhere on Earth', FUTURE],
      ['does not exist', '2026-02-30']
    ])('refuses a day that %s', async (_label, handedOverAt) => {
      const error = await refusalOf([itemFor(cropIn(origin))], handedOverAt);

      expect(error).toBeInstanceOf(InvalidArgumentException);
      expect((error as InvalidArgumentException).errors).toHaveProperty([
        'handedOverAt'
      ]);
      expectNothingWritten();
    });

    it('checks the day before looking for the crops', async () => {
      const error = await refusalOf(
        [{ id: random.uuid(), version: 0, bedId: target.id }],
        FUTURE
      );

      expect(error).toBeInstanceOf(InvalidArgumentException);
    });

    it.each([
      ['an unknown bed', (): string => random.uuid()],
      ['a deleted bed', (): string => garden.addDeletedBed(garden.shared).id],
      [
        'a bed of a garden that is not shared',
        (): string => garden.addBed(garden.unshared).id
      ]
    ])('answers not found for %s, before anything else', async (_l, bedId) => {
      const notOwned = cropIn(target);

      const error = await refusalOf([itemFor(notOwned, { bedId: bedId() })]);

      expect(error).toBeInstanceOf(DomainNotFoundException);
      expectNothingWritten();
    });

    it('answers not found for a crop whose own bed is already deleted', async () => {
      const crop = cropIn(garden.addDeletedBed(garden.editorsOwn));

      expect(await refusalOf([itemFor(crop)])).toBeInstanceOf(
        DomainNotFoundException
      );
      expectNothingWritten();
    });

    it('forbids giving a crop of someone else, before looking at who receives it', async () => {
      const notOwned = cropIn(target);

      const error = await refusalOf([itemFor(notOwned, { bedId: origin.id })]);

      expect(error).toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten();
    });

    it('refuses a bed of the giver before a stale version', async () => {
      const crop = cropIn(origin);
      const own = squareBed(garden.editorsOwn);

      const error = await refusalOf([
        itemFor(crop, { bedId: own.id, version: crop.version + 1 })
      ]);

      expectConflict(error, 'sameOwner');
      expectNothingWritten();
    });

    it('refuses a stale version before beds of two people', async () => {
      const crops = [cropIn(origin), cropIn(origin)];

      const error = await refusalOf([
        itemFor(crops[0]!, { version: crops[0]!.version + 1 }),
        itemFor(crops[1]!, { bedId: secondEditorsTarget().id })
      ]);

      expect(error).toBeInstanceOf(DomainStaleVersionException);
      expectNothingWritten();
    });

    it('refuses beds of two people before a dead crop', async () => {
      const crops = [
        cropIn(origin, { growthStatus: CropGrowthStatus.DEAD }),
        cropIn(origin)
      ];

      const error = await refusalOf([
        itemFor(crops[0]!),
        itemFor(crops[1]!, { bedId: secondEditorsTarget().id })
      ]);

      expectConflict(error, 'differentOwner');
      expectNothingWritten();
    });

    it.each([CropGrowthStatus.HARVESTED, CropGrowthStatus.DEAD])(
      'refuses a %s crop before the day of an earlier item',
      async (growthStatus) => {
        const crops = [
          cropIn(origin),
          cropIn(origin, { growthStatus, sownAt: day('2026-01-01') })
        ];

        const error = await refusalOf(
          crops.map((crop) => itemFor(crop)),
          BEFORE_SOWING
        );

        expectConflict(error, undefined);
        expectNothingWritten();
      }
    );

    it('names the first crop that was not yet in its bed, before the space', async () => {
      const crops = [
        cropIn(origin, { sownAt: day('2026-01-01') }),
        cropIn(origin),
        cropIn(origin)
      ];

      const error = await refusalOf(
        [
          itemFor(crops[0]!, { position: { x: 500, y: 500 } }),
          itemFor(crops[1]!),
          itemFor(crops[2]!)
        ],
        BEFORE_SOWING
      );

      expect(error).toBeInstanceOf(InvalidArgumentException);
      expect(
        Object.keys((error as InvalidArgumentException).errors ?? {})
      ).toEqual(['items.1.handedOverAt']);
      expectNothingWritten();
    });

    it('refuses a crop outside the bed, two too close together and one too close to another', async () => {
      const crops = [cropIn(origin), cropIn(origin)];
      cropIn(target, { position: new Coordinates(20, 20) });

      expectConflict(
        await refusalOf([itemFor(crops[0]!, { position: { x: 500, y: 5 } })]),
        'bounds'
      );
      expectConflict(
        await refusalOf(
          crops.map((crop, index) =>
            itemFor(crop, { position: { x: 65 + 15 * index, y: 80 } })
          )
        ),
        'internal'
      );
      expectConflict(
        await refusalOf([itemFor(crops[0]!, { position: { x: 35, y: 20 } })]),
        'existing'
      );
      expectNothingWritten();
    });

    it('stores nothing when the access ends after the first check', async () => {
      const crop = cropIn(origin);
      const run = unitOfWork.run.bind(unitOfWork);
      vi.spyOn(unitOfWork, 'run').mockImplementation(async (work) => {
        await garden.endAccess();
        return run(work);
      });

      expect(await refusalOf([itemFor(crop)])).toBeInstanceOf(
        DomainNotFoundException
      );
      expectNothingWritten();
    });
  });

  it('writes inside one unit, and the log and the events go last', async () => {
    const crop = cropIn(origin);
    const { bedRepository, plantInstanceRepository } = garden;
    for (const [name, spy] of [
      ['raise', vi.spyOn(bedRepository, 'conditionalIncrementVersion')],
      ['close', vi.spyOn(plantInstanceRepository, 'updateWithDiff')],
      ['insert', vi.spyOn(plantInstanceRepository, 'saveMany')],
      ['log', record],
      ['publish', publish]
    ] as const) {
      (spy as Mock).mockImplementation(
        unitOfWork.trace(name, () => Promise.resolve())
      );
    }

    await handOver([itemFor(crop)]);

    expect(unitOfWork.runCount).toBe(1);
    expect(unitOfWork.tracedCalls.every(({ insideUnit }) => insideUnit)).toBe(
      true
    );
    expect(unitOfWork.tracedCalls.map(({ name }) => name)).toEqual([
      'raise',
      'raise',
      'close',
      'insert',
      'log',
      'publish'
    ]);
    expect(createUserId(giver.id)).toBe(record.mock.calls[0]?.[0].giverId);
  });
});
