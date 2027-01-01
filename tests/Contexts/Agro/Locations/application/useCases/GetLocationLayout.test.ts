import { GetLocationLayout } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationLayout.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { randomHoleId } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/HoleId.js';
import { randomSeedLotId } from '../../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { PositiveNumber } from '../../../../../../src/Contexts/shared/domain/valueObject/PositiveNumber.js';
import { random } from '../../../../shared/fixtures/random.js';
import { BedRepositoryMock } from '../../../Beds/__mocks__/BedRepositoryMock.js';
import { BedFactory } from '../../../Beds/domain/mothers/BedFactory.js';
import { GreenhouseRepositoryMock } from '../../../Greenhouses/__mocks__/GreenhouseRepositoryMock.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { PlantInstanceRepositoryMock } from '../../../PlantInstances/__mocks__/PlantInstanceRepositoryMock.js';
import { PlantInstanceMother } from '../../../PlantInstances/domain/mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../../../PlantInstances/domain/mothers/TransplantRecordMother.js';
import { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

type BedOverrides = Parameters<typeof BedFactory.create>[0];
type CropOverrides = Parameters<typeof PlantInstanceMother.create>[0];

describe('GetLocationLayout', () => {
  let locationRepository: LocationRepositoryMock;
  let bedRepository: BedRepositoryMock;
  let plantInstanceRepository: PlantInstanceRepositoryMock;
  let useCase: GetLocationLayout;

  const USER_ID = random.uuid();
  const owned = { userId: createUserId(USER_ID) };

  beforeEach(() => {
    locationRepository = new LocationRepositoryMock();
    bedRepository = new BedRepositoryMock();
    plantInstanceRepository = new PlantInstanceRepositoryMock();
    useCase = new GetLocationLayout({
      gardenAccess: gardenAccessOver({ locationRepository }),
      bedRepository,
      plantInstanceRepository,
      greenhouseRepository: new GreenhouseRepositoryMock()
    });
  });

  const seedLocation = (): ReturnType<typeof LocationFactory.domainBase> => {
    const location = LocationFactory.domainBase({ ...owned, northAngle: 0 });
    locationRepository.addToStorage(location);
    return location;
  };

  const placedBed = (
    locationId: string,
    x: number,
    overrides: BedOverrides = {}
  ): ReturnType<typeof BedFactory.create> => {
    const bed = BedFactory.create({
      ...owned,
      locationId,
      width: PositiveNumber.create(120),
      height: PositiveNumber.create(200),
      position: { x, y: 0 },
      rotation: 0,
      ...overrides
    });
    bedRepository.addToStorage(bed);
    return bed;
  };

  const unplacedBed = (
    locationId: string,
    overrides: BedOverrides = {}
  ): ReturnType<typeof BedFactory.create> => {
    const bed = BedFactory.create({ ...owned, locationId, ...overrides });
    bedRepository.addToStorage(bed);
    return bed;
  };

  const cropIn = (
    bedId: ReturnType<typeof BedFactory.create>['id'],
    overrides: CropOverrides = {}
  ): ReturnType<typeof PlantInstanceMother.create> => {
    const crop = PlantInstanceMother.create({ ...owned, bedId, ...overrides });
    plantInstanceRepository.addToStorage(crop);
    return crop;
  };

  it('partitions placed and unplaced beds correctly', async () => {
    const location = LocationFactory.domainBase({ ...owned, northAngle: 45 });
    locationRepository.addToStorage(location);
    const placed = placedBed(location.id, 50, {
      width: PositiveNumber.create(100),
      position: { x: 50, y: 50 },
      rotation: 90
    });
    const unplaced = unplacedBed(location.id);

    const { layout } = await useCase.execute(location.id, USER_ID);

    expect(layout.location.id).toBe(location.id);
    expect(layout.location.northAngle).toBe(45);
    expect(layout.placedBeds).toHaveLength(1);
    expect(layout.placedBeds[0]?.id).toBe(placed.id);
    expect(layout.placedBeds[0]?.position).toEqual({ x: 50, y: 50 });
    expect(layout.placedBeds[0]?.rotation).toBe(90);
    expect(layout.placedBeds[0]?.netOrientation).toBe(135);
    expect(layout.unplacedBeds).toHaveLength(1);
    expect(layout.unplacedBeds[0]?.id).toBe(unplaced.id);
    expect(layout.unplacedBeds[0]?.position).toBeNull();
    expect(layout.unplacedBeds[0]?.rotation).toBe(0);
  });

  it('tells the shape of every placed and unplaced bed', async () => {
    const location = LocationFactory.domainBase({ ...owned });
    locationRepository.addToStorage(location);
    const round = BedFactory.circle(40, {
      ...owned,
      locationId: location.id,
      position: { x: 10, y: 10 },
      rotation: 0
    });
    bedRepository.addToStorage(round);
    unplacedBed(location.id);

    const { layout } = await useCase.execute(location.id, USER_ID);

    expect(layout.placedBeds[0]?.shape).toEqual({ kind: 'circle' });
    expect(layout.unplacedBeds[0]?.shape).toEqual({ kind: 'rectangle' });
  });

  it('throws not found exception when location does not exist', async () => {
    const execution = useCase.execute(random.uuid(), USER_ID);

    await expect(execution).rejects.toBeInstanceOf(DomainNotFoundException);
  });

  describe('bed types', () => {
    it('tells the type of placed and unplaced seedbeds', async () => {
      const location = seedLocation();
      const placed = placedBed(location.id, 0, { bedType: 'seedbed' });
      unplacedBed(location.id, { bedType: 'seedbed' });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(
        layout.placedBeds.find((bed) => bed.id === placed.id)?.bedType
      ).toBe('seedbed');
      expect(layout.unplacedBeds[0]?.bedType).toBe('seedbed');
    });

    it('leaves out the type of a bed that states none and tells its environment', async () => {
      const location = seedLocation();
      placedBed(location.id, 0, { environment: 'greenhouse' });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]).not.toHaveProperty('bedType');
      expect(layout.placedBeds[0]?.environment).toBe('greenhouse');
    });
  });

  describe('crops of placed beds', () => {
    it('lists the crops of a placed bed in the order the repository gives them', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      const crops = [cropIn(bed.id), cropIn(bed.id), cropIn(bed.id)];

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops.map((crop) => crop.id)).toEqual(
        crops.map((crop) => crop.id)
      );
    });

    it('shows only what drawing needs of each crop', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      const crop = cropIn(bed.id, {
        growthStatus: CropGrowthStatus.HARVESTED,
        version: 4
      });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops).toStrictEqual([
        {
          id: crop.id,
          plantId: crop.plantId,
          position: { x: crop.position?.x, y: crop.position?.y },
          growthStatus: CropGrowthStatus.HARVESTED,
          version: 4,
          enteredAt: PlantInstanceMother.DEFAULT_SOWN_AT
        }
      ]);
    });

    it('tells the seed lot and sowing hole of each crop', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      const seedLotId = randomSeedLotId();
      const holeId = randomHoleId();
      cropIn(bed.id, { seedLotId, holeId });
      cropIn(bed.id, { seedLotId, holeId });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops).toEqual([
        expect.objectContaining({ seedLotId, holeId }),
        expect.objectContaining({ seedLotId, holeId })
      ]);
    });

    it('tells only the one a crop has', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      const holeId = randomHoleId();
      const seedLotId = randomSeedLotId();
      const holed = cropIn(bed.id, { holeId });
      const lotted = cropIn(bed.id, { seedLotId });

      const { layout } = await useCase.execute(location.id, USER_ID);

      const listed = new Map(
        layout.placedBeds[0]?.crops.map((crop) => [crop.id, crop])
      );
      expect(listed.get(holed.id)).toHaveProperty('holeId', holeId);
      expect(listed.get(holed.id)).not.toHaveProperty('seedLotId');
      expect(listed.get(lotted.id)).toHaveProperty('seedLotId', seedLotId);
      expect(listed.get(lotted.id)).not.toHaveProperty('holeId');
    });

    it('lists the day a crop entered its bed rather than its sowing day', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      cropIn(bed.id, {
        sownAt: PlantInstanceMother.sownOn('2026-03-10'),
        boughtSeedling: PlantInstanceMother.seedlingRecord('2026-04-02'),
        transplants: TransplantRecordMother.chainEndingIn(bed.id, [
          '2026-04-15',
          '2026-05-20'
        ])
      });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops[0]?.enteredAt).toBe('2026-05-20');
    });

    it('lists the day a crop arrived from another owner rather than its sowing day', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      cropIn(bed.id, {
        sownAt: PlantInstanceMother.sownOn('2026-03-10'),
        arrival: PlantInstanceMother.arrivalRecord('2026-05-12')
      });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops[0]?.enteredAt).toBe('2026-05-12');
    });

    it('leaves the position out of a crop without one', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      cropIn(bed.id, { position: undefined });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops[0]).not.toHaveProperty('position');
      expect(layout.placedBeds[0]?.crops[0]).not.toHaveProperty('bedId');
    });

    it('gives a placed bed without crops an empty list', async () => {
      const location = seedLocation();
      placedBed(location.id, 0);

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops).toEqual([]);
    });

    it('gives an unplaced bed no crop list even when it has crops', async () => {
      const location = seedLocation();
      const bed = unplacedBed(location.id);
      cropIn(bed.id);

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.unplacedBeds[0]).not.toHaveProperty('crops');
    });

    it('lists the seedlings of a placed seedbed like any other crop', async () => {
      const location = seedLocation();
      const seedbed = placedBed(location.id, 0, { bedType: 'seedbed' });
      const seedling = cropIn(seedbed.id, {
        growthStatus: CropGrowthStatus.SEEDED
      });

      const { layout } = await useCase.execute(location.id, USER_ID);

      expect(layout.placedBeds[0]?.crops.map((crop) => crop.id)).toEqual([
        seedling.id
      ]);
    });

    it('reads the crops of every placed bed at once, for the caller only', async () => {
      const location = seedLocation();
      const beds = [0, 160, 320].map((x) => placedBed(location.id, x));
      unplacedBed(location.id);
      const readOutlines = jest.spyOn(
        plantInstanceRepository,
        'findActiveOutlinesByBedIds'
      );

      await useCase.execute(location.id, USER_ID);

      expect(readOutlines).toHaveBeenCalledTimes(1);
      expect(readOutlines).toHaveBeenCalledWith(
        beds.map((bed) => bed.id),
        USER_ID
      );
    });

    it('reads no crops when no bed is placed', async () => {
      const location = seedLocation();
      unplacedBed(location.id);
      const readOutlines = jest.spyOn(
        plantInstanceRepository,
        'findActiveOutlinesByBedIds'
      );

      await useCase.execute(location.id, USER_ID);

      expect(readOutlines).not.toHaveBeenCalled();
    });

    it('never loads full crops', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      cropIn(bed.id);
      const readFullCrops = jest.spyOn(
        plantInstanceRepository,
        'findActiveByBedIds'
      );

      await useCase.execute(location.id, USER_ID);

      expect(readFullCrops).not.toHaveBeenCalled();
    });
  });

  describe('layout digest', () => {
    it('moves when a crop of a placed bed is added', async () => {
      const location = seedLocation();
      const bed = placedBed(location.id, 0);
      cropIn(bed.id);
      const before = await useCase.execute(location.id, USER_ID);

      cropIn(bed.id);
      const after = await useCase.execute(location.id, USER_ID);

      expect(after.digest).not.toBe(before.digest);
    });

    it('moves when an unplaced bed is added', async () => {
      const location = seedLocation();
      placedBed(location.id, 0);
      const before = await useCase.execute(location.id, USER_ID);

      unplacedBed(location.id);
      const after = await useCase.execute(location.id, USER_ID);

      expect(after.digest).not.toBe(before.digest);
    });

    it('is zero for a location without beds', async () => {
      const location = seedLocation();

      const { digest } = await useCase.execute(location.id, USER_ID);

      expect(digest).toBe(0);
    });

    it('is not zero for a location with only unplaced beds', async () => {
      const location = seedLocation();
      unplacedBed(location.id);

      const { digest } = await useCase.execute(location.id, USER_ID);

      expect(digest).toBeGreaterThan(0);
    });

    it('does not move when a crop of an unplaced bed changes', async () => {
      const location = seedLocation();
      const bed = unplacedBed(location.id);
      const before = await useCase.execute(location.id, USER_ID);

      cropIn(bed.id);
      const after = await useCase.execute(location.id, USER_ID);

      expect(after.digest).toBe(before.digest);
    });
  });
});
