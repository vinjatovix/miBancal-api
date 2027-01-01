import { UpdatePlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/UpdatePlantInstance.js';
import { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/CropGrowthStatus.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { Coordinates } from '../../../../../../src/shared/domain/value-objects/Coordinates.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { rejectedArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { PlantRepositoryMock } from '../../../Plants/__mocks__/PlantRepositoryMock.js';
import { PlantFactory } from '../../../Plants/domain/mothers/PlantFactory.js';
import { CropStartLogMock } from '../../__mocks__/CropStartLogMock.js';
import { PlantInstanceRepositoryMock } from '../../__mocks__/PlantInstanceRepositoryMock.js';
import { SeedLotLookupMock } from '../../__mocks__/SeedLotLookupMock.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';

describe('UpdatePlantInstance', () => {
  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let spatialService: CropSpatialService;
  let unitOfWork: UnitOfWorkMock;
  let seedLotLookup: SeedLotLookupMock;
  let cropStartLog: CropStartLogMock;
  let useCase: UpdatePlantInstance;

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
    spatialService = new CropSpatialService();
    unitOfWork = new UnitOfWorkMock();
    seedLotLookup = new SeedLotLookupMock();
    cropStartLog = new CropStartLogMock();

    useCase = new UpdatePlantInstance({
      gardenAccess: gardenAccessOver({
        bedRepository,
        plantInstanceRepository
      }),
      bedRepository,
      plantRepository,
      plantInstanceRepository,
      cropSpatialService: spatialService,
      seedLotLookup,
      unitOfWork,
      cropStartLog,
      clock: () => new Date()
    });
  });

  it('updates non-spatial attributes without modifying bed version', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      growthStatus: CropGrowthStatus.PLANTED,
      variety: 'Old'
    });
    plantInstanceRepository.addToStorage(crop);

    const result = await useCase.execute(
      {
        id: crop.id,
        growthStatus: CropGrowthStatus.GROWING,
        variety: 'New Variety'
      },
      user,
      [crop.version]
    );

    expect(result.growthStatus).toBe(CropGrowthStatus.GROWING);
    expect(result.variety).toBe('New Variety');
    expect(result.version).toBe(1);

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('clears variety and notes when they are sent as null', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      variety: 'Roma',
      notes: 'Near the edge'
    });
    plantInstanceRepository.addToStorage(crop);

    const result = await useCase.execute(
      { id: crop.id, variety: null, notes: null },
      user,
      [crop.version]
    );

    expect(result.variety).toBeUndefined();
    expect(result.notes).toBeUndefined();
    expect(result.version).toBe(1);
  });

  it('moves crop to new coordinates and increments bed version', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      plantId: plant.id,
      position: new Coordinates(10, 10)
    });
    plantInstanceRepository.addToStorage(crop);

    const result = await useCase.execute(
      {
        id: crop.id,
        position: { x: 80, y: 80 }
      },
      user,
      [crop.version]
    );

    expect(result.position).toEqual(new Coordinates(80, 80));
    expect(result.version).toBe(1);

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version + 1);
  });

  it('does not collide with self when moving slightly', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      plantId: plant.id,
      position: new Coordinates(50, 50)
    });
    plantInstanceRepository.addToStorage(crop);

    const result = await useCase.execute(
      {
        id: crop.id,
        position: { x: 51, y: 51 }
      },
      user,
      [crop.version]
    );

    expect(result.position).toEqual(new Coordinates(51, 51));
  });

  it('throws DomainConflictException when moving to coordinates that collide with another crop', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop1 = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      plantId: plant.id,
      position: new Coordinates(10, 10)
    });
    const crop2 = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      plantId: plant.id,
      position: new Coordinates(60, 60)
    });
    plantInstanceRepository.addToStorage(crop1);
    plantInstanceRepository.addToStorage(crop2);

    await expect(
      useCase.execute(
        {
          id: crop1.id,
          position: { x: 62, y: 62 }
        },
        user,
        [crop1.version]
      )
    ).rejects.toThrow(DomainConflictException);

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('moves a crop whose plant was later soft-deleted from the catalog', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random({ deletedAt: new Date() });
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      plantId: plant.id,
      position: new Coordinates(10, 10)
    });
    plantInstanceRepository.addToStorage(crop);

    const result = await useCase.execute(
      { id: crop.id, position: { x: 80, y: 80 } },
      user,
      [crop.version]
    );

    expect(result.position).toEqual(new Coordinates(80, 80));
  });

  it('leaves the bed version untouched when a move comes with invalid details', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      userId: createUserId(user.id),
      bedId: bed.id,
      plantId: plant.id,
      position: new Coordinates(10, 10)
    });
    plantInstanceRepository.addToStorage(crop);

    await expect(
      useCase.execute(
        {
          id: crop.id,
          position: { x: 80, y: 80 },
          variety: random.word().padEnd(101, 'x')
        },
        user,
        [crop.version]
      )
    ).rejects.toThrow(InvalidArgumentException);

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('throws DomainNotFoundException when crop does not exist', async () => {
    await expect(
      useCase.execute(
        {
          id: random.uuid(),
          growthStatus: CropGrowthStatus.HARVESTED
        },
        user,
        [0]
      )
    ).rejects.toThrow(DomainNotFoundException);
  });

  describe('unit of work', () => {
    function seedCrop(): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      crop: PlantInstance;
    } {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: bed.id,
        plantId: plant.id,
        position: new Coordinates(10, 10)
      });
      plantInstanceRepository.addToStorage(crop);

      return { bed, crop };
    }

    function traceWrites(): void {
      const raiseBed = unitOfWork.trace(
        'raiseBed',
        bedRepository.conditionalIncrementVersion.bind(bedRepository)
      );
      jest
        .spyOn(bedRepository, 'conditionalIncrementVersion')
        .mockImplementation(raiseBed);
      const writeCrop = unitOfWork.trace(
        'writeCrop',
        plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
      );
      jest
        .spyOn(plantInstanceRepository, 'updateWithDiff')
        .mockImplementation(writeCrop);
    }

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('raises the bed version and writes the moved crop inside one unit', async () => {
      const { crop } = seedCrop();
      const initialVersion = crop.version;
      traceWrites();

      const result = await useCase.execute(
        { id: crop.id, position: { x: 60, y: 60 } },
        user,
        [crop.version]
      );

      expect(unitOfWork.runCount).toBe(1);
      expect(unitOfWork.tracedCalls).toEqual([
        { name: 'raiseBed', insideUnit: true, unit: 1 },
        { name: 'writeCrop', insideUnit: true, unit: 1 }
      ]);
      expect(result.version).toBe(initialVersion + 1);
    });

    it('syncs the crop version outside the unit, so a retried unit syncs it once', async () => {
      const { crop } = seedCrop();
      const insideUnitAtSync: boolean[] = [];
      jest
        .spyOn(PlantInstance.prototype, 'syncVersion')
        .mockImplementation(() => {
          insideUnitAtSync.push(unitOfWork.isInsideUnit());
        });

      await useCase.execute({ id: crop.id, position: { x: 60, y: 60 } }, user, [
        crop.version
      ]);

      expect(insideUnitAtSync).toEqual([false]);
    });

    it('keeps a details-only edit out of any unit and leaves the bed version', async () => {
      const { bed, crop } = seedCrop();
      traceWrites();

      await useCase.execute(
        {
          id: crop.id,
          growthStatus: CropGrowthStatus.GROWING,
          notes: 'Mulched'
        },
        user,
        [crop.version]
      );

      expect(unitOfWork.runCount).toBe(0);
      expect(unitOfWork.tracedCalls).toEqual([
        { name: 'writeCrop', insideUnit: false, unit: 0 }
      ]);
      expect((await bedRepository.findById(bed.id))?.version).toBe(bed.version);
    });

    it('never opens a unit when the move breaks a placement rule', async () => {
      const { bed, crop } = seedCrop();

      await expect(
        useCase.execute(
          { id: crop.id, position: { x: bed.width.value + 50, y: 10 } },
          user,
          [crop.version]
        )
      ).rejects.toThrow(DomainConflictException);

      expect(unitOfWork.runCount).toBe(0);
    });

    it('never opens a unit for a stale If-Match', async () => {
      const { crop } = seedCrop();

      await expect(
        useCase.execute({ id: crop.id, position: { x: 60, y: 60 } }, user, [
          crop.version + 1
        ])
      ).rejects.toThrow(DomainStaleVersionException);

      expect(unitOfWork.runCount).toBe(0);
    });
  });

  describe('sowing day', () => {
    const seedSownCrop = (): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      crop: PlantInstance;
    } => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: bed.id,
        sownAt: PlantInstanceMother.sownOn('2026-03-10')
      });
      plantInstanceRepository.addToStorage(crop);

      return { bed, crop };
    };

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('corrects the sowing day without a unit of work and leaves the bed version', async () => {
      const { bed, crop } = seedSownCrop();

      const result = await useCase.execute(
        { id: crop.id, sownAt: '2026-03-01' },
        user,
        [crop.version]
      );

      expect(result.sownAt.toString()).toBe('2026-03-01');
      expect(
        plantInstanceRepository.getStored(crop.id)?.sownAt.toString()
      ).toBe('2026-03-01');
      expect(unitOfWork.runCount).toBe(0);
      expect((await bedRepository.findById(bed.id))?.version).toBe(bed.version);
    });

    it('hands storage an unchanged crop when the same sowing day is sent', async () => {
      const { crop } = seedSownCrop();
      const write = jest.spyOn(plantInstanceRepository, 'updateWithDiff');

      await useCase.execute({ id: crop.id, sownAt: '2026-03-10' }, user, [
        crop.version
      ]);

      const [current, updated] = write.mock.calls[0]!;
      expect(updated).toEqual(current);
    });

    it('refuses a sowing day that is not a real day', async () => {
      const { crop } = seedSownCrop();

      const rejection = useCase.execute(
        { id: crop.id, sownAt: '2026-02-30' },
        user,
        [crop.version]
      );

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      await expect(rejection).rejects.toHaveProperty(['errors', 'sownAt']);
      expect(
        plantInstanceRepository.getStored(crop.id)?.sownAt.toString()
      ).toBe('2026-03-10');
    });

    it('refuses a sowing day that is not a real day before looking up the crop', async () => {
      const rejection = useCase.execute(
        { id: random.uuid(), sownAt: '2026-02-30' },
        user,
        [0]
      );

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      expect(plantInstanceRepository.anyOwnerQueries).toEqual([]);
    });
  });

  describe('bought seedling', () => {
    const seedCrop = (
      overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
    ): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      crop: PlantInstance;
    } => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: bed.id,
        sownAt: PlantInstanceMother.sownOn('2026-05-10'),
        ...overrides
      });
      plantInstanceRepository.addToStorage(crop);

      return { bed, crop };
    };

    it('converts a crop in a unit of work with its planting and leaves the bed version', async () => {
      const { bed, crop } = seedCrop();

      await useCase.execute(
        {
          id: crop.id,
          sownAt: '2026-03-25',
          boughtSeedling: { plantedAt: '2026-05-10', sownAtEstimated: true }
        },
        user,
        [crop.version]
      );

      expect(
        plantInstanceRepository.getStored(crop.id)?.toPrimitives()
          .boughtSeedling
      ).toEqual({ plantedAt: '2026-05-10', sownAtEstimated: true });
      expect(unitOfWork.runCount).toBe(1);
      expect(cropStartLog.reports).toMatchObject([
        {
          crops: [
            {
              cropId: crop.id,
              before: undefined,
              after: { type: 'seedlingPlanting', bedId: bed.id }
            }
          ]
        }
      ]);
      expect((await bedRepository.findById(bed.id))?.version).toBe(bed.version);
    });

    it('clears the record of a bought seedling', async () => {
      const { crop } = seedCrop({
        sownAt: PlantInstanceMother.sownOn('2026-03-25'),
        boughtSeedling: PlantInstanceMother.seedlingRecord('2026-05-10')
      });

      const result = await useCase.execute(
        { id: crop.id, boughtSeedling: null },
        user,
        [crop.version]
      );

      expect(result.boughtSeedling).toBeUndefined();
      expect(result.sownAt.toString()).toBe('2026-03-25');
    });

    it('keeps the record when the change is absent', async () => {
      const { crop } = seedCrop({
        sownAt: PlantInstanceMother.sownOn('2026-03-25'),
        boughtSeedling: PlantInstanceMother.seedlingRecord('2026-05-10', true)
      });

      const result = await useCase.execute(
        { id: crop.id, notes: 'Hardened off' },
        user,
        [crop.version]
      );

      expect(result.toPrimitives().boughtSeedling).toEqual({
        plantedAt: '2026-05-10',
        sownAtEstimated: true
      });
    });

    it('refuses a planting day that is not a real day before looking up the crop', async () => {
      const rejection = useCase.execute(
        { id: random.uuid(), boughtSeedling: { plantedAt: '2026-02-30' } },
        user,
        [0]
      );

      await expect(rejection).rejects.toHaveProperty([
        'errors',
        'boughtSeedling.plantedAt'
      ]);
      expect(plantInstanceRepository.anyOwnerQueries).toEqual([]);
    });

    it('refuses a conversion without a planting day and saves nothing', async () => {
      const { crop } = seedCrop();
      const write = jest.spyOn(plantInstanceRepository, 'updateWithDiff');

      const rejection = useCase.execute(
        { id: crop.id, boughtSeedling: { sownAtEstimated: true } },
        user,
        [crop.version]
      );

      await expect(rejection).rejects.toHaveProperty([
        'errors',
        'boughtSeedling.plantedAt'
      ]);
      expect(write).not.toHaveBeenCalled();
      write.mockRestore();
    });
  });

  describe('placement rule of the bed', () => {
    const seedbedSize = {
      width: PositiveNumber.create(60),
      height: PositiveNumber.create(40)
    };

    const twoCrops = (
      overrides: Parameters<typeof BedFactory.fromUser>[1]
    ): { moving: PlantInstance } => {
      const bed = BedFactory.fromUser(user, { ...seedbedSize, ...overrides });
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.withMinSpacing(50);
      plantRepository.addToStorage(plant);
      const inBed = { userId: bed.userId, bedId: bed.id };
      const moving = PlantInstanceMother.fromPlantAtPosition(
        plant,
        30,
        30,
        inBed
      );
      plantInstanceRepository.addToStorage(moving);
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.fromPlantAtPosition(plant, 10, 10, inBed)
      );

      return { moving };
    };

    const moveTo = (
      crop: PlantInstance,
      x: number,
      y: number
    ): ReturnType<UpdatePlantInstance['execute']> =>
      useCase.execute({ id: crop.id, position: { x, y } }, user, [
        crop.version
      ]);

    it('moves a crop 3 cm from a neighbour in a seedbed', async () => {
      const { moving } = twoCrops({ bedType: 'seedbed' });

      await moveTo(moving, 13, 10);

      expect(plantInstanceRepository.getStored(moving.id)?.position).toEqual(
        new Coordinates(13, 10)
      );
    });

    it('refuses to move a crop onto a neighbour in a seedbed', async () => {
      const { moving } = twoCrops({ bedType: 'seedbed' });

      await expect(moveTo(moving, 10, 10)).rejects.toThrow(
        DomainConflictException
      );
      expect(plantInstanceRepository.getStored(moving.id)?.position).toEqual(
        new Coordinates(30, 30)
      );
    });

    it('lets a crop stay at its own position in a seedbed', async () => {
      const { moving } = twoCrops({ bedType: 'seedbed' });

      await expect(moveTo(moving, 30, 30)).resolves.toBeDefined();
    });

    it.each([{ bedType: 'container' as const }, {}])(
      'applies plant spacing to the same move in any other bed (%o)',
      async (overrides) => {
        const { moving } = twoCrops(overrides);

        await expect(moveTo(moving, 13, 10)).rejects.toThrow(
          DomainConflictException
        );
      }
    );
  });

  describe('a crop that arrived with a handover', () => {
    const arrivedCrop = (): PlantInstance => {
      const crop = PlantInstanceMother.arrived(
        {
          sownAt: '2026-03-10',
          arrivedAt: '2026-05-12',
          sownAtEstimated: true
        },
        { userId: createUserId(user.id) }
      );
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    it('loses the estimated mark in the write that corrects its sowing day', async () => {
      const crop = arrivedCrop();

      const updated = await useCase.execute(
        { id: crop.id, sownAt: '2026-03-20' },
        user,
        [crop.version]
      );

      expect(updated.toPrimitives()).toMatchObject({ sownAt: '2026-03-20' });
      expect(updated.toPrimitives().arrival).toStrictEqual({
        arrivedAt: '2026-05-12'
      });
      expect(
        plantInstanceRepository.getStored(crop.id)?.toPrimitives().arrival
      ).toStrictEqual({ arrivedAt: '2026-05-12' });
    });

    it('refuses a live seed lot of the gardener and writes nothing', async () => {
      const crop = arrivedCrop();
      const before = crop.toPrimitives();
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: crop.plantId,
        userId: user.id
      });

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute({ id: crop.id, seedLotId }, user, [crop.version])
      );

      expect(Object.keys(errors)).toEqual(['seedLotId']);
      expect(
        plantInstanceRepository.getStored(crop.id)?.toPrimitives()
      ).toEqual(before);
    });

    it.each([
      ['a sowing day after the arrival', { sownAt: '2026-05-13' }, 'sownAt'],
      [
        'a bought seedling record',
        { boughtSeedling: { plantedAt: '2026-05-12' } },
        'boughtSeedling'
      ],
      [
        'only the mark of a bought seedling',
        { boughtSeedling: { sownAtEstimated: true } },
        'boughtSeedling'
      ]
    ])('refuses %s and writes nothing', async (_case, change, field) => {
      const crop = arrivedCrop();
      const before = crop.toPrimitives();

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute({ id: crop.id, ...change }, user, [crop.version])
      );

      expect(Object.keys(errors)).toEqual([field]);
      expect(
        plantInstanceRepository.getStored(crop.id)?.toPrimitives()
      ).toEqual(before);
    });
  });

  describe('the seed lot and the germination day', () => {
    const ownCropSownFromLot = (plantId = PlantFactory.random().id) => {
      const crop = PlantInstanceMother.sownFromLot({
        userId: createUserId(user.id),
        plantId
      });
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    it('moves the crop to another live lot of its plant', async () => {
      const crop = ownCropSownFromLot();
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: crop.plantId,
        userId: user.id
      });

      const updated = await useCase.execute({ id: crop.id, seedLotId }, user, [
        crop.version
      ]);

      expect(updated.seedLotId).toBe(seedLotId);
      expect(updated.holeId).toBe(crop.holeId);
      expect(seedLotLookup.calls).toHaveLength(1);
    });

    it('refuses a lot of another plant and writes nothing', async () => {
      const crop = ownCropSownFromLot();
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: PlantFactory.random().id,
        userId: user.id
      });

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute({ id: crop.id, seedLotId }, user, [crop.version])
      );

      expect(Object.keys(errors)).toEqual(['seedLotId']);
      expect(plantInstanceRepository.getStored(crop.id)?.version).toBe(
        crop.version
      );
    });

    it('reads no lot when the current one is sent again, even after it was deleted', async () => {
      const crop = ownCropSownFromLot();

      const updated = await useCase.execute(
        { id: crop.id, seedLotId: crop.seedLotId! },
        user,
        [crop.version]
      );

      expect(updated.seedLotId).toBe(crop.seedLotId);
      expect(seedLotLookup.calls).toEqual([]);
    });

    it('clears the lot with null without reading any lot', async () => {
      const crop = ownCropSownFromLot();

      const updated = await useCase.execute(
        { id: crop.id, seedLotId: null },
        user,
        [crop.version]
      );

      expect(updated.seedLotId).toBeUndefined();
      expect(updated.holeId).toBe(crop.holeId);
      expect(seedLotLookup.calls).toEqual([]);
    });

    it('sets, corrects and clears the germination day', async () => {
      const crop = ownCropSownFromLot();

      const set = await useCase.execute(
        { id: crop.id, germinatedAt: '2026-03-09' },
        user,
        [crop.version]
      );
      expect(set.germinatedAt?.toString()).toBe('2026-03-09');

      const corrected = await useCase.execute(
        { id: crop.id, germinatedAt: '2026-03-10' },
        user,
        [set.version]
      );
      expect(corrected.germinatedAt?.toString()).toBe('2026-03-10');

      const cleared = await useCase.execute(
        { id: crop.id, germinatedAt: null },
        user,
        [corrected.version]
      );
      expect(cleared.germinatedAt).toBeUndefined();
    });

    it('blames the sowing day when its correction passes the germination day', async () => {
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        germinatedAt: PlantInstanceMother.germinatedOn('2026-03-09')
      });
      plantInstanceRepository.addToStorage(crop);

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute({ id: crop.id, sownAt: '2026-03-12' }, user, [
          crop.version
        ])
      );

      expect(Object.keys(errors)).toEqual(['sownAt']);
    });
  });

  describe('of the confirmed sowing', () => {
    const storedCrop = (
      overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
    ) => {
      const bed = BedFactory.fromUser(user);
      const crop = PlantInstanceMother.create({
        userId: createUserId(user.id),
        bedId: bed.id,
        version: 2,
        ...overrides
      });
      bedRepository.addToStorage(bed);
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    const update = (
      crop: PlantInstance,
      changes: Omit<Parameters<UpdatePlantInstance['execute']>[0], 'id'>
    ) => useCase.execute({ id: crop.id, ...changes }, user, [2]);

    it('follows it in the log inside a unit of work and leaves the version of the bed alone', async () => {
      const crop = storedCrop();
      const raiseBed = jest.spyOn(bedRepository, 'conditionalIncrementVersion');
      const follow = unitOfWork.trace(
        'follow',
        cropStartLog.follow.bind(cropStartLog)
      );
      jest.spyOn(cropStartLog, 'follow').mockImplementation(follow);

      const updated = await update(crop, { sownHere: true });

      expect(updated.sownHere).toBe(true);
      expect(updated.version).toBe(3);
      expect(raiseBed).not.toHaveBeenCalled();
      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(cropStartLog.reports).toMatchObject([
        {
          ownerId: user.id,
          actor: user.username,
          at: updated.metadata.updatedAt,
          crops: [
            {
              cropId: crop.id,
              before: undefined,
              after: { type: 'sowing', bedId: crop.bedId, day: crop.sownAt }
            }
          ]
        }
      ]);
    });

    it('tells the log the day before and after a correction', async () => {
      const crop = storedCrop({ sownHere: true });

      const { sownAt } = await update(crop, { sownAt: '2026-02-20' });

      expect(cropStartLog.reports[0]?.crops).toMatchObject([
        { before: { day: crop.sownAt }, after: { day: sownAt } }
      ]);
    });

    it.each([
      ['the notes', { notes: 'Two rows' }],
      ['the same day', { sownAt: PlantInstanceMother.DEFAULT_SOWN_AT }],
      ['the same confirmation', { sownHere: true }]
    ])(
      'opens no unit of work for %s of a confirmed crop',
      async (_case, changes) => {
        const raiseBed = jest.spyOn(
          bedRepository,
          'conditionalIncrementVersion'
        );

        await update(storedCrop({ sownHere: true }), changes);

        expect(unitOfWork.runCount).toBe(0);
        expect(raiseBed).not.toHaveBeenCalled();
        expect(cropStartLog.reports).toEqual([]);
      }
    );

    it('raises the version of the bed only for the move of a request that does both', async () => {
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const crop = storedCrop({ plantId: plant.id });
      const raiseBed = jest.spyOn(bedRepository, 'conditionalIncrementVersion');

      await update(crop, { sownHere: true, position: { x: 60, y: 60 } });

      expect(unitOfWork.runCount).toBe(1);
      expect(raiseBed).toHaveBeenCalledTimes(1);
      expect(cropStartLog.reports).toHaveLength(1);
    });

    it('fails with the log', async () => {
      const failure = new DomainConflictException('busy');
      jest.spyOn(cropStartLog, 'follow').mockRejectedValue(failure);

      await expect(update(storedCrop(), { sownHere: true })).rejects.toBe(
        failure
      );
    });
  });

  describe('of the planting of a bought seedling', () => {
    const PLANTED = '2026-05-10';

    const storedSeedling = (): PlantInstance => {
      const bed = BedFactory.fromUser(user);
      const plant = PlantFactory.random();
      const crop = PlantInstanceMother.boughtSeedling(
        { plantedAt: PLANTED, sownAt: '2026-03-25' },
        {
          userId: createUserId(user.id),
          bedId: bed.id,
          plantId: plant.id,
          version: 2
        }
      );
      bedRepository.addToStorage(bed);
      plantRepository.addToStorage(plant);
      plantInstanceRepository.addToStorage(crop);

      return crop;
    };

    const update = (
      crop: PlantInstance,
      changes: Omit<Parameters<UpdatePlantInstance['execute']>[0], 'id'>
    ) => useCase.execute({ id: crop.id, ...changes }, user, [2]);

    it.each([
      ['the same day', { plantedAt: PLANTED }],
      ['an empty record', {}]
    ])(
      'tells it to the log again for %s and keeps both versions',
      async (_case, boughtSeedling) => {
        const crop = storedSeedling();
        const { start } = crop;
        const raiseBed = jest.spyOn(
          bedRepository,
          'conditionalIncrementVersion'
        );

        const updated = await update(crop, { boughtSeedling });

        expect(updated.version).toBe(2);
        expect(raiseBed).not.toHaveBeenCalled();
        expect(start?.type).toBe('seedlingPlanting');
        expect(cropStartLog.reports.map(({ crops }) => crops)).toEqual([
          [
            {
              cropId: crop.id,
              plantId: crop.plantId,
              before: start,
              after: start
            }
          ]
        ]);
      }
    );

    it.each([
      ['the sowing day', { sownAt: '2026-03-20' }],
      ['the notes', { notes: 'Two rows' }],
      ['the position', { position: { x: 60, y: 60 } }]
    ])('tells nothing to the log for %s', async (_case, changes) => {
      await update(storedSeedling(), changes);

      expect(cropStartLog.reports).toEqual([]);
    });
  });
});
