import { PlacePlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/PlacePlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/CropGrowthStatus.js';
import { CropSpatialService } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropSpatialService.js';
import type { PlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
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

describe('PlacePlantInstance', () => {
  const SOWN_AT = '2026-03-01';
  let bedRepository: BedRepositoryMock;
  let plantRepository: PlantRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let spatialService: CropSpatialService;
  let unitOfWork: UnitOfWorkMock;
  let seedLotLookup: SeedLotLookupMock;
  let cropStartLog: CropStartLogMock;
  let useCase: PlacePlantInstance;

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

    useCase = new PlacePlantInstance({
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

  it('places a crop in a bed successfully and increments the bed version', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const input = {
      id: random.uuid(),
      bedId: bed.id,
      plantId: plant.id,
      sownAt: SOWN_AT,
      position: { x: 50, y: 50 },
      growthStatus: CropGrowthStatus.PLANTED,
      variety: 'San Marzano',
      notes: 'Best for sauce'
    };

    const result = await useCase.execute(input, user);

    expect(result.id).toBe(input.id);
    expect(result.userId).toBe(user.id);
    expect(result.bedId).toBe(bed.id);
    expect(result.plantId).toBe(plant.id);
    expect(result.position).toEqual(new Coordinates(50, 50));
    expect(result.variety).toBe('San Marzano');
    expect(result.notes).toBe('Best for sauce');
    expect(result.metadata.createdBy).toBe(user.username);
    expect(result.version).toBe(0);

    const storedCrop = plantInstanceRepository.getStored(input.id);
    expect(storedCrop).toBeDefined();

    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version + 1);
  });

  it('raises the bed version and stores the crop inside one unit of work', async () => {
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
    const saveCrop = unitOfWork.trace(
      'saveCrop',
      plantInstanceRepository.save.bind(plantInstanceRepository)
    );
    jest.spyOn(plantInstanceRepository, 'save').mockImplementation(saveCrop);

    await useCase.execute(
      {
        id: random.uuid(),
        bedId: bed.id,
        plantId: plant.id,
        sownAt: SOWN_AT
      },
      user
    );

    expect(unitOfWork.runCount).toBe(1);
    expect(unitOfWork.tracedCalls).toEqual([
      { name: 'raiseBed', insideUnit: true, unit: 1 },
      { name: 'saveCrop', insideUnit: true, unit: 1 }
    ]);
  });

  it('leaves the bed version untouched when the crop breaks an invariant', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    await expect(
      useCase.execute(
        {
          id: random.uuid(),
          bedId: bed.id,
          plantId: plant.id,
          sownAt: SOWN_AT,
          position: { x: 50, y: 50 },
          variety: random.word().padEnd(101, 'x')
        },
        user
      )
    ).rejects.toThrow(InvalidArgumentException);

    expect(unitOfWork.runCount).toBe(0);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('allows placing a positionless crop in a bed', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const input = {
      id: random.uuid(),
      bedId: bed.id,
      plantId: plant.id,
      sownAt: SOWN_AT,
      position: undefined
    };

    const result = await useCase.execute(input, user);

    expect(result.position).toBeUndefined();
    expect(plantInstanceRepository.getStored(input.id)).toBeDefined();
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version + 1);
  });

  it('throws DomainNotFoundException when bed does not exist', async () => {
    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const input = {
      id: random.uuid(),
      bedId: random.uuid(),
      plantId: plant.id,
      sownAt: SOWN_AT,
      position: { x: 10, y: 10 }
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
    expect(plantInstanceRepository.saveCalls).toHaveLength(0);
    expect(unitOfWork.runCount).toBe(0);
  });

  it('throws DomainNotFoundException when bed belongs to another user', async () => {
    const foreignUser: UserSessionInfo = {
      id: random.uuid(),
      username: 'other',
      email: random.email(),
      roles: ['user']
    };
    const bed = BedFactory.fromUser(foreignUser);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const input = {
      id: random.uuid(),
      bedId: bed.id,
      plantId: plant.id,
      sownAt: SOWN_AT,
      position: { x: 10, y: 10 }
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
    expect(plantInstanceRepository.saveCalls).toHaveLength(0);
    expect(unitOfWork.runCount).toBe(0);
  });

  it('throws DomainNotFoundException when catalog plant does not exist', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const input = {
      id: random.uuid(),
      bedId: bed.id,
      plantId: random.uuid(),
      sownAt: SOWN_AT,
      position: { x: 10, y: 10 }
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
    expect(plantInstanceRepository.saveCalls).toHaveLength(0);
    expect(unitOfWork.runCount).toBe(0);
  });

  it('throws DomainConflictException when placement coordinates are outside bed boundaries', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const input = {
      id: random.uuid(),
      bedId: bed.id,
      plantId: plant.id,
      sownAt: SOWN_AT,
      position: { x: bed.width.value + 50, y: 50 }
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );
    expect(plantInstanceRepository.saveCalls).toHaveLength(0);
    expect(unitOfWork.runCount).toBe(0);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('throws DomainConflictException when proposed crop collides with an existing neighbor crop', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    const existingCrop = PlantInstanceMother.create({
      userId: bed.userId,
      bedId: bed.id,
      plantId: plant.id,
      position: new Coordinates(30, 30)
    });
    plantInstanceRepository.addToStorage(existingCrop);

    const input = {
      id: random.uuid(),
      bedId: bed.id,
      plantId: plant.id,
      sownAt: SOWN_AT,
      position: { x: 32, y: 32 }
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );
    expect(plantInstanceRepository.saveCalls).toHaveLength(0);
    expect(unitOfWork.runCount).toBe(0);
    const storedBed = await bedRepository.findById(bed.id);
    expect(storedBed?.version).toBe(bed.version);
  });

  it('throws DomainConflictException when bed was concurrently modified', async () => {
    const bed = BedFactory.fromUser(user);
    bedRepository.addToStorage(bed);

    const plant = PlantFactory.random();
    plantRepository.addToStorage(plant);

    jest
      .spyOn(bedRepository, 'conditionalIncrementVersion')
      .mockRejectedValueOnce(
        new DomainConflictException('Bed was modified concurrently')
      );

    const input = {
      id: random.uuid(),
      bedId: bed.id,
      plantId: plant.id,
      sownAt: SOWN_AT,
      position: { x: 50, y: 50 }
    };

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );
    expect(plantInstanceRepository.saveCalls).toHaveLength(0);
  });

  describe('sowing day', () => {
    it('stores the sowing day sent by the gardener', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const id = random.uuid();

      await useCase.execute(
        { id, bedId: bed.id, plantId: plant.id, sownAt: '2026-03-01' },
        user
      );

      expect(plantInstanceRepository.getStored(id)?.sownAt.toString()).toBe(
        '2026-03-01'
      );
    });

    it('refuses a sowing day that is not a real day and stores nothing', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);

      const rejection = useCase.execute(
        {
          id: random.uuid(),
          bedId: bed.id,
          plantId: plant.id,
          sownAt: '2026-02-30'
        },
        user
      );

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      await expect(rejection).rejects.toHaveProperty(['errors', 'sownAt']);
      expect(plantInstanceRepository.saveCalls).toHaveLength(0);
      expect(unitOfWork.runCount).toBe(0);
    });
  });

  describe('bought seedling', () => {
    const placeIn = async (
      bedType: 'seedbed' | 'raised_bed',
      extra: Partial<Parameters<PlacePlantInstance['execute']>[0]>
    ): ReturnType<PlacePlantInstance['execute']> => {
      const bed = BedFactory.fromUser(user, { bedType });
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);

      return useCase.execute(
        {
          id: random.uuid(),
          bedId: bed.id,
          plantId: plant.id,
          sownAt: '2026-03-25',
          ...extra
        },
        user
      );
    };

    it('stores the planting day with a recorded sowing day', async () => {
      const crop = await placeIn('raised_bed', {
        boughtSeedling: { plantedAt: '2026-05-10' }
      });

      const stored = plantInstanceRepository.getStored(crop.id);
      expect(stored?.sownAt.toString()).toBe('2026-03-25');
      expect(stored?.boughtSeedling?.plantedAt.toString()).toBe('2026-05-10');
      expect(stored?.boughtSeedling?.sownAtEstimated).toBe(false);
    });

    it('stores an estimated sowing day', async () => {
      const crop = await placeIn('raised_bed', {
        boughtSeedling: { plantedAt: '2026-05-10', sownAtEstimated: true }
      });

      expect(
        plantInstanceRepository.getStored(crop.id)?.boughtSeedling
          ?.sownAtEstimated
      ).toBe(true);
    });

    it('starts as planted in a seedbed when no status is sent', async () => {
      const crop = await placeIn('seedbed', {
        boughtSeedling: { plantedAt: '2026-05-10' }
      });

      expect(crop.growthStatus).toBe(CropGrowthStatus.PLANTED);
    });

    it('keeps a status sent by the gardener', async () => {
      const crop = await placeIn('seedbed', {
        growthStatus: CropGrowthStatus.SEEDED,
        boughtSeedling: { plantedAt: '2026-05-10' }
      });

      expect(crop.growthStatus).toBe(CropGrowthStatus.SEEDED);
    });

    it('refuses a sowing day after the planting day and stores nothing', async () => {
      const rejection = placeIn('raised_bed', {
        sownAt: '2026-05-11',
        boughtSeedling: { plantedAt: '2026-05-10' }
      });

      await expect(rejection).rejects.toBeInstanceOf(InvalidArgumentException);
      await expect(rejection).rejects.toHaveProperty(['errors', 'sownAt']);
      expect(plantInstanceRepository.saveCalls).toHaveLength(0);
      expect(unitOfWork.runCount).toBe(0);
    });

    it('refuses a planting day that is not a real day', async () => {
      const rejection = placeIn('raised_bed', {
        boughtSeedling: { plantedAt: '2026-02-30' }
      });

      await expect(rejection).rejects.toHaveProperty([
        'errors',
        'boughtSeedling.plantedAt'
      ]);
      expect(unitOfWork.runCount).toBe(0);
    });

    it('places a crop sown in place without a record', async () => {
      const crop = await placeIn('seedbed', {});

      expect(crop.boughtSeedling).toBeUndefined();
      expect(crop.growthStatus).toBe(CropGrowthStatus.SEEDED);
      expect(crop.toPrimitives()).not.toHaveProperty('boughtSeedling');
    });
  });

  describe('placement rule of the bed', () => {
    const seedbedSize = {
      width: PositiveNumber.create(60),
      height: PositiveNumber.create(40)
    };
    const SPACIOUS_PLANT_CM = 50;

    const bedWithNeighbour = (
      overrides: Parameters<typeof BedFactory.fromUser>[1]
    ): {
      bed: ReturnType<typeof BedFactory.fromUser>;
      plantId: string;
    } => {
      const bed = BedFactory.fromUser(user, { ...seedbedSize, ...overrides });
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.withMinSpacing(SPACIOUS_PLANT_CM);
      plantRepository.addToStorage(plant);
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.fromPlantAtPosition(plant, 10, 10, {
          userId: bed.userId,
          bedId: bed.id
        })
      );

      return { bed, plantId: plant.id };
    };

    const placeAt = (
      bedId: string,
      plantId: string,
      x: number,
      y: number
    ): ReturnType<PlacePlantInstance['execute']> =>
      useCase.execute(
        {
          id: random.uuid(),
          bedId,
          plantId,
          sownAt: SOWN_AT,
          position: { x, y }
        },
        user
      );

    it('ignores plant spacing in a seedbed', async () => {
      const { bed, plantId } = bedWithNeighbour({ bedType: 'seedbed' });

      const crop = await placeAt(bed.id, plantId, 13, 10);

      expect(plantInstanceRepository.getStored(crop.id)).toBeDefined();
    });

    it('refuses a crop at the exact position of another in a seedbed', async () => {
      const { bed, plantId } = bedWithNeighbour({ bedType: 'seedbed' });

      await expect(placeAt(bed.id, plantId, 10, 10)).rejects.toThrow(
        DomainConflictException
      );
      expect(plantInstanceRepository.saveCalls).toHaveLength(0);
    });

    it.each([{ bedType: 'raised_bed' as const }, {}])(
      'applies plant spacing in any other bed (%o)',
      async (overrides) => {
        const { bed, plantId } = bedWithNeighbour(overrides);

        await expect(placeAt(bed.id, plantId, 13, 10)).rejects.toThrow(
          DomainConflictException
        );
        expect(plantInstanceRepository.saveCalls).toHaveLength(0);
      }
    );

    it.each([
      [{ bedType: 'seedbed' as const }, CropGrowthStatus.SEEDED],
      [{ bedType: 'container' as const }, CropGrowthStatus.PLANTED],
      [{}, CropGrowthStatus.PLANTED]
    ])(
      'starts a crop placed without a growth status according to the bed (%o)',
      async (overrides, expected) => {
        const bed = BedFactory.fromUser(user, overrides);
        bedRepository.addToStorage(bed);
        const plant = PlantFactory.random();
        plantRepository.addToStorage(plant);

        const crop = await useCase.execute(
          {
            id: random.uuid(),
            bedId: bed.id,
            plantId: plant.id,
            sownAt: SOWN_AT
          },
          user
        );

        expect(crop.growthStatus).toBe(expected);
      }
    );

    it.each([{ bedType: 'seedbed' as const }, {}])(
      'keeps the growth status that was sent (%o)',
      async (overrides) => {
        const bed = BedFactory.fromUser(user, overrides);
        bedRepository.addToStorage(bed);
        const plant = PlantFactory.random();
        plantRepository.addToStorage(plant);

        const crop = await useCase.execute(
          {
            id: random.uuid(),
            bedId: bed.id,
            plantId: plant.id,
            sownAt: SOWN_AT,
            growthStatus: CropGrowthStatus.GROWING
          },
          user
        );

        expect(crop.growthStatus).toBe(CropGrowthStatus.GROWING);
      }
    );
  });

  describe('sowing from a seed lot', () => {
    const sowFrom = (
      seedLotId: string,
      plantId: string,
      bedId: string
    ): Parameters<PlacePlantInstance['execute']>[0] => ({
      id: random.uuid(),
      bedId,
      plantId,
      sownAt: SOWN_AT,
      seedLotId,
      holeId: random.uuid()
    });

    it('stores the lot and the hole of a seed sown from a live lot of its plant', async () => {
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
      const input = sowFrom(seedLotId, plant.id, bed.id);

      const crop = await useCase.execute(input, user);

      expect(crop.seedLotId).toBe(seedLotId);
      expect(crop.holeId).toBe(input.holeId);
      expect(seedLotLookup.calls).toEqual([
        { ids: [seedLotId], userId: user.id }
      ]);
    });

    type StoredLot = { plantId: PlantId; userId: string };

    it.each<[string, (cropPlantId: PlantId) => StoredLot[]]>([
      [
        'of another plant',
        () => [{ plantId: PlantFactory.random().id, userId: user.id }]
      ],
      [
        'of another user',
        (cropPlantId) => [{ plantId: cropPlantId, userId: random.uuid() }]
      ],
      ['missing or deleted', () => []]
    ])('refuses a lot %s and stores nothing', async (_case, storedLots) => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);
      const seedLotId = randomSeedLotId();
      seedLotLookup.given(
        ...storedLots(plant.id).map((lot) => ({ id: seedLotId, ...lot }))
      );
      const input = sowFrom(seedLotId, plant.id, bed.id);

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(input, user)
      );

      expect(Object.keys(errors)).toEqual(['seedLotId']);
      expect(plantInstanceRepository.getStored(input.id)).toBeUndefined();
      expect(unitOfWork.runCount).toBe(0);
    });

    it('reads no lot when the seed names none', async () => {
      const bed = BedFactory.fromUser(user);
      bedRepository.addToStorage(bed);
      const plant = PlantFactory.random();
      plantRepository.addToStorage(plant);

      await useCase.execute(
        {
          id: random.uuid(),
          bedId: bed.id,
          plantId: plant.id,
          sownAt: SOWN_AT,
          holeId: random.uuid()
        },
        user
      );

      expect(seedLotLookup.calls).toEqual([]);
    });

    it('refuses a lot on a bought seedling', async () => {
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

      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(
          {
            ...sowFrom(seedLotId, plant.id, bed.id),
            holeId: undefined,
            boughtSeedling: { plantedAt: SOWN_AT }
          },
          user
        )
      );

      expect(Object.keys(errors)).toEqual(['seedLotId']);
    });
  });

  describe('with a confirmed sowing', () => {
    const inputFor = (sownHere?: boolean, sownAt = SOWN_AT) => {
      const bed = BedFactory.fromUser(user);
      const plant = PlantFactory.random();
      bedRepository.addToStorage(bed);
      plantRepository.addToStorage(plant);

      return {
        id: random.uuid(),
        bedId: bed.id,
        plantId: plant.id,
        sownAt,
        ...(sownHere !== undefined && { sownHere })
      };
    };

    it('follows it in the log, inside the unit of work and after the crop is stored', async () => {
      const input = inputFor(true);
      const stored: unknown[] = [];
      const follow = unitOfWork.trace(
        'follow',
        cropStartLog.follow.bind(cropStartLog)
      );
      jest.spyOn(cropStartLog, 'follow').mockImplementation((report) => {
        stored.push(plantInstanceRepository.getStored(input.id)?.id);
        return follow(report);
      });

      const crop = await useCase.execute(input, user);

      expect(crop.sownHere).toBe(true);
      expect(stored).toEqual([crop.id]);
      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(cropStartLog.reports).toEqual([
        {
          ownerId: user.id,
          actor: user.username,
          at: crop.metadata.createdAt,
          crops: [
            {
              cropId: crop.id,
              plantId: crop.plantId,
              before: undefined,
              after: { type: 'sowing', bedId: input.bedId, day: crop.sownAt }
            }
          ]
        }
      ]);
    });

    it('tells the log the planting of a bought seedling', async () => {
      const input = {
        ...inputFor(),
        boughtSeedling: { plantedAt: SOWN_AT, nursery: 'Vivero del barrio' }
      };

      const crop = await useCase.execute(input, user);

      expect(cropStartLog.reports).toEqual([
        {
          ownerId: user.id,
          actor: user.username,
          at: crop.metadata.createdAt,
          crops: [
            {
              cropId: crop.id,
              plantId: crop.plantId,
              before: undefined,
              after: {
                type: 'seedlingPlanting',
                bedId: input.bedId,
                day: crop.sownAt,
                nursery: 'Vivero del barrio'
              }
            }
          ]
        }
      ]);
    });

    it('stores a seedling planned for a later day and tells the log nothing', async () => {
      const crop = await useCase.execute(
        { ...inputFor(), boughtSeedling: { plantedAt: '2999-01-01' } },
        user
      );

      expect(plantInstanceRepository.getStored(crop.id)).toBeDefined();
      expect(cropStartLog.reports).toEqual([]);
    });

    it.each([false, undefined])(
      'writes no sowing when the confirmation is %p',
      async (sownHere) => {
        const crop = await useCase.execute(inputFor(sownHere), user);

        expect(crop.toPrimitives()).not.toHaveProperty('sownHere');
        expect(cropStartLog.reports).toEqual([]);
      }
    );

    it.each([
      [
        'a bought seedling',
        () => ({
          ...inputFor(true),
          boughtSeedling: { plantedAt: SOWN_AT }
        })
      ],
      ['a day that has not started', () => inputFor(true, '2999-01-01')]
    ])('is refused for %s', async (_case, getInput) => {
      const input = getInput();
      const errors = await rejectedArgumentErrorsOf(
        useCase.execute(input, user)
      );

      expect(Object.keys(errors)).toEqual(['sownHere']);
      expect(plantInstanceRepository.getStored(input.id)).toBeUndefined();
    });

    it('fails with the log', async () => {
      const failure = new DomainConflictException('busy');
      jest.spyOn(cropStartLog, 'follow').mockRejectedValue(failure);

      await expect(useCase.execute(inputFor(true), user)).rejects.toBe(failure);
    });
  });
});
