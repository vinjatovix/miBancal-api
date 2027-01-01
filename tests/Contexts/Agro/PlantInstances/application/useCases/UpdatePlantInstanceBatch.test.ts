import { UpdatePlantInstanceBatch } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/UpdatePlantInstanceBatch.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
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

describe('UpdatePlantInstanceBatch', () => {
  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let spatialService: CropSpatialService;
  let unitOfWork: UnitOfWorkMock;
  let seedLotLookup: SeedLotLookupMock;
  let cropStartLog: CropStartLogMock;
  let useCase: UpdatePlantInstanceBatch;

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

    useCase = new UpdatePlantInstanceBatch({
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

  it('updates details and positions of multiple crops in a bed and increments bed version', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop1 = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(20, 20),
      version: 0
    });
    const crop2 = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(80, 80),
      version: 1
    });
    plantInstanceRepository.addToStorage(crop1);
    plantInstanceRepository.addToStorage(crop2);

    const input = {
      items: [
        {
          id: crop1.id,
          version: 0,
          position: { x: 25, y: 25 },
          growthStatus: CropGrowthStatus.GROWING,
          variety: 'Beefsteak'
        },
        {
          id: crop2.id,
          version: 1,
          notes: 'Healthy leaves'
        }
      ]
    };

    const results = await useCase.execute(input, user);

    expect(results).toHaveLength(2);
    expect(results[0]?.id).toBe(crop1.id);
    expect(results[1]?.id).toBe(crop2.id);

    const storedCrop1 = plantInstanceRepository.getStored(crop1.id);
    expect(storedCrop1?.position).toEqual(new Coordinates(25, 25));
    expect(storedCrop1?.growthStatus).toBe(CropGrowthStatus.GROWING);
    expect(storedCrop1?.variety).toBe('Beefsteak');
    expect(storedCrop1?.version).toBe(1);

    const storedCrop2 = plantInstanceRepository.getStored(crop2.id);
    expect(storedCrop2?.notes).toBe('Healthy leaves');
    expect(storedCrop2?.version).toBe(2);

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version + 1);
  });

  it('updates crops and raises bed version inside one unit of work', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 0
    });
    plantInstanceRepository.addToStorage(crop);

    const raiseBed = unitOfWork.trace(
      'raiseBed',
      bedRepository.conditionalIncrementVersion.bind(bedRepository)
    );
    jest
      .spyOn(bedRepository, 'conditionalIncrementVersion')
      .mockImplementation(raiseBed);

    const updateWithDiff = unitOfWork.trace(
      'updateWithDiff',
      plantInstanceRepository.updateWithDiff.bind(plantInstanceRepository)
    );
    jest
      .spyOn(plantInstanceRepository, 'updateWithDiff')
      .mockImplementation(updateWithDiff);

    await useCase.execute(
      {
        items: [{ id: crop.id, version: 0, notes: 'Updated notes' }]
      },
      user
    );

    expect(unitOfWork.runCount).toBe(1);
    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'raiseBed', insideUnit: true, unit: 1 },
      { name: 'updateWithDiff', insideUnit: true, unit: 1 }
    ]);
  });

  it('allows swapping positions between two batch crops without self-blocking', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop1 = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(20, 20),
      version: 0
    });
    const crop2 = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(60, 60),
      version: 0
    });
    plantInstanceRepository.addToStorage(crop1);
    plantInstanceRepository.addToStorage(crop2);

    const input = {
      items: [
        { id: crop1.id, version: 0, position: { x: 60, y: 60 } },
        { id: crop2.id, version: 0, position: { x: 20, y: 20 } }
      ]
    };

    const results = await useCase.execute(input, user);

    expect(results[0]?.position).toEqual(new Coordinates(60, 60));
    expect(results[1]?.position).toEqual(new Coordinates(20, 20));

    const storedCrop1 = plantInstanceRepository.getStored(crop1.id);
    const storedCrop2 = plantInstanceRepository.getStored(crop2.id);
    expect(storedCrop1?.position).toEqual(new Coordinates(60, 60));
    expect(storedCrop2?.position).toEqual(new Coordinates(20, 20));
  });

  it('preserves the order of input items in the returned array', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const cropA = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 0
    });
    const cropB = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      version: 0
    });
    plantInstanceRepository.addToStorage(cropB);
    plantInstanceRepository.addToStorage(cropA);

    const input = {
      items: [
        { id: cropA.id, version: 0, notes: 'A' },
        { id: cropB.id, version: 0, notes: 'B' }
      ]
    };

    const results = await useCase.execute(input, user);

    expect(results).toHaveLength(2);
    expect(results[0]?.id).toBe(cropA.id);
    expect(results[1]?.id).toBe(cropB.id);
  });

  it('skips spatial movement validation when no crop position is updated', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(20, 20),
      version: 0
    });
    plantInstanceRepository.addToStorage(crop);

    const spatialSpy = jest.spyOn(spatialService, 'validateBatchMovement');

    const input = {
      items: [
        {
          id: crop.id,
          version: 0,
          growthStatus: CropGrowthStatus.GROWING,
          notes: 'Just notes'
        }
      ]
    };

    await useCase.execute(input, user);

    expect(spatialSpy).not.toHaveBeenCalled();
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
            { id: crop.id, version: 0 },
            { id: missingId, version: 0 }
          ]
        },
        user
      )
    ).rejects.toThrow(DomainNotFoundException);

    const storedCrop = plantInstanceRepository.getStored(crop.id);
    expect(storedCrop?.version).toBe(crop.version);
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
            { id: crop1.id, version: 0 },
            { id: crop2.id, version: 0 }
          ]
        },
        user
      )
    ).rejects.toThrow(InvalidArgumentException);

    const storedCrop1 = plantInstanceRepository.getStored(crop1.id);
    const storedCrop2 = plantInstanceRepository.getStored(crop2.id);
    expect(storedCrop1?.version).toBe(0);
    expect(storedCrop2?.version).toBe(0);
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
      version: 3
    });
    plantInstanceRepository.addToStorage(crop);

    await expect(
      useCase.execute(
        {
          items: [{ id: crop.id, version: 2 }]
        },
        user
      )
    ).rejects.toThrow(DomainStaleVersionException);

    const storedCrop = plantInstanceRepository.getStored(crop.id);
    expect(storedCrop?.version).toBe(3);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('rejects with DomainConflictException when relocated crop collides with a fixed neighbor', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const movingCrop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(20, 20),
      version: 0
    });
    const fixedCrop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(50, 50),
      version: 0
    });
    plantInstanceRepository.addToStorage(movingCrop);
    plantInstanceRepository.addToStorage(fixedCrop);

    const input = {
      items: [{ id: movingCrop.id, version: 0, position: { x: 50.1, y: 50 } }]
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );

    const storedMovingCrop = plantInstanceRepository.getStored(movingCrop.id);
    expect(storedMovingCrop?.position).toEqual(new Coordinates(20, 20));
    expect(storedMovingCrop?.version).toBe(0);

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('preserves existing crop position when item position is omitted in batch update', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(30, 40),
      version: 0
    });
    plantInstanceRepository.addToStorage(crop);

    const input = {
      items: [{ id: crop.id, version: 0, notes: 'Updated notes' }]
    };

    await useCase.execute(input, user);

    const storedCrop = plantInstanceRepository.getStored(crop.id);
    expect(storedCrop?.position).toEqual(new Coordinates(30, 40));
    expect(storedCrop?.notes).toBe('Updated notes');
  });

  it('keeps position undefined when both item position and crop position are undefined', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const crop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: undefined,
      version: 0
    });
    plantInstanceRepository.addToStorage(crop);

    const input = {
      items: [{ id: crop.id, version: 0, notes: 'Unplaced crop notes' }]
    };

    await useCase.execute(input, user);

    const storedCrop = plantInstanceRepository.getStored(crop.id);
    expect(storedCrop?.position).toBeUndefined();
    expect(storedCrop?.notes).toBe('Unplaced crop notes');
  });

  describe('sowing day', () => {
    const seedSownCrops = (): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      first: ReturnType<typeof PlantInstanceMother.create>;
      second: ReturnType<typeof PlantInstanceMother.create>;
    } => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const sownCrop = (): ReturnType<typeof PlantInstanceMother.create> =>
        PlantInstanceMother.create({
          bedId: bed.id,
          userId: createUserId(user.id),
          sownAt: PlantInstanceMother.sownOn('2026-03-10')
        });
      const first = sownCrop();
      const second = sownCrop();
      plantInstanceRepository.addToStorage(first);
      plantInstanceRepository.addToStorage(second);

      return { bed, first, second };
    };

    it('corrects the sowing day of each crop and raises each version once', async () => {
      const { bed, first, second } = seedSownCrops();

      await useCase.execute(
        {
          items: [
            { id: first.id, version: 0, sownAt: '2026-03-01' },
            { id: second.id, version: 0, sownAt: '2026-03-05' }
          ]
        },
        user
      );

      const storedFirst = plantInstanceRepository.getStored(first.id);
      const storedSecond = plantInstanceRepository.getStored(second.id);
      expect(storedFirst?.sownAt.toString()).toBe('2026-03-01');
      expect(storedFirst?.version).toBe(1);
      expect(storedSecond?.sownAt.toString()).toBe('2026-03-05');
      expect(storedSecond?.version).toBe(1);
      expect((await bedRepository.findById(bed.id))?.version).toBe(
        bed.version + 1
      );
    });

    it('refuses an item whose sowing day is not a real day and writes nothing', async () => {
      const { bed, first, second } = seedSownCrops();

      const rejection = useCase.execute(
        {
          items: [
            { id: first.id, version: 0, sownAt: '2026-03-01' },
            { id: second.id, version: 0, sownAt: '2026-02-30' }
          ]
        },
        user
      );

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      await expect(rejection).rejects.toHaveProperty([
        'errors',
        'items.1.sownAt'
      ]);
      expect(
        plantInstanceRepository.getStored(first.id)?.sownAt.toString()
      ).toBe('2026-03-10');
      expect((await bedRepository.findById(bed.id))?.version).toBe(bed.version);
    });
  });

  describe('bought seedlings', () => {
    const seedCrops = (): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      first: ReturnType<typeof PlantInstanceMother.create>;
      second: ReturnType<typeof PlantInstanceMother.create>;
    } => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const crop = (): ReturnType<typeof PlantInstanceMother.create> =>
        PlantInstanceMother.create({
          bedId: bed.id,
          userId: createUserId(user.id),
          sownAt: PlantInstanceMother.sownOn('2026-05-10')
        });
      const first = crop();
      const second = crop();
      plantInstanceRepository.addToStorage(first);
      plantInstanceRepository.addToStorage(second);

      return { bed, first, second };
    };

    it('converts each crop with its own days and raises the bed version once', async () => {
      const { bed, first, second } = seedCrops();

      await useCase.execute(
        {
          items: [
            {
              id: first.id,
              version: 0,
              sownAt: '2026-03-25',
              boughtSeedling: { plantedAt: '2026-05-10' }
            },
            {
              id: second.id,
              version: 0,
              sownAt: '2026-04-01',
              boughtSeedling: { plantedAt: '2026-05-12', sownAtEstimated: true }
            }
          ]
        },
        user
      );

      expect(
        plantInstanceRepository.getStored(first.id)?.toPrimitives()
          .boughtSeedling
      ).toEqual({ plantedAt: '2026-05-10' });
      expect(
        plantInstanceRepository.getStored(second.id)?.toPrimitives()
          .boughtSeedling
      ).toEqual({ plantedAt: '2026-05-12', sownAtEstimated: true });
      expect((await bedRepository.findById(bed.id))?.version).toBe(
        bed.version + 1
      );
    });

    it('refuses an item whose nursery name is too long, naming the item', async () => {
      const { first, second } = seedCrops();

      const rejection = useCase.execute(
        {
          items: [
            { id: first.id, version: 0 },
            {
              id: second.id,
              version: 0,
              boughtSeedling: {
                plantedAt: '2026-05-10',
                nursery: 'v'.repeat(101)
              }
            }
          ]
        },
        user
      );

      await expect(rejection).rejects.toHaveProperty('errors', {
        'items.1.boughtSeedling.nursery': expect.any(String) as string
      });
    });

    it('refuses an item whose planting day is not a real day, naming the item', async () => {
      const { first, second } = seedCrops();

      const rejection = useCase.execute(
        {
          items: [
            { id: first.id, version: 0 },
            {
              id: second.id,
              version: 0,
              boughtSeedling: { plantedAt: '2026-02-30' }
            }
          ]
        },
        user
      );

      await expect(rejection).rejects.toHaveProperty([
        'errors',
        'items.1.boughtSeedling.plantedAt'
      ]);
    });

    it('refuses the batch when an item cannot be converted and writes nothing', async () => {
      const { bed, first, second } = seedCrops();
      const write = jest.spyOn(plantInstanceRepository, 'updateWithDiff');

      const rejection = useCase.execute(
        {
          items: [
            {
              id: first.id,
              version: 0,
              sownAt: '2026-03-25',
              boughtSeedling: { plantedAt: '2026-05-10' }
            },
            { id: second.id, version: 0, boughtSeedling: {} }
          ]
        },
        user
      );

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      expect(write).not.toHaveBeenCalled();
      expect((await bedRepository.findById(bed.id))?.version).toBe(bed.version);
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
    ): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      first: ReturnType<typeof PlantInstanceMother.create>;
      second: ReturnType<typeof PlantInstanceMother.create>;
    } => {
      const bed = BedFactory.fromUser(user, { ...seedbedSize, ...overrides });
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.withMinSpacing(50);
      plantRepository.addToStorage(plant);
      const inBed = { userId: bed.userId, bedId: bed.id };
      const first = PlantInstanceMother.fromPlantAtPosition(
        plant,
        10,
        10,
        inBed
      );
      const second = PlantInstanceMother.fromPlantAtPosition(
        plant,
        30,
        30,
        inBed
      );
      plantInstanceRepository.addToStorage(first);
      plantInstanceRepository.addToStorage(second);

      return { bed, first, second };
    };

    it('moves two crops 3 cm from each other in a seedbed', async () => {
      const { first, second } = twoCrops({ bedType: 'seedbed' });

      await useCase.execute(
        {
          items: [
            { id: first.id, version: 0, position: { x: 20, y: 20 } },
            { id: second.id, version: 0, position: { x: 23, y: 20 } }
          ]
        },
        user
      );

      expect(plantInstanceRepository.getStored(second.id)?.position).toEqual(
        new Coordinates(23, 20)
      );
    });

    it('refuses to move a crop onto another in a seedbed and writes nothing', async () => {
      const { bed, first, second } = twoCrops({ bedType: 'seedbed' });

      await expect(
        useCase.execute(
          {
            items: [{ id: second.id, version: 0, position: { x: 10, y: 10 } }]
          },
          user
        )
      ).rejects.toThrow(DomainConflictException);
      expect(plantInstanceRepository.getStored(second.id)?.position).toEqual(
        new Coordinates(30, 30)
      );
      expect(plantInstanceRepository.getStored(first.id)?.version).toBe(0);
      expect((await bedRepository.findById(bed.id))?.version).toBe(bed.version);
    });

    it.each([{ bedType: 'raised_bed' as const }, {}])(
      'applies plant spacing to the same batch in any other bed (%o)',
      async (overrides) => {
        const { first, second } = twoCrops(overrides);

        await expect(
          useCase.execute(
            {
              items: [
                { id: first.id, version: 0, position: { x: 20, y: 20 } },
                { id: second.id, version: 0, position: { x: 23, y: 20 } }
              ]
            },
            user
          )
        ).rejects.toThrow(DomainConflictException);
      }
    );
  });

  describe('crops that arrived with a handover', () => {
    const arrivedCrops = (): PlantInstance[] => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const crops = [1, 2].map(() =>
        PlantInstanceMother.arrived(
          {
            sownAt: '2026-03-10',
            arrivedAt: '2026-05-12',
            sownAtEstimated: true
          },
          {
            userId: createUserId(user.id),
            bedId: bed.id,
            plantId: plant.id
          }
        )
      );
      crops.forEach((crop) => plantInstanceRepository.addToStorage(crop));

      return crops;
    };

    it('removes the estimated mark only from the crop whose sowing day changes', async () => {
      const [corrected, noted] = arrivedCrops();

      const updated = await useCase.execute(
        {
          items: [
            { id: corrected!.id, version: 0, sownAt: '2026-03-20' },
            { id: noted!.id, version: 0, notes: 'Strong stem' }
          ]
        },
        user
      );

      expect(updated.map((crop) => crop.toPrimitives().arrival)).toStrictEqual([
        { arrivedAt: '2026-05-12' },
        { arrivedAt: '2026-05-12', sownAtEstimated: true }
      ]);
    });

    it('blames the item that names a live seed lot of the gardener', async () => {
      const [fine, sourced] = arrivedCrops();
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: sourced!.plantId,
        userId: user.id
      });

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          {
            items: [
              { id: fine!.id, version: 0, notes: 'fine' },
              { id: sourced!.id, version: 0, seedLotId }
            ]
          },
          user
        )
      );

      expect(Object.keys(errors)).toEqual(['items.1.seedLotId']);
      expect(unitOfWork.runCount).toBe(0);
    });

    it.each([
      [{ sownAt: '2026-05-13' }, 'items.1.sownAt'],
      [{ boughtSeedling: { sownAtEstimated: true } }, 'items.1.boughtSeedling']
    ])('blames the item that sends %j', async (change, field) => {
      const [fine, refused] = arrivedCrops();

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          {
            items: [
              { id: fine!.id, version: 0, notes: 'fine' },
              { id: refused!.id, version: 0, ...change }
            ]
          },
          user
        )
      );

      expect(Object.keys(errors)).toEqual([field]);
      expect(unitOfWork.runCount).toBe(0);
    });
  });

  describe('the seed lot and the germination day', () => {
    it('reads the lots once for every item that moves to a new lot', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const crops = [1, 2, 3].map(() =>
        PlantInstanceMother.sownFromLot({
          userId: createUserId(user.id),
          bedId: bed.id,
          plantId: plant.id
        })
      );
      crops.forEach((crop) => plantInstanceRepository.addToStorage(crop));
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: plant.id,
        userId: user.id
      });

      const updated = await useCase.execute(
        {
          items: crops.map((crop) => ({
            id: crop.id,
            version: crop.version,
            seedLotId
          }))
        },
        user
      );

      expect(updated.map((crop) => crop.seedLotId)).toEqual([
        seedLotId,
        seedLotId,
        seedLotId
      ]);
      expect(seedLotLookup.calls).toEqual([
        { ids: [seedLotId], userId: user.id }
      ]);
    });

    it('refuses a foreign lot at its item and writes no crop', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const crops = [1, 2].map(() =>
        PlantInstanceMother.create({
          userId: createUserId(user.id),
          bedId: bed.id,
          plantId: plant.id
        })
      );
      crops.forEach((crop) => plantInstanceRepository.addToStorage(crop));
      const foreignLotId = randomSeedLotId();
      seedLotLookup.given({
        id: foreignLotId,
        plantId: plant.id,
        userId: random.uuid()
      });

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          {
            items: [
              { id: crops[0]!.id, version: 0, notes: 'fine' },
              { id: crops[1]!.id, version: 0, seedLotId: foreignLotId }
            ]
          },
          user
        )
      );

      expect(Object.keys(errors)).toEqual(['items.1.seedLotId']);
      expect(
        plantInstanceRepository.getStored(crops[0]!.id)?.notes
      ).toBeUndefined();
      expect(unitOfWork.runCount).toBe(0);
    });

    it('blames the item whose germination day comes before its sowing', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const [fine, misdated] = [1, 2].map(() =>
        PlantInstanceMother.create({
          userId: createUserId(user.id),
          bedId: bed.id,
          plantId: plant.id
        })
      );
      plantInstanceRepository.addToStorage(fine!);
      plantInstanceRepository.addToStorage(misdated!);

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          {
            items: [
              { id: fine!.id, version: 0, notes: 'fine' },
              { id: misdated!.id, version: 0, germinatedAt: '2026-02-01' }
            ]
          },
          user
        )
      );

      expect(Object.keys(errors)).toEqual(['items.1.germinatedAt']);
    });
  });

  describe('of confirmed sowings', () => {
    const storedCrops = () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);

      return [true, false, true].map((confirmed) => {
        const crop = PlantInstanceMother.create({
          userId: createUserId(user.id),
          bedId: bed.id,
          ...(confirmed && { sownHere: true })
        });
        plantInstanceRepository.addToStorage(crop);

        return crop;
      });
    };

    it('follows only those that change, in one call inside the unit of work', async () => {
      const [withdrawn, confirmed, noted] = storedCrops();
      const follow = unitOfWork.trace(
        'follow',
        cropStartLog.follow.bind(cropStartLog)
      );
      jest.spyOn(cropStartLog, 'follow').mockImplementation(follow);

      const updated = await useCase.execute(
        {
          items: [
            { id: withdrawn!.id, version: 0, sownHere: false },
            { id: confirmed!.id, version: 0, sownHere: true },
            { id: noted!.id, version: 0, notes: 'Two rows' }
          ]
        },
        user
      );

      expect(updated.map(({ version }) => version)).toEqual([1, 1, 1]);
      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(cropStartLog.reports.map(({ crops }) => crops)).toMatchObject([
        [
          {
            cropId: withdrawn!.id,
            before: { day: withdrawn!.sownAt },
            after: undefined
          },
          {
            cropId: confirmed!.id,
            before: undefined,
            after: { day: confirmed!.sownAt }
          }
        ]
      ]);
    });

    it('tells again the plantings whose record is saved, and no other', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const [sameDay, emptyRecord, noted, resown] = Array.from(
        { length: 4 },
        () => {
          const crop = PlantInstanceMother.boughtSeedling(
            { plantedAt: '2026-05-10', sownAt: '2026-03-25' },
            { userId: createUserId(user.id), bedId: bed.id }
          );
          plantInstanceRepository.addToStorage(crop);

          return crop;
        }
      );

      const updated = await useCase.execute(
        {
          items: [
            {
              id: sameDay!.id,
              version: 0,
              boughtSeedling: { plantedAt: '2026-05-10' }
            },
            { id: emptyRecord!.id, version: 0, boughtSeedling: {} },
            { id: noted!.id, version: 0, notes: 'Two rows' },
            { id: resown!.id, version: 0, sownAt: '2026-03-20' }
          ]
        },
        user
      );

      expect(updated.map(({ version }) => version)).toEqual([0, 0, 1, 1]);
      expect(cropStartLog.reports.map(({ crops }) => crops)).toEqual([
        [sameDay!, emptyRecord!].map(({ id, plantId, start }) => ({
          cropId: id,
          plantId,
          before: start,
          after: start
        }))
      ]);
    });

    it('answers the stored versions when the unit of work repeats', async () => {
      const [, crop] = storedCrops();
      unitOfWork.retryWorkOnce();
      jest
        .spyOn(plantInstanceRepository, 'updateWithDiff')
        .mockResolvedValue('written');
      jest
        .spyOn(bedRepository, 'conditionalIncrementVersion')
        .mockResolvedValue();

      const updated = await useCase.execute(
        { items: [{ id: crop!.id, version: 0, sownHere: true }] },
        user
      );

      expect(updated.map(({ version }) => version)).toEqual([1]);
      expect(cropStartLog.reports).toHaveLength(2);
    });
  });
});
