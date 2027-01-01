import { CopyBed } from '../../../../../../src/Contexts/Agro/Beds/application/useCases/CopyBed.js';
import { createBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { BedName } from '../../../../../../src/Contexts/Agro/Beds/domain/BedName.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import type { UserSessionInfo } from '../../../../../../src/Contexts/Auth/application/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainNotFoundException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import {
  CalendarDate,
  Coordinates
} from '../../../../../../src/shared/domain/value-objects/index.js';
import { UnitOfWorkMock } from '../../../../shared/__mocks__/UnitOfWorkMock.js';
import { random } from '../../../../shared/fixtures/random.js';
import { GreenhouseRepositoryMock } from '../../../Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { LocationRepositoryMock } from '../../../Locations/__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { CropStartLogMock } from '../../../PlantInstances/__mocks__/CropStartLogMock.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { SeedLotLookupMock } from '../../../PlantInstances/__mocks__/SeedLotLookupMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { BedRepositoryMock } from '../../__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../domain/mothers/BedFactory.js';
import { CopyBedInputMother } from '../mothers/CopyBedInputMother.js';

describe('CopyBed', () => {
  let bedRepository: BedRepositoryMock;
  let locationRepository: LocationRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let seedLotLookup: SeedLotLookupMock;
  let unitOfWork: UnitOfWorkMock;
  let cropStartLog: CropStartLogMock;
  let useCase: CopyBed;

  const FIXED_DATE = new Date('2026-12-12T12:00:00.000Z');
  const USER_ID = random.uuid();
  const user: UserSessionInfo = {
    id: USER_ID,
    username: 'gardener',
    email: 'gardener@example.com',
    roles: ['gardener']
  };

  beforeEach(() => {
    bedRepository = new BedRepositoryMock();
    locationRepository = new LocationRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    seedLotLookup = new SeedLotLookupMock();
    unitOfWork = new UnitOfWorkMock();
    cropStartLog = new CropStartLogMock();
    useCase = new CopyBed({
      gardenAccess: gardenAccessOver({ bedRepository, locationRepository }),
      bedRepository,
      locationRepository,
      plantInstanceRepository,
      seedLotLookup,
      greenhouseRepository: new GreenhouseRepositoryMock(),
      unitOfWork,
      cropStartLog,
      clock: () => FIXED_DATE
    });
  });

  it('throws DomainNotFoundException when the original bed does not exist', async () => {
    const input = CopyBedInputMother.create({ bedId: random.uuid() });

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('throws DomainNotFoundException when the original bed is deleted', async () => {
    const bed = BedFactory.create({
      userId: createUserId(USER_ID),
      deleted: true,
      deletedAt: new Date()
    });
    bedRepository.addToStorage(bed);
    const input = CopyBedInputMother.create({ bedId: bed.id });

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('throws DomainNotFoundException when the original bed belongs to another user', async () => {
    const bed = BedFactory.create({
      userId: createUserId(random.uuid())
    });
    bedRepository.addToStorage(bed);
    const input = CopyBedInputMother.create({ bedId: bed.id });

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('throws DomainNotFoundException when the original bed has no locationId', async () => {
    const bed = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: ''
    });
    bedRepository.addToStorage(bed);
    const input = CopyBedInputMother.create({ bedId: bed.id });

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('throws DomainNotFoundException when the location does not exist or is deleted', async () => {
    const locationId = random.uuid();
    const bed = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId
    });
    bedRepository.addToStorage(bed);
    const input = CopyBedInputMother.create({ bedId: bed.id });

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainNotFoundException
    );
  });

  it('calculates copy names using the user active beds in a single findByUserId call', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      name: new BedName('Maceta')
    });
    const sibling = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      name: new BedName('Maceta 2')
    });
    bedRepository.addToStorage(original);
    bedRepository.addToStorage(sibling);

    const input = CopyBedInputMother.withNCopies(2, { bedId: original.id });

    const result = await useCase.execute(input, user);

    expect(result.copies[0]?.bed.name.value).toBe('Maceta 3');
    expect(result.copies[1]?.bed.name.value).toBe('Maceta 4');
  });

  it('saves copies in a single saveMany call inside unitOfWork.run and increments location version once', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      name: new BedName('Maceta')
    });
    bedRepository.addToStorage(original);

    const input = CopyBedInputMother.withNCopies(3, { bedId: original.id });

    const result = await useCase.execute(input, user);

    expect(unitOfWork.runCount).toBe(1);
    expect(bedRepository.saveManyCalls).toHaveLength(1);
    expect(bedRepository.saveManyCalls[0]).toHaveLength(3);
    expect(result.copies).toHaveLength(3);
    expect(result.copies[0]?.bed.id).toBe(input.copies[0]?.id);
    expect(result.copies[1]?.bed.id).toBe(input.copies[1]?.id);
    expect(result.copies[2]?.bed.id).toBe(input.copies[2]?.id);
    expect(result.layoutTag).toBeDefined();
    expect(result.layoutTag.version).toBe(location.version + 1);
  });

  it('does not read or save crops when includeCrops is false', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id
    });
    bedRepository.addToStorage(original);

    const input = CopyBedInputMother.withIncludeCrops(false, {
      bedId: original.id
    });

    const result = await useCase.execute(input, user);

    expect(plantInstanceRepository.saveCalls).toHaveLength(0);
    expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    expect(result.copies.every((c) => c.cropIds.length === 0)).toBe(true);
  });

  it('copies active crops when includeCrops is true and saves them via saveMany in unitOfWork', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id
    });
    bedRepository.addToStorage(original);

    const crop1 = PlantInstanceMother.create({
      userId: createUserId(USER_ID),
      bedId: createBedId(original.id)
    });
    const crop2 = PlantInstanceMother.create({
      userId: createUserId(USER_ID),
      bedId: createBedId(original.id)
    });
    plantInstanceRepository.addToStorage(crop1);
    plantInstanceRepository.addToStorage(crop2);

    const input = CopyBedInputMother.withIncludeCrops(true, {
      bedId: original.id,
      copies: [
        { id: random.uuid(), position: { x: 100, y: 0 } },
        { id: random.uuid(), position: { x: 200, y: 0 } }
      ]
    });

    const result = await useCase.execute(input, user);

    expect(plantInstanceRepository.saveManyCalls).toHaveLength(1);
    expect(plantInstanceRepository.saveManyCalls[0]).toHaveLength(4);
    expect(result.copies).toHaveLength(2);
    expect(result.copies[0]?.cropIds).toHaveLength(2);
    expect(result.copies[1]?.cropIds).toHaveLength(2);
    const ids0 = result.copies[0]?.cropIds ?? [];
    expect(ids0).toEqual(ids0.toSorted((a, b) => a.localeCompare(b)));
    const allSavedCrops = plantInstanceRepository.saveManyCalls[0] ?? [];
    const expectedSownAt = CalendarDate.utcDayOf(FIXED_DATE);
    expect(allSavedCrops.every((c) => c.sownAt.equals(expectedSownAt))).toBe(
      true
    );
  });

  it('produces copies with empty cropIds when original has no active crops and includeCrops is true', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id
    });
    bedRepository.addToStorage(original);

    const input = CopyBedInputMother.withIncludeCrops(true, {
      bedId: original.id
    });

    const result = await useCase.execute(input, user);

    expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    expect(result.copies.every((c) => c.cropIds.length === 0)).toBe(true);
  });

  describe('which crops are copied and what they keep', () => {
    const seedOriginal = (): ReturnType<typeof BedFactory.create> => {
      const location = LocationFactory.domainBase({
        userId: createUserId(USER_ID)
      });
      locationRepository.addToStorage(location);
      const original = BedFactory.create({
        userId: createUserId(USER_ID),
        locationId: location.id
      });
      bedRepository.addToStorage(original);
      return original;
    };

    const seedCrop = (
      bedId: string,
      overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
    ): void => {
      plantInstanceRepository.addToStorage(
        PlantInstanceMother.create({
          userId: createUserId(USER_ID),
          bedId: createBedId(bedId),
          growthStatus: CropGrowthStatus.GROWING,
          ...overrides
        })
      );
    };

    const copyTwice = async (bedId: string): Promise<PlantInstance[][]> => {
      const input = CopyBedInputMother.withIncludeCrops(true, {
        bedId,
        copies: [
          { id: random.uuid(), position: { x: 1000, y: 0 } },
          { id: random.uuid(), position: { x: 2000, y: 0 } }
        ]
      });
      await useCase.execute(input, user);
      const saved = plantInstanceRepository.saveManyCalls[0] ?? [];

      return input.copies.map((copy) =>
        saved.filter((crop) => crop.bedId === copy.id)
      );
    };

    it('copies seeded, planted and growing crops and leaves harvested and dead ones', async () => {
      const original = seedOriginal();
      const columnOf: Record<CropGrowthStatus, number> = {
        [CropGrowthStatus.SEEDED]: 10,
        [CropGrowthStatus.PLANTED]: 20,
        [CropGrowthStatus.GROWING]: 30,
        [CropGrowthStatus.HARVESTED]: 40,
        [CropGrowthStatus.DEAD]: 50
      };
      for (const growthStatus of Object.values(CropGrowthStatus)) {
        seedCrop(original.id, {
          growthStatus,
          position: new Coordinates(columnOf[growthStatus], 0)
        });
      }

      const copies = await copyTwice(original.id);

      for (const crops of copies) {
        expect(crops.map((crop) => crop.position?.x)).toEqual([10, 20, 30]);
      }
    });

    it('creates the copies without crops when none is living', async () => {
      const original = seedOriginal();
      seedCrop(original.id, { growthStatus: CropGrowthStatus.HARVESTED });
      seedCrop(original.id, { growthStatus: CropGrowthStatus.DEAD });
      const input = CopyBedInputMother.withIncludeCrops(true, {
        bedId: original.id
      });

      const result = await useCase.execute(input, user);

      expect(result.copies.every((c) => c.cropIds.length === 0)).toBe(true);
      expect(plantInstanceRepository.saveManyCalls).toHaveLength(0);
    });

    it('keeps a live seed lot and drops a deleted one, reading the lots once', async () => {
      const original = seedOriginal();
      const live = randomSeedLotId();
      const deleted = randomSeedLotId();
      seedLotLookup.given({
        id: live,
        plantId: randomPlantId(),
        userId: USER_ID
      });
      seedCrop(original.id, { seedLotId: live });
      seedCrop(original.id, { seedLotId: live });
      seedCrop(original.id, { seedLotId: deleted });

      const copies = await copyTwice(original.id);

      for (const crops of copies) {
        expect(crops.map((crop) => crop.seedLotId)).toEqual([
          live,
          live,
          undefined
        ]);
      }
      expect(seedLotLookup.calls).toEqual([
        { ids: [live, deleted], userId: USER_ID }
      ]);
    });

    it('reads no seed lot when no living crop names one', async () => {
      const original = seedOriginal();
      seedCrop(original.id);
      seedCrop(original.id, {
        growthStatus: CropGrowthStatus.DEAD,
        seedLotId: randomSeedLotId()
      });

      await copyTwice(original.id);

      expect(seedLotLookup.calls).toEqual([]);
    });

    it('gives each copy new sowing holes shared as in the original', async () => {
      const original = seedOriginal();
      const shared = randomHoleId();
      const single = randomHoleId();
      seedCrop(original.id, { holeId: shared });
      seedCrop(original.id, { holeId: shared });
      seedCrop(original.id, { holeId: single });
      seedCrop(original.id);

      const copies = await copyTwice(original.id);

      for (const crops of copies) {
        const [a, b, c, d] = crops.map((crop) => crop.holeId);
        expect(a).toBeDefined();
        expect(b).toBe(a);
        expect(c).toBeDefined();
        expect(c).not.toBe(a);
        expect(d).toBeUndefined();
      }
      const holesOf = (crops: PlantInstance[]): string[] =>
        crops.flatMap((crop) => (crop.holeId ? [crop.holeId] : []));
      const all = [
        shared,
        single,
        ...copies.flatMap((c) => [...new Set(holesOf(c))])
      ];
      expect(new Set(all).size).toBe(all.length);
    });
  });

  it('confirms version of original bed inside unit of work before persisting copies', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id
    });
    bedRepository.addToStorage(original);

    bedRepository.simulateConfirmVersionConflict();

    const input = CopyBedInputMother.create({ bedId: original.id });

    await expect(useCase.execute(input, user)).rejects.toThrow(
      DomainConflictException
    );
    expect(bedRepository.saveManyCalls).toHaveLength(0);
  });

  it('throws bedOverlap conflict with colliding sibling bedId and copyIndex when a copy overlaps an existing placed bed', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: { x: 1000, y: 1000 },
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    const sibling = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: { x: 0, y: 0 },
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(original);
    bedRepository.addToStorage(sibling);

    const input = CopyBedInputMother.create({
      bedId: original.id,
      copies: [
        { id: random.uuid(), position: { x: 500, y: 500 } },
        { id: random.uuid(), position: { x: 50, y: 50 } }
      ]
    });

    const promise = useCase.execute(input, user);

    await expect(promise).rejects.toThrow(DomainConflictException);
    await expect(promise).rejects.toMatchObject({
      errors: {
        conflictType: 'bedOverlap',
        bedId: sibling.id,
        copyIndex: '1'
      }
    });
    expect(unitOfWork.runCount).toBe(0);
    expect(bedRepository.saveManyCalls).toHaveLength(0);
  });

  it('throws bedOverlap conflict with original bedId when a copy overlaps the placed original bed', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: { x: 0, y: 0 },
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(original);

    const input = CopyBedInputMother.create({
      bedId: original.id,
      copies: [{ id: random.uuid(), position: { x: 50, y: 50 } }]
    });

    const promise = useCase.execute(input, user);

    await expect(promise).rejects.toThrow(DomainConflictException);
    await expect(promise).rejects.toMatchObject({
      errors: {
        conflictType: 'bedOverlap',
        bedId: original.id,
        copyIndex: '0'
      }
    });
    expect(unitOfWork.runCount).toBe(0);
  });

  it('throws bedOverlap conflict with earlier copy id when two copies in the same request overlap', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: undefined,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(original);

    const firstCopyId = random.uuid();
    const secondCopyId = random.uuid();

    const input = CopyBedInputMother.create({
      bedId: original.id,
      copies: [
        { id: firstCopyId, position: { x: 0, y: 0 } },
        { id: secondCopyId, position: { x: 50, y: 50 } }
      ]
    });

    const promise = useCase.execute(input, user);

    await expect(promise).rejects.toThrow(DomainConflictException);
    await expect(promise).rejects.toMatchObject({
      errors: {
        conflictType: 'bedOverlap',
        bedId: firstCopyId,
        copyIndex: '1'
      }
    });
    expect(unitOfWork.runCount).toBe(0);
  });

  it('accepts copies that touch at the boundary without overlapping', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: { x: 0, y: 0 },
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(original);

    const input = CopyBedInputMother.create({
      bedId: original.id,
      copies: [{ id: random.uuid(), position: { x: 100, y: 0 } }]
    });

    const result = await useCase.execute(input, user);

    expect(result.copies).toHaveLength(1);
    expect(unitOfWork.runCount).toBe(1);
  });

  it('does not report collision with unplaced beds or beds from another location', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    const otherLocation = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);
    locationRepository.addToStorage(otherLocation);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: undefined,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    const unplacedBed = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: undefined,
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    const foreignLocationBed = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: otherLocation.id,
      position: { x: 0, y: 0 },
      width: PositiveNumber.create(100),
      height: PositiveNumber.create(100)
    });
    bedRepository.addToStorage(original);
    bedRepository.addToStorage(unplacedBed);
    bedRepository.addToStorage(foreignLocationBed);

    const input = CopyBedInputMother.create({
      bedId: original.id,
      copies: [{ id: random.uuid(), position: { x: 0, y: 0 } }]
    });

    const result = await useCase.execute(input, user);

    expect(result.copies).toHaveLength(1);
    expect(unitOfWork.runCount).toBe(1);
  });

  it('checks collision using exact geometric shape rather than bounding box', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.circle(100, {
      userId: createUserId(USER_ID),
      locationId: location.id,
      position: { x: 0, y: 0 }
    });
    bedRepository.addToStorage(original);

    const input = CopyBedInputMother.create({
      bedId: original.id,
      copies: [{ id: random.uuid(), position: { x: 85, y: 85 } }]
    });

    const result = await useCase.execute(input, user);

    expect(result.copies).toHaveLength(1);
    expect(unitOfWork.runCount).toBe(1);
  });

  it('throws DomainConflictException without conflictType when a copy id is already in use', async () => {
    const location = LocationFactory.domainBase({
      userId: createUserId(USER_ID)
    });
    locationRepository.addToStorage(location);

    const original = BedFactory.create({
      userId: createUserId(USER_ID),
      locationId: location.id
    });
    const existingBed = BedFactory.create();
    bedRepository.addToStorage(original);
    bedRepository.addToStorage(existingBed);

    const input = CopyBedInputMother.create({
      bedId: original.id,
      copies: [{ id: existingBed.id, position: { x: 500, y: 500 } }]
    });

    const promise = useCase.execute(input, user);

    await expect(promise).rejects.toThrow(DomainConflictException);
    const error = (await promise.catch(
      (err: unknown) => err
    )) as DomainConflictException;
    expect(error.errors).toEqual({
      bedId: existingBed.id
    });
    expect(unitOfWork.runCount).toBe(0);
    expect(bedRepository.saveManyCalls).toHaveLength(0);
  });

  describe('with confirmed sowings', () => {
    const originalWith = (...confirmed: boolean[]) => {
      const location = LocationFactory.domainBase({
        userId: createUserId(USER_ID)
      });
      const bed = BedFactory.create({
        userId: createUserId(USER_ID),
        locationId: location.id
      });
      locationRepository.addToStorage(location);
      bedRepository.addToStorage(bed);
      for (const isConfirmed of confirmed) {
        plantInstanceRepository.addToStorage(
          PlantInstanceMother.create({
            userId: createUserId(USER_ID),
            bedId: createBedId(bed.id),
            ...(isConfirmed && { sownHere: true })
          })
        );
      }

      return CopyBedInputMother.create({
        bedId: bed.id,
        includeCrops: true,
        copies: [500, 1000].map((x) => ({
          id: random.uuid(),
          position: { x, y: 500 }
        }))
      });
    };

    it('confirms the copies of confirmed crops on the day of the copy, in one call to the log', async () => {
      const follow = unitOfWork.trace(
        'follow',
        cropStartLog.follow.bind(cropStartLog)
      );
      const storedBeds: unknown[] = [];
      jest.spyOn(cropStartLog, 'follow').mockImplementation((report) => {
        storedBeds.push(bedRepository.saveManyCalls.length);
        return follow(report);
      });

      const { copies } = await useCase.execute(
        { ...originalWith(true, false), sownHere: true },
        user
      );

      const confirmed = copies
        .flatMap(({ cropIds }) => cropIds)
        .map((id) => plantInstanceRepository.getStored(id))
        .filter((crop) => crop?.sownHere);
      expect(confirmed).toHaveLength(2);
      expect(storedBeds).toEqual([1]);
      expect(unitOfWork.tracedCalls).toMatchObject([{ insideUnit: true }]);
      expect(cropStartLog.reports).toMatchObject([
        {
          ownerId: USER_ID,
          actor: 'gardener',
          at: FIXED_DATE,
          crops: confirmed.map((crop) => ({
            cropId: crop?.id,
            after: {
              type: 'sowing',
              bedId: crop?.bedId,
              day: CalendarDate.parse('2026-12-12', 'sownAt')
            }
          }))
        }
      ]);
    });

    it.each([
      ['no original is confirmed', [false], { sownHere: true }],
      ['the copy does not ask for it', [true], {}],
      [
        'the crops are left out',
        [true],
        { sownHere: true, includeCrops: false }
      ]
    ])('confirms nothing when %s', async (_case, originals, request) => {
      await useCase.execute(
        { ...originalWith(...originals), ...request },
        user
      );

      expect(cropStartLog.reports).toEqual([]);
    });

    it('fails with the log', async () => {
      const failure = new DomainConflictException('busy');
      jest.spyOn(cropStartLog, 'follow').mockRejectedValue(failure);

      await expect(
        useCase.execute({ ...originalWith(true), sownHere: true }, user)
      ).rejects.toBe(failure);
    });
  });
});
