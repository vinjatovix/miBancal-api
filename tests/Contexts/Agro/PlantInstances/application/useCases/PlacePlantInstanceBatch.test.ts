import {
  PlacePlantInstanceBatch,
  type PlacePlantInstanceBatchItemInput
} from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/PlacePlantInstanceBatch.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/CropGrowthStatus.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException,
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

describe('PlacePlantInstanceBatch', () => {
  const SOWN_AT = '2026-03-01';
  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let spatialService: CropSpatialService;
  let unitOfWork: UnitOfWorkMock;
  let seedLotLookup: SeedLotLookupMock;
  let cropStartLog: CropStartLogMock;
  let useCase: PlacePlantInstanceBatch;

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

    useCase = new PlacePlantInstanceBatch({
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

  it('places multiple crops in a bed successfully and increments the bed version', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const cropId1 = random.uuid();
    const cropId2 = random.uuid();

    const input = {
      bedId: bed.id,
      items: [
        {
          id: cropId1,
          plantId: plant.id,
          sownAt: SOWN_AT,
          position: { x: 20, y: 20 },
          growthStatus: CropGrowthStatus.SEEDED,
          variety: 'Cherry',
          notes: 'Row 1'
        },
        {
          id: cropId2,
          plantId: plant.id,
          sownAt: SOWN_AT,
          position: { x: 80, y: 80 },
          growthStatus: CropGrowthStatus.PLANTED
        }
      ]
    };

    const results = await useCase.execute(input, user);

    expect(results).toHaveLength(2);

    const storedCrop1 = plantInstanceRepository.getStored(cropId1);
    expect(storedCrop1).toMatchObject({
      id: cropId1,
      bedId: bed.id,
      plantId: plant.id,
      userId: user.id,
      position: new Coordinates(20, 20),
      growthStatus: CropGrowthStatus.SEEDED,
      variety: 'Cherry',
      notes: 'Row 1',
      version: 0
    });

    const storedCrop2 = plantInstanceRepository.getStored(cropId2);
    expect(storedCrop2).toMatchObject({
      id: cropId2,
      bedId: bed.id,
      plantId: plant.id,
      userId: user.id,
      position: new Coordinates(80, 80),
      growthStatus: CropGrowthStatus.PLANTED,
      version: 0
    });
    expect(storedCrop2?.variety).toBeUndefined();
    expect(storedCrop2?.notes).toBeUndefined();

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version + 1);
  });

  it('persists all crops and raises the bed version atomically inside a single unit of work', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const raiseBed = unitOfWork.trace(
      'raiseBed',
      bedRepository.conditionalIncrementVersion.bind(bedRepository)
    );
    jest
      .spyOn(bedRepository, 'conditionalIncrementVersion')
      .mockImplementation(raiseBed);

    const saveMany = unitOfWork.trace(
      'saveMany',
      plantInstanceRepository.saveMany.bind(plantInstanceRepository)
    );
    jest
      .spyOn(plantInstanceRepository, 'saveMany')
      .mockImplementation(saveMany);

    await useCase.execute(
      {
        bedId: bed.id,
        items: [
          { id: random.uuid(), plantId: plant.id, sownAt: SOWN_AT },
          { id: random.uuid(), plantId: plant.id, sownAt: SOWN_AT }
        ]
      },
      user
    );

    expect(unitOfWork.runCount).toBe(1);
    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'raiseBed', insideUnit: true, unit: 1 },
      { name: 'saveMany', insideUnit: true, unit: 1 }
    ]);
  });

  it('rejects with DomainNotFoundException if target bed is not found', async () => {
    const unknownBedId = random.uuid();

    await expect(
      useCase.execute(
        {
          bedId: unknownBedId,
          items: [
            { id: random.uuid(), plantId: random.uuid(), sownAt: SOWN_AT }
          ]
        },
        user
      )
    ).rejects.toThrow(DomainNotFoundException);
  });

  it('rejects with DomainNotFoundException if any plantId is not in the catalog', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const existingPlant = PlantFactory.random();
    plantRepository.addToStorage(existingPlant);
    const missingPlantId = random.uuid();

    await expect(
      useCase.execute(
        {
          bedId: bed.id,
          items: [
            { id: random.uuid(), plantId: existingPlant.id, sownAt: SOWN_AT },
            { id: random.uuid(), plantId: missingPlantId, sownAt: SOWN_AT }
          ]
        },
        user
      )
    ).rejects.toThrow(DomainNotFoundException);

    expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('rejects with DomainConflictException when two crops in the batch collide internally', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const input = {
      bedId: bed.id,
      items: [
        {
          id: random.uuid(),
          plantId: plant.id,
          sownAt: SOWN_AT,
          position: { x: 50, y: 50 }
        },
        {
          id: random.uuid(),
          plantId: plant.id,
          sownAt: SOWN_AT,
          position: { x: 50.1, y: 50 }
        }
      ]
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );

    expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('rejects with DomainConflictException when a batch crop collides with an existing bed crop', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const existingCrop = PlantInstanceMother.create({
      bedId: bed.id,
      userId: createUserId(user.id),
      plantId: plant.id,
      position: new Coordinates(50, 50)
    });
    plantInstanceRepository.addToStorage(existingCrop);

    const input = {
      bedId: bed.id,
      items: [
        {
          id: random.uuid(),
          plantId: plant.id,
          sownAt: SOWN_AT,
          position: { x: 50.5, y: 50 }
        }
      ]
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );

    expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('rejects with DomainConflictException when a batch crop is out of bed bounds', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const input = {
      bedId: bed.id,
      items: [
        {
          id: random.uuid(),
          plantId: plant.id,
          sownAt: SOWN_AT,
          position: { x: bed.width.value + 10, y: 50 }
        }
      ]
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );

    expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  describe('sowing day', () => {
    it('stores the sowing day of each item', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const earlyId = random.uuid();
      const lateId = random.uuid();

      await useCase.execute(
        {
          bedId: bed.id,
          items: [
            { id: earlyId, plantId: plant.id, sownAt: '2026-03-01' },
            { id: lateId, plantId: plant.id, sownAt: '2026-03-15' }
          ]
        },
        user
      );

      expect(
        plantInstanceRepository.getStored(earlyId)?.sownAt.toString()
      ).toBe('2026-03-01');
      expect(plantInstanceRepository.getStored(lateId)?.sownAt.toString()).toBe(
        '2026-03-15'
      );
    });

    it('refuses an item whose sowing day is not a real day and stores nothing', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);

      const rejection = useCase.execute(
        {
          bedId: bed.id,
          items: [
            { id: random.uuid(), plantId: plant.id, sownAt: SOWN_AT },
            { id: random.uuid(), plantId: plant.id, sownAt: SOWN_AT },
            { id: random.uuid(), plantId: plant.id, sownAt: '2026-02-30' }
          ]
        },
        user
      );

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      await expect(rejection).rejects.toHaveProperty([
        'errors',
        'items.2.sownAt'
      ]);
      expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
      expect(unitOfWork.runCount).toBe(0);
    });
  });

  describe('bought seedlings', () => {
    const setUp = (): { bedId: string; plantId: string } => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);

      return { bedId: bed.id, plantId: plant.id };
    };

    it('keeps the origin and days of each item', async () => {
      const { bedId, plantId } = setUp();
      const ordinaryId = random.uuid();
      const earlyId = random.uuid();
      const lateId = random.uuid();

      await useCase.execute(
        {
          bedId,
          items: [
            { id: ordinaryId, plantId, sownAt: '2026-05-10' },
            {
              id: earlyId,
              plantId,
              sownAt: '2026-03-25',
              boughtSeedling: { plantedAt: '2026-05-01' }
            },
            {
              id: lateId,
              plantId,
              sownAt: '2026-04-01',
              boughtSeedling: { plantedAt: '2026-05-10', sownAtEstimated: true }
            }
          ]
        },
        user
      );

      expect(
        plantInstanceRepository.getStored(ordinaryId)?.boughtSeedling
      ).toBeUndefined();
      expect(
        plantInstanceRepository.getStored(earlyId)?.toPrimitives()
          .boughtSeedling
      ).toEqual({ plantedAt: '2026-05-01' });
      expect(
        plantInstanceRepository.getStored(lateId)?.toPrimitives().boughtSeedling
      ).toEqual({ plantedAt: '2026-05-10', sownAtEstimated: true });
    });

    it('stores the nursery name of each item', async () => {
      const { bedId, plantId } = setUp();
      const [firstId, secondId] = [random.uuid(), random.uuid()];

      await useCase.execute(
        {
          bedId,
          items: [
            {
              id: firstId,
              plantId,
              sownAt: SOWN_AT,
              position: { x: 20, y: 20 },
              boughtSeedling: {
                plantedAt: SOWN_AT,
                nursery: 'Vivero del barrio'
              }
            },
            {
              id: secondId,
              plantId,
              sownAt: SOWN_AT,
              position: { x: 60, y: 60 },
              boughtSeedling: { plantedAt: SOWN_AT, nursery: 'Semillas Ana' }
            }
          ]
        },
        user
      );

      expect(
        plantInstanceRepository.getStored(firstId)?.boughtSeedling?.nursery
      ).toBe('Vivero del barrio');
      expect(
        plantInstanceRepository.getStored(secondId)?.boughtSeedling?.nursery
      ).toBe('Semillas Ana');
    });

    it('refuses an item whose nursery name is too long, naming the item', async () => {
      const { bedId, plantId } = setUp();

      const rejection = useCase.execute(
        {
          bedId,
          items: [
            { id: random.uuid(), plantId, sownAt: SOWN_AT },
            {
              id: random.uuid(),
              plantId,
              sownAt: SOWN_AT,
              boughtSeedling: { plantedAt: SOWN_AT, nursery: 'v'.repeat(101) }
            }
          ]
        },
        user
      );

      await expect(rejection).rejects.toHaveProperty('errors', {
        'items.1.boughtSeedling.nursery': expect.any(String) as string
      });
      expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    });

    it('refuses an item whose planting day is not a real day, naming the item', async () => {
      const { bedId, plantId } = setUp();

      const rejection = useCase.execute(
        {
          bedId,
          items: [
            { id: random.uuid(), plantId, sownAt: SOWN_AT },
            {
              id: random.uuid(),
              plantId,
              sownAt: SOWN_AT,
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
      expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    });

    it('refuses the whole batch when an item is sown after it is planted', async () => {
      const { bedId, plantId } = setUp();

      const rejection = useCase.execute(
        {
          bedId,
          items: [
            { id: random.uuid(), plantId, sownAt: SOWN_AT },
            {
              id: random.uuid(),
              plantId,
              sownAt: '2026-05-11',
              boughtSeedling: { plantedAt: '2026-05-10' }
            }
          ]
        },
        user
      );

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
      expect(unitOfWork.runCount).toBe(0);
    });
  });

  describe('placement rule of the bed', () => {
    const seedbedSize = {
      width: PositiveNumber.create(60),
      height: PositiveNumber.create(40)
    };

    const bedWithNeighbour = (
      overrides: Parameters<typeof BedFactory.fromUser>[1]
    ): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      plantId: string;
    } => {
      const bed = BedFactory.fromUser(user, { ...seedbedSize, ...overrides });
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.withMinSpacing(50);
      plantRepository.addToStorage(plant);
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.fromPlantAtPosition(plant, 10, 10, {
          userId: bed.userId,
          bedId: bed.id
        })
      );

      return { bed, plantId: plant.id };
    };

    const item = (
      plantId: string,
      x: number,
      y: number
    ): PlacePlantInstanceBatchItemInput => ({
      id: random.uuid(),
      plantId,
      sownAt: SOWN_AT,
      position: { x, y }
    });

    it('stores items 3 cm apart and 3 cm from an existing crop in a seedbed', async () => {
      const { bed, plantId } = bedWithNeighbour({ bedType: 'seedbed' });

      const crops = await useCase.execute(
        {
          bedId: bed.id,
          items: [item(plantId, 13, 10), item(plantId, 16, 10)]
        },
        user
      );

      expect(crops).toHaveLength(2);
      expect(plantInstanceRepository.saveManyCalls).toHaveLength(1);
    });

    it('refuses two items at the same position in a seedbed and stores nothing', async () => {
      const { bed, plantId } = bedWithNeighbour({ bedType: 'seedbed' });

      await expect(
        useCase.execute(
          {
            bedId: bed.id,
            items: [item(plantId, 20, 20), item(plantId, 20, 20)]
          },
          user
        )
      ).rejects.toThrow(DomainConflictException);
      expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    });

    it.each([{ bedType: 'in_ground' as const }, {}])(
      'applies plant spacing to the same batch in any other bed (%o)',
      async (overrides) => {
        const { bed, plantId } = bedWithNeighbour(overrides);

        await expect(
          useCase.execute(
            {
              bedId: bed.id,
              items: [item(plantId, 13, 10), item(plantId, 16, 10)]
            },
            user
          )
        ).rejects.toThrow(DomainConflictException);
        expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
      }
    );

    it.each([
      [{ bedType: 'seedbed' as const }, CropGrowthStatus.SEEDED],
      [{}, CropGrowthStatus.PLANTED]
    ])(
      'starts items without a growth status according to the bed and keeps the others (%o)',
      async (overrides, expected) => {
        const bed = BedFactory.fromUser(user, overrides);
        bedRepository.addToStorage(bed);
        const plant = PlantFactory.random();
        plantRepository.addToStorage(plant);

        const [defaulted, explicit] = await useCase.execute(
          {
            bedId: bed.id,
            items: [
              { id: random.uuid(), plantId: plant.id, sownAt: SOWN_AT },
              {
                id: random.uuid(),
                plantId: plant.id,
                sownAt: SOWN_AT,
                growthStatus: CropGrowthStatus.GROWING
              }
            ]
          },
          user
        );

        expect(defaulted?.growthStatus).toBe(expected);
        expect(explicit?.growthStatus).toBe(CropGrowthStatus.GROWING);
      }
    );
  });

  describe('sowing a tray from a seed lot', () => {
    it('stores twelve seeds in four holes after one lot read', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: plant.id,
        userId: user.id
      });
      const holes = [
        random.uuid(),
        random.uuid(),
        random.uuid(),
        random.uuid()
      ];
      const items = holes.flatMap((holeId) =>
        [1, 2, 3].map(() => ({
          id: random.uuid(),
          plantId: plant.id,
          sownAt: SOWN_AT,
          seedLotId,
          holeId
        }))
      );

      const crops = await useCase.execute({ bedId: bed.id, items }, user);

      expect(crops).toHaveLength(12);
      expect(new Set(crops.map((crop) => crop.holeId))).toEqual(new Set(holes));
      expect(crops.every((crop) => crop.seedLotId === seedLotId)).toBe(true);
      expect(seedLotLookup.calls).toEqual([
        { ids: [seedLotId], userId: user.id }
      ]);
    });

    it('matches the lot of an item whose plant id is sent in upper case', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: plant.id,
        userId: user.id
      });

      const [crop] = await useCase.execute(
        {
          bedId: bed.id,
          items: [
            {
              id: random.uuid(),
              plantId: plant.id.toUpperCase(),
              sownAt: SOWN_AT,
              seedLotId
            }
          ]
        },
        user
      );

      expect(crop?.seedLotId).toBe(seedLotId);
    });

    it('refuses the whole batch when one item names a lot of another plant', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      const otherPlant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      plantRepository.addToStorage(otherPlant);
      const seedLotId = randomSeedLotId();
      seedLotLookup.given({
        id: seedLotId,
        plantId: plant.id,
        userId: user.id
      });
      const items = [plant.id, otherPlant.id].map((plantId) => ({
        id: random.uuid(),
        plantId,
        sownAt: SOWN_AT,
        seedLotId
      }));

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute({ bedId: bed.id, items }, user)
      );

      expect(Object.keys(errors)).toEqual(['items.1.seedLotId']);
      expect(
        items.map(({ id }) => plantInstanceRepository.getStored(id))
      ).toEqual([undefined, undefined]);
      expect(unitOfWork.runCount).toBe(0);
    });

    it('blames the item that pairs a hole with a bought seedling', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          {
            bedId: bed.id,
            items: [
              { id: random.uuid(), plantId: plant.id, sownAt: SOWN_AT },
              {
                id: random.uuid(),
                plantId: plant.id,
                sownAt: SOWN_AT,
                holeId: random.uuid(),
                boughtSeedling: { plantedAt: SOWN_AT }
              }
            ]
          },
          user
        )
      );

      expect(Object.keys(errors)).toEqual(['items.1.holeId']);
      expect(seedLotLookup.calls).toEqual([]);
    });
  });

  describe('with confirmed sowings', () => {
    const inputOf = (
      ...items: {
        sownHere?: boolean;
        sownAt?: string;
        boughtSeedling?: { plantedAt: string };
      }[]
    ) => {
      const bed = BedFactory.fromUser(user, {
        width: PositiveNumber.create(2000)
      });
      const plant = PlantFactory.random();
      bedRepository.addToStorage(bed);
      plantRepository.addToStorage(plant);

      return {
        bedId: bed.id,
        items: items.map((item) => ({
          id: random.uuid(),
          plantId: plant.id,
          sownAt: SOWN_AT,
          ...item
        }))
      };
    };

    it('follows all of them in the log at once, inside the unit of work', async () => {
      const follow = unitOfWork.trace(
        'follow',
        cropStartLog.follow.bind(cropStartLog)
      );
      jest.spyOn(cropStartLog, 'follow').mockImplementation(follow);

      const [first, , third] = await useCase.execute(
        inputOf({ sownHere: true }, {}, { sownHere: true }),
        user
      );

      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(
        cropStartLog.reports.map(({ crops }) =>
          crops.map(({ cropId }) => cropId)
        )
      ).toEqual([[first?.id, third?.id]]);
    });

    it('tells the log the started plantings and stores the planned one', async () => {
      const [started, planned] = await useCase.execute(
        inputOf(
          { boughtSeedling: { plantedAt: SOWN_AT } },
          { boughtSeedling: { plantedAt: '2999-01-01' } }
        ),
        user
      );

      expect(plantInstanceRepository.getStored(planned!.id)).toBeDefined();
      expect(cropStartLog.reports).toMatchObject([
        {
          ownerId: user.id,
          actor: user.username,
          crops: [
            {
              cropId: started!.id,
              before: undefined,
              after: { type: 'seedlingPlanting' }
            }
          ]
        }
      ]);
      expect(cropStartLog.reports[0]?.crops).toHaveLength(1);
    });

    it('writes no sowing without a confirmation', async () => {
      await useCase.execute(inputOf({}, { sownHere: false }), user);

      expect(cropStartLog.reports).toEqual([]);
    });

    it('names the item whose sowing cannot be confirmed yet', async () => {
      const input = inputOf(
        { sownHere: true },
        { sownHere: true, sownAt: '2999-01-01' }
      );

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(input, user)
      );

      expect(Object.keys(errors)).toEqual(['items.1.sownHere']);
      expect(cropStartLog.reports).toEqual([]);
    });
  });
});
