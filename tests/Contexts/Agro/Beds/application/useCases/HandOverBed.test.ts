import type { Mock, MockInstance } from 'vitest';

import type { BedWithCrops } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/attachCrops.js';
import {
  HandOverBed,
  type HandOverBedInput
} from '../../../../../../src/Contexts/Agro/Beds/application/useCases/HandOverBed.js';
import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import { BedDeleted } from '../../../../../../src/Contexts/Agro/Beds/domain/events/index.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { Handover } from '../../../../../../src/Contexts/Agro/PlantInstances/application/interfaces/HandoverLog.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  type PlantInstanceProps
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceRemoved } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/events/index.js';
import { randomPlantInstanceId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/PlantInstanceId.js';
import { createSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainConflictException,
  DomainForbiddenException,
  DomainNotFoundException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../../../src/Contexts/shared/domain/events/index.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { SeedLotLookupMock } from '../../../PlantInstances/__mocks__/SeedLotLookupMock.js';

const NOW = new Date('2026-05-20T10:00:00.000Z');
const DAY = '2026-05-12';
const BEFORE_SOWING = '2026-02-01';
const FUTURE = '2026-05-23';

const day = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

describe('HandOverBed', () => {
  let garden: SharedGarden;
  let seedLotLookup: SeedLotLookupMock;
  let unitOfWork: UnitOfWorkMock;
  let publish: Mock<(...args: [DomainEvent[]]) => Promise<void>>;
  let record: Mock<(...args: [Handover]) => Promise<void>>;
  let useCase: HandOverBed;
  let giver: UserSessionInfo;
  let pot: Bed;

  const cropIn = (
    bed: Bed,
    sownAt: string,
    overrides: Partial<PlantInstanceProps> = {}
  ): PlantInstance =>
    garden.addCrop(bed, {
      sownAt: day(sownAt),
      growthStatus: CropGrowthStatus.GROWING,
      ...overrides
    });

  const handOver = (
    overrides: Partial<HandOverBedInput> = {},
    versions: readonly number[] = [pot.version]
  ): Promise<BedWithCrops> =>
    useCase.execute(
      {
        id: pot.id,
        locationId: garden.shared.id,
        handedOverAt: DAY,
        ...overrides
      },
      giver,
      versions
    );

  const refusalOf = async (
    overrides: Partial<HandOverBedInput> = {},
    versions?: readonly number[]
  ): Promise<unknown> =>
    handOver(overrides, versions).then(
      () => undefined,
      (error: unknown) => error
    );

  const storedCrop = (id: string) =>
    garden.plantInstanceRepository.getStored(id)?.toPrimitives();

  beforeEach(() => {
    garden = new SharedGarden();
    giver = garden.editor;
    seedLotLookup = new SeedLotLookupMock();
    unitOfWork = new UnitOfWorkMock();
    publish = vi
      .fn<(...args: [DomainEvent[]]) => Promise<void>>()
      .mockResolvedValue();
    record = vi
      .fn<(...args: [Handover]) => Promise<void>>()
      .mockResolvedValue();
    pot = garden.addBed(garden.editorsOwn, { bedType: 'container' });
    useCase = new HandOverBed({
      gardenAccess: garden.gardenAccess,
      bedRepository: garden.bedRepository,
      locationRepository: garden.locationRepository,
      plantInstanceRepository: garden.plantInstanceRepository,
      seedLotLookup,
      handoverLog: { record },
      unitOfWork,
      eventBus: { publish, subscribe: vi.fn() },
      clock: () => NOW
    });
  });

  describe('giving a container', () => {
    it('answers the new bed of the receiver with its new crops', async () => {
      const crops = [cropIn(pot, '2026-03-01'), cropIn(pot, '2026-03-02')];

      const { bed, cropIds } = await handOver();

      expect(bed.userId).toBe(garden.owner.id);
      expect(bed.locationId).toBe(garden.shared.id);
      expect(bed.name).toEqual(pot.name);
      expect(cropIds).toHaveLength(2);
      for (const { id } of crops) expect(cropIds).not.toContain(id);
    });

    it('keeps the place and the status of each growing crop', async () => {
      cropIn(pot, '2026-03-01', {
        growthStatus: CropGrowthStatus.SEEDED,
        position: new Coordinates(12, 34),
        notes: 'By the wall'
      });

      const { bed, cropIds } = await handOver();

      const arrived = storedCrop(cropIds[0]!);
      expect(arrived).toMatchObject({
        userId: garden.owner.id,
        bedId: bed.id,
        growthStatus: 'seeded',
        position: { x: 12, y: 34 },
        arrival: { arrivedAt: DAY },
        metadata: { createdBy: giver.username }
      });
      expect(arrived?.notes).toBeUndefined();
    });

    it('takes the variety of the lot for a crop that has none', async () => {
      const lotId = createSeedLotId(random.uuid());
      const crop = cropIn(pot, '2026-03-01', { seedLotId: lotId });
      seedLotLookup.given({
        id: lotId,
        plantId: crop.plantId,
        userId: giver.id,
        variety: 'Marmande'
      });

      const { cropIds } = await handOver();

      expect(storedCrop(cropIds[0]!)?.variety).toBe('Marmande');
      expect(storedCrop(cropIds[0]!)?.seedLotId).toBeUndefined();
    });

    it('passes only the growing crops, and closes the others as they ended', async () => {
      const growing = cropIn(pot, '2026-03-01');
      const harvested = cropIn(pot, '2026-03-02', {
        growthStatus: CropGrowthStatus.HARVESTED
      });
      const dead = cropIn(pot, '2026-03-03', {
        growthStatus: CropGrowthStatus.DEAD
      });

      const { cropIds } = await handOver();

      expect(cropIds).toHaveLength(1);
      for (const [crop, endReason] of [
        [growing, CropEndReason.HANDED_OVER],
        [harvested, CropEndReason.HARVESTED],
        [dead, CropEndReason.DEAD]
      ] as const) {
        expect(storedCrop(crop.id)).toMatchObject({
          instanceStatus: 'removed',
          endReason,
          endedAt: DAY
        });
      }
    });

    it('tells the log the crops that passed, by sowing day and id', async () => {
      const late = cropIn(pot, '2026-04-01');
      const [firstId, secondId] = [
        randomPlantInstanceId(),
        randomPlantInstanceId()
      ].toSorted((a, b) => a.localeCompare(b, 'en'));
      const second = cropIn(pot, '2026-03-01', { id: secondId! });
      const first = cropIn(pot, '2026-03-01', { id: firstId! });
      cropIn(pot, '2026-02-01', { growthStatus: CropGrowthStatus.DEAD });
      const inOrder = [first, second, late];

      const { bed } = await handOver();
      const [arrivedCrops = []] = garden.plantInstanceRepository.saveManyCalls;

      expect(record).toHaveBeenCalledTimes(1);
      const [handover] = record.mock.calls[0]!;
      expect(handover).toMatchObject({
        giverId: giver.id,
        giverName: giver.username,
        receiverId: garden.owner.id,
        at: NOW,
        items: [
          {
            scope: 'bed',
            from: { id: pot.id, locationId: garden.editorsOwn.id },
            to: { id: bed.id, locationId: garden.shared.id },
            crops: inOrder.map(({ id, plantId }, index) => ({
              leftAs: id,
              arrivedAs: arrivedCrops[index]?.id,
              plantId
            }))
          }
        ]
      });
      expect(handover.on.toString()).toBe(DAY);
    });

    it('announces each closed crop and the deleted bed, in the name of the giver', async () => {
      const crops = [
        cropIn(pot, '2026-03-01'),
        cropIn(pot, '2026-03-02', { growthStatus: CropGrowthStatus.DEAD })
      ];

      await handOver();

      const [events] = publish.mock.calls[0]!;
      expect(publish).toHaveBeenCalledTimes(1);
      expect(events.map(({ eventName }) => eventName)).toEqual([
        PlantInstanceRemoved.EVENT_NAME,
        PlantInstanceRemoved.EVENT_NAME,
        BedDeleted.EVENT_NAME
      ]);
      expect(events.map(({ aggregateId }) => aggregateId)).toEqual([
        ...crops.map(({ id }) => id),
        pot.id
      ]);
      const { id: ownerId, username } = giver;
      expect(events.map(({ payload }) => payload)).toMatchObject([
        { ownerId, removedBy: username },
        { ownerId, removedBy: username },
        { ownerId, deletedBy: username }
      ]);
    });

    it('gives an empty container', async () => {
      const { cropIds } = await handOver();

      expect(cropIds).toEqual([]);
      expect(record.mock.calls[0]?.[0].items).toMatchObject([{ crops: [] }]);
    });
  });

  describe('raising the version of the gardens', () => {
    let raise: MockInstance;

    const expectRaised = (...locations: Location[]): void => {
      expect(raise.mock.calls).toEqual(
        locations.map(({ id, version }) => [id, version])
      );
    };

    beforeEach(() => {
      raise = vi.spyOn(
        garden.locationRepository,
        'conditionalIncrementVersion'
      );
    });

    it('raises the garden of destination and the one it left', async () => {
      await handOver();

      expectRaised(garden.shared, garden.editorsOwn);
    });

    it('raises only the destination for a bed that was in no garden', async () => {
      pot = garden.addBed(garden.editorsOwn, {
        bedType: 'container',
        locationId: null
      });

      await handOver();

      expectRaised(garden.shared);
    });

    it('raises only the destination when the garden it left is already deleted', async () => {
      const deleted = garden.addLocation(garden.editor, 'Terraza');
      pot = garden.addBed(deleted, { bedType: 'container' });
      deleted.markAsDeleted(giver.username, NOW);

      await handOver();

      expectRaised(garden.shared);
    });
  });

  it('writes the bed before the crops, and the log and the events go last', async () => {
    cropIn(pot, '2026-03-01');
    const { bedRepository, plantInstanceRepository, locationRepository } =
      garden;
    for (const [name, spy] of [
      ['close bed', vi.spyOn(bedRepository, 'updateWithDiff')],
      ['close crop', vi.spyOn(plantInstanceRepository, 'updateWithDiff')],
      [
        'raise garden',
        vi.spyOn(locationRepository, 'conditionalIncrementVersion')
      ],
      ['insert bed', vi.spyOn(bedRepository, 'save')],
      ['insert crops', vi.spyOn(plantInstanceRepository, 'saveMany')],
      ['log', record],
      ['publish', publish]
    ] as const) {
      (spy as Mock).mockImplementation(
        unitOfWork.trace(name, () => Promise.resolve())
      );
    }

    await handOver();

    expect(unitOfWork.runCount).toBe(1);
    expect(unitOfWork.tracedCalls.every(({ insideUnit }) => insideUnit)).toBe(
      true
    );
    expect(unitOfWork.tracedCalls.map(({ name }) => name)).toEqual([
      'close bed',
      'close crop',
      'raise garden',
      'raise garden',
      'insert bed',
      'insert crops',
      'log',
      'publish'
    ]);
  });

  it('writes the same records when the unit runs again', async () => {
    cropIn(pot, '2026-03-01');
    const save = vi.spyOn(garden.bedRepository, 'save').mockResolvedValue();
    const close = vi
      .spyOn(garden.bedRepository, 'updateWithDiff')
      .mockResolvedValue('written');
    vi.spyOn(
      garden.locationRepository,
      'conditionalIncrementVersion'
    ).mockResolvedValue();
    unitOfWork.retryWorkOnce();

    await handOver();

    const twice = (calls: unknown[]): void => {
      expect(calls).toHaveLength(2);
      expect(calls[1]).toEqual(calls[0]);
    };
    twice(save.mock.calls);
    twice(close.mock.calls);
    twice(garden.plantInstanceRepository.saveManyCalls);
    twice(record.mock.calls);
    twice(publish.mock.calls);
  });

  describe('refusing the whole request', () => {
    let writes: MockInstance[];

    beforeEach(() => {
      writes = [
        vi.spyOn(garden.bedRepository, 'updateWithDiff'),
        vi.spyOn(garden.bedRepository, 'save'),
        vi.spyOn(garden.plantInstanceRepository, 'updateWithDiff'),
        vi.spyOn(garden.plantInstanceRepository, 'saveMany'),
        vi.spyOn(garden.locationRepository, 'conditionalIncrementVersion')
      ];
    });

    const expectNothingWritten = (): void => {
      for (const write of [...writes, record, publish]) {
        expect(write).not.toHaveBeenCalled();
      }
    };

    const expectConflict = (error: unknown, conflictType: string): void => {
      expect(error).toBeInstanceOf(DomainConflictException);
      expect((error as DomainConflictException).errors?.conflictType).toBe(
        conflictType
      );
    };

    it('refuses a day that has not started before looking for the bed', async () => {
      const error = await refusalOf({
        id: random.uuid(),
        handedOverAt: FUTURE
      });

      expect(error).toBeInstanceOf(InvalidArgumentException);
      expect((error as InvalidArgumentException).errors).toHaveProperty([
        'handedOverAt'
      ]);
      expectNothingWritten();
    });

    it.each([
      [
        'an unknown bed',
        (): Partial<HandOverBedInput> => ({ id: random.uuid() })
      ],
      [
        'a bed of a garden that is not shared',
        (): Partial<HandOverBedInput> => ({
          id: garden.addBed(garden.unshared).id
        })
      ],
      [
        'a garden that is not shared, also for a bed of someone else',
        (): Partial<HandOverBedInput> => ({
          id: garden.addBed(garden.shared).id,
          locationId: garden.unshared.id
        })
      ]
    ])('answers not found for %s', async (_label, overrides) => {
      expect(await refusalOf(overrides())).toBeInstanceOf(
        DomainNotFoundException
      );
      expectNothingWritten();
    });

    it('forbids giving a bed of someone else before looking at who receives it', async () => {
      const error = await refusalOf({
        id: garden.addBed(garden.shared, { bedType: 'container' }).id,
        locationId: garden.editorsOwn.id
      });

      expect(error).toBeInstanceOf(DomainForbiddenException);
      expectNothingWritten();
    });

    it('refuses a garden of the giver before a stale version', async () => {
      const error = await refusalOf({ locationId: garden.editorsOwn.id }, [
        pot.version + 1
      ]);

      expectConflict(error, 'sameOwner');
      expectNothingWritten();
    });

    it('refuses a stale version before the type of the bed', async () => {
      pot = garden.addBed(garden.editorsOwn, { bedType: 'in_ground' });

      expect(await refusalOf({}, [pot.version + 1])).toBeInstanceOf(
        DomainStaleVersionException
      );
      expectNothingWritten();
    });

    it('refuses a fixed bed before the day of its crops', async () => {
      pot = garden.addBed(garden.editorsOwn, { bedType: 'raised_bed' });
      cropIn(pot, '2026-03-01');

      expectConflict(
        await refusalOf({ handedOverAt: BEFORE_SOWING }),
        'immovableBedType'
      );
      expectNothingWritten();
    });

    it.each([
      CropGrowthStatus.GROWING,
      CropGrowthStatus.HARVESTED,
      CropGrowthStatus.DEAD
    ])(
      'names the first crop that was not yet in the bed, also a %s one',
      async (growthStatus) => {
        cropIn(pot, '2026-01-01');
        cropIn(pot, '2026-04-01');
        const first = cropIn(pot, '2026-03-01', { growthStatus });

        const error = await refusalOf({ handedOverAt: BEFORE_SOWING });

        expect(error).toBeInstanceOf(InvalidArgumentException);
        const { errors } = error as InvalidArgumentException;
        expect(errors).toHaveProperty(['handedOverAt']);
        expect(errors?.cropId).toBe(first.id);
        expectNothingWritten();
      }
    );

    it('stores nothing when the access ends after the checks', async () => {
      const run = unitOfWork.run.bind(unitOfWork);
      vi.spyOn(unitOfWork, 'run').mockImplementation(async (work) => {
        await garden.endAccess();
        return run(work);
      });

      expect(await refusalOf()).toBeInstanceOf(DomainNotFoundException);
      expectNothingWritten();
    });

    it('is a concurrent change when the bed changed after the checks', async () => {
      writes[0]?.mockRejectedValue(new DomainStaleVersionException('Stale'));

      const error = await refusalOf();

      expectConflict(error, 'concurrentModification');
      expect((error as DomainConflictException).errors?.bedId).toBe(pot.id);
      expect(record).not.toHaveBeenCalled();
    });

    it('does not present another failure as a concurrent change', async () => {
      const failure = new DomainNotFoundException('Bed');
      writes[0]?.mockRejectedValue(failure);

      expect(await refusalOf()).toBe(failure);
      expect(record).not.toHaveBeenCalled();
    });

    it('does not hide that a crop changed after the checks', async () => {
      cropIn(pot, '2026-03-01');
      writes[2]?.mockRejectedValue(new DomainStaleVersionException('Stale'));

      expect(await refusalOf()).toBeInstanceOf(DomainStaleVersionException);
      expect(publish).not.toHaveBeenCalled();
    });
  });
});
