import { randomBedId } from '../../../../../../src/Contexts/Agro/Beds/domain/BedId.js';
import { ListPlantInstances } from '../../../../../../src/Contexts/Agro/PlantInstances/application/useCases/ListPlantInstances.js';
import { PlantInstanceLifecycleStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/PlantLifecycleStatus.js';
import { randomPlantId } from '../../../../../../src/Contexts/Agro/Plants/domain/PlantId.js';
import {
  createUserId,
  randomUserId
} from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';
import { ThermalProgressWorld, WORLD_SOWN_AT } from './ThermalProgressWorld.js';

const PAGE = { page: 1, limit: 10 };

const sorted = (ids: readonly string[]): string[] =>
  [...ids].sort((a, b) => a.localeCompare(b));

describe('ListPlantInstances', () => {
  let world: ThermalProgressWorld;
  let useCase: ListPlantInstances;

  const ownCrop = (
    overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
  ) => {
    const crop = PlantInstanceMother.create({
      userId: createUserId(world.user.id),
      ...overrides
    });
    world.plantInstanceRepository.addToStorage(crop);
    return crop;
  };

  beforeEach(() => {
    world = new ThermalProgressWorld();
    useCase = new ListPlantInstances({
      plantInstanceRepository: world.plantInstanceRepository,
      computeThermalProgress: world.computeThermalProgress()
    });
  });

  it('lists active crops owned by the user', async () => {
    const crop1 = ownCrop();
    const crop2 = ownCrop();
    world.plantInstanceRepository.addToStorage(
      PlantInstanceMother.create({ userId: randomUserId() })
    );
    ownCrop({
      instanceStatus: PlantInstanceLifecycleStatus.REMOVED,
      removedAt: new Date()
    });

    const result = await useCase.execute({ pagination: PAGE }, world.user);

    expect(sorted(result.data.map(({ crop }) => crop.id))).toEqual(
      sorted([crop1.id, crop2.id])
    );
    expect(result.pagination.totalItems).toBe(2);
  });

  it.each(['bedId', 'plantId'] as const)(
    'sends an eq filter on %s to storage as a one-item list',
    async (field) => {
      const id = field === 'bedId' ? randomBedId() : randomPlantId();

      await useCase.execute(
        { filter: { [field]: { eq: id } }, pagination: PAGE },
        world.user
      );

      expect(world.plantInstanceRepository.listedWith[0]).toMatchObject({
        [`${field}s`]: [id]
      });
    }
  );

  it.each(['bedId', 'plantId'] as const)(
    'sends an in filter on %s to storage as its list',
    async (field) => {
      const ids = [randomBedId(), randomBedId()];

      await useCase.execute(
        { filter: { [field]: { in: ids } }, pagination: PAGE },
        world.user
      );

      expect(world.plantInstanceRepository.listedWith[0]).toMatchObject({
        [`${field}s`]: ids
      });
    }
  );

  it('filters active crops by a list of beds', async () => {
    const [first, second] = [randomBedId(), randomBedId()];
    const inFirst = ownCrop({ bedId: first });
    const inSecond = ownCrop({ bedId: second });
    ownCrop({ bedId: randomBedId() });

    const result = await useCase.execute(
      { filter: { bedId: { in: [first, second] } }, pagination: PAGE },
      world.user
    );

    expect(sorted(result.data.map(({ crop }) => crop.id))).toEqual(
      sorted([inFirst.id, inSecond.id])
    );
  });

  it('filters active crops by plantId', async () => {
    const targetPlantId = randomPlantId();
    const target = ownCrop({ plantId: targetPlantId });
    ownCrop({ plantId: randomPlantId() });

    const result = await useCase.execute(
      { filter: { plantId: { eq: targetPlantId } }, pagination: PAGE },
      world.user
    );

    expect(result.data.map(({ crop }) => crop.id)).toEqual([target.id]);
  });

  it('forwards the pagination unchanged', async () => {
    await useCase.execute({ pagination: { page: 3, limit: 7 } }, world.user);

    expect(world.plantInstanceRepository.listedWith[0]?.pagination).toEqual({
      page: 3,
      limit: 7
    });
  });

  describe('sorting by sowing day', () => {
    it.each(['asc', 'desc'] as const)(
      'forwards the %s order on the sowing day to storage',
      async (order) => {
        await useCase.execute(
          { sort: { sownAt: order }, pagination: PAGE },
          world.user
        );

        expect(world.plantInstanceRepository.listedWith[0]?.sort).toEqual({
          field: 'sownAt',
          order
        });
      }
    );

    it('forwards no order when none is requested', async () => {
      await useCase.execute({ pagination: PAGE }, world.user);

      expect(world.plantInstanceRepository.listedWith[0]?.sort).toBeUndefined();
    });
  });

  describe('thermal progress', () => {
    it('reads no progress, plant, bed, location or weather without the option', async () => {
      world.cropIn(world.bed(world.site()), world.plant());
      const findPlants = jest.spyOn(world.plantRepository, 'findByIds');

      const result = await useCase.execute({ pagination: PAGE }, world.user);

      expect(result.data).toHaveLength(1);
      expect(result.data[0]).not.toHaveProperty('thermalProgress');
      expect(findPlants).not.toHaveBeenCalled();
      expect(world.bedRepository.findOwnedByIdsCalls()).toEqual([]);
      expect(world.locationRepository.findOwnedByIdsCalls()).toEqual([]);
      expect(world.siteWeatherReader.readCount).toBe(0);
    });

    it('adds the progress to every item and keeps the page as it is', async () => {
      const bed = world.bed(world.site());
      const plant = world.plant();
      world.cropIn(bed, plant);
      world.cropIn(bed, plant);
      const query = {
        filter: { bedId: { eq: bed.id } },
        sort: { sownAt: 'asc' as const },
        pagination: PAGE
      };

      const result = await useCase.execute(
        { ...query, includeThermalProgress: true },
        world.user
      );

      expect(
        result.data.map(({ thermalProgress }) => thermalProgress?.status)
      ).toEqual(['tracked', 'tracked']);
      expect(world.plantInstanceRepository.listedWith[0]).toMatchObject({
        bedIds: [bed.id],
        sort: { field: 'sownAt', order: 'asc' },
        pagination: PAGE
      });
      expect(result.pagination).toEqual({
        page: 1,
        limit: 10,
        totalPages: 1,
        totalItems: 2
      });
    });

    it('reads plants, beds, locations and each site once for a page over two sites', async () => {
      const north = world.site(43.3, -8.4);
      const south = world.site(37.4, -5.9);
      const tomato = world.plant();
      const lettuce = world.plant();
      const northBed = world.bed(north);
      const southBed = world.bed(south);
      world.cropIn(northBed, tomato);
      world.cropIn(northBed, lettuce, {
        sownAt: PlantInstanceMother.sownOn('2026-05-20')
      });
      world.cropIn(southBed, tomato);
      const findPlants = jest.spyOn(world.plantRepository, 'findByIds');

      await useCase.execute(
        { pagination: PAGE, includeThermalProgress: true },
        world.user
      );

      expect(findPlants).toHaveBeenCalledTimes(1);
      expect(findPlants.mock.calls[0]?.[0]).toHaveLength(2);
      expect(world.bedRepository.findOwnedByIdsCalls()).toHaveLength(1);
      expect(world.locationRepository.findOwnedByIdsCalls()).toHaveLength(1);
      expect(world.siteWeatherReader.readCount).toBe(1);
      expect(
        Object.fromEntries(
          (world.siteWeatherReader.calls[0] ?? []).map(
            ({ siteId, pastFrom }) => [siteId, pastFrom?.toString()]
          )
        )
      ).toEqual({ [north.id]: '2026-05-20', [south.id]: WORLD_SOWN_AT });
    });

    it('reads no progress for an empty page', async () => {
      const findPlants = jest.spyOn(world.plantRepository, 'findByIds');

      const result = await useCase.execute(
        { pagination: PAGE, includeThermalProgress: true },
        world.user
      );

      expect(result.data).toEqual([]);
      expect(findPlants).not.toHaveBeenCalled();
      expect(world.siteWeatherReader.readCount).toBe(0);
    });
  });
});
