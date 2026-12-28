import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  PlantThermalBuilder,
  ThermalMilestoneMother
} from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import { SITE_WEATHER_FAKE_TODAY } from '../../../shared/__mocks__/SiteWeatherReaderFake.js';
import {
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { PlantInstanceMother } from '../../domain/mothers/PlantInstanceMother.js';
import { ThermalProgressWorld, WORLD_SOWN_AT } from './ThermalProgressWorld.js';

const fromSowing = PlantThermalBuilder.tomato()
  .withBaseTemperature(10)
  .withUpperCutoff(30)
  .withMilestones([
    ThermalMilestoneMother.floweringFromSowing({ targetGdd: 1_000 })
  ])
  .build();

const twentyWarmDays = () =>
  SiteWeatherMother.on(SITE_WEATHER_FAKE_TODAY)
    .withConstantPast(WORLD_SOWN_AT, '2026-06-20', temperatures(20, 30))
    .build();

describe('ComputeThermalProgress', () => {
  it('tracks an outdoor crop with the hand-calculated sum', async () => {
    const world = new ThermalProgressWorld();
    const site = world.site();
    const crop = world.cropIn(world.bed(site), world.plant(fromSowing));
    world.weatherAt(site, twentyWarmDays());

    const progress = await world.computeThermalProgress().execute([crop]);

    expect(progress.get(crop.id)).toMatchObject({
      status: 'tracked',
      milestones: [
        expect.objectContaining({ state: 'counting', accumulatedGdd: 300 })
      ]
    });
  });

  it('reads plants, beds and locations once each with distinct ids', async () => {
    const world = new ThermalProgressWorld();
    const site = world.site();
    const seedbed = world.bed(site, { bedType: 'seedbed' });
    const garden = world.bed(site);
    const plant = world.plant(fromSowing);
    const moved = world.movedCrop(
      { bed: seedbed, site },
      { bed: garden, site },
      '2026-06-10',
      plant
    );
    const stayed = world.cropIn(garden, plant);
    const findPlants = jest.spyOn(world.plantRepository, 'findByIds');

    await world.computeThermalProgress().execute([moved, stayed]);

    expect(findPlants.mock.calls).toEqual([[[plant.id]]]);
    expect(world.bedRepository.findOwnedByIdsCalls()).toEqual([
      [expect.arrayContaining([garden.id, seedbed.id]), world.user.id]
    ]);
    expect(world.bedRepository.findOwnedByIdsCalls()[0]?.[0]).toHaveLength(2);
    expect(world.locationRepository.findOwnedByIdsCalls()).toEqual([
      [[site.id], world.user.id]
    ]);
  });

  it('reads the weather once for the sites with coordinates, from the earliest day needed', async () => {
    const world = new ThermalProgressWorld();
    const site = world.site();
    const garden = world.bed(site);
    const plant = world.plant(fromSowing);
    const early = world.cropIn(garden, plant);
    const late = world.cropIn(garden, plant, {
      sownAt: PlantInstanceMother.sownOn('2026-06-15')
    });

    await world.computeThermalProgress().execute([late, early]);

    expect(world.siteWeatherReader.readCount).toBe(1);
    expect(
      world.siteWeatherReader.calls[0]?.map(({ siteId, pastFrom }) => [
        siteId,
        pastFrom?.toString()
      ])
    ).toEqual([[site.id, WORLD_SOWN_AT]]);
  });

  it('asks both sites of a crop that moved in one read, each from its first counted day', async () => {
    const world = new ThermalProgressWorld();
    const first = world.site(40.4168, -3.7038);
    const second = world.site(42.2406, -8.7207);
    const crop = world.movedCrop(
      { bed: world.bed(first), site: first },
      { bed: world.bed(second), site: second },
      '2026-06-11',
      world.plant(fromSowing)
    );

    await world.computeThermalProgress().execute([crop]);

    expect(world.siteWeatherReader.readCount).toBe(1);
    expect(
      world.siteWeatherReader.calls[0]
        ?.map(({ siteId, pastFrom }) => [siteId, pastFrom?.toString()])
        .sort(([a = ''], [b = '']) => a.localeCompare(b))
    ).toEqual(
      [
        [first.id, WORLD_SOWN_AT],
        [second.id, '2026-06-11']
      ].sort(([a = ''], [b = '']) => a.localeCompare(b))
    );
  });

  it.each([
    [
      'a bought seedling',
      { boughtSeedling: PlantInstanceMother.seedlingRecord('2026-06-11') }
    ],
    [
      'a crop handed over',
      { arrival: PlantInstanceMother.arrivalRecord('2026-06-11') }
    ]
  ])(
    'reads the planting site weather of %s from its sowing day, once per site',
    async (_case, origin) => {
      const world = new ThermalProgressWorld();
      const site = world.site();
      const garden = world.bed(site);
      const plant = world.plant(fromSowing);
      const seedling = world.cropIn(garden, plant, {
        sownAt: PlantInstanceMother.sownOn('2026-05-12'),
        ...origin
      });
      const ordinary = world.cropIn(garden, plant);

      await world.computeThermalProgress().execute([ordinary, seedling]);

      expect(world.siteWeatherReader.readCount).toBe(1);
      expect(
        world.siteWeatherReader.calls[0]?.map(({ siteId, pastFrom }) => [
          siteId,
          pastFrom?.toString()
        ])
      ).toEqual([[site.id, '2026-05-12']]);
    }
  );

  it('reads no weather when every crop ends unavailable', async () => {
    const world = new ThermalProgressWorld();
    const crop = world.cropIn(
      world.bed(world.siteWithoutCoordinates()),
      world.plant(fromSowing)
    );

    const progress = await world.computeThermalProgress().execute([crop]);

    expect(progress.get(crop.id)).toEqual({
      status: 'unavailable',
      reason: 'noSiteCoordinates'
    });
    expect(world.siteWeatherReader.readCount).toBe(0);
  });

  it('reads nothing at all without crops', async () => {
    const world = new ThermalProgressWorld();
    const findPlants = jest.spyOn(world.plantRepository, 'findByIds');

    const progress = await world.computeThermalProgress().execute([]);

    expect(progress.size).toBe(0);
    expect(findPlants).not.toHaveBeenCalled();
    expect(world.bedRepository.findOwnedByIdsCalls()).toEqual([]);
    expect(world.locationRepository.findOwnedByIdsCalls()).toEqual([]);
    expect(world.siteWeatherReader.readCount).toBe(0);
  });

  it('reports a plant without thermal profile', async () => {
    const world = new ThermalProgressWorld();
    const crop = world.cropIn(
      world.bed(world.site()),
      world.plantWithoutProfile()
    );

    const progress = await world.computeThermalProgress().execute([crop]);

    expect(progress.get(crop.id)).toEqual({
      status: 'unavailable',
      reason: 'noThermalProfile'
    });
  });

  it('reads the places of each owner with one query per collection', async () => {
    const world = new ThermalProgressWorld();
    const ownerId = randomUserId();
    const ownSite = world.site();
    const ownCrop = world.cropIn(world.bed(ownSite), world.plant(fromSowing));
    const sharedSite = world.site(43.3, -8.4, ownerId);
    const sharedBed = world.bed(sharedSite, { userId: ownerId });
    const sharedCrops = [1, 2].map(() =>
      world.cropIn(sharedBed, world.plant(fromSowing), { userId: ownerId })
    );
    world.weatherAt(ownSite, twentyWarmDays());
    world.weatherAt(sharedSite, twentyWarmDays());

    const progress = await world
      .computeThermalProgress()
      .execute([ownCrop, ...sharedCrops]);

    expect([...progress.values()].map(({ status }) => status)).toEqual([
      'tracked',
      'tracked',
      'tracked'
    ]);
    expect(world.bedRepository.findOwnedByIdsCalls()).toEqual([
      [[ownCrop.bedId], world.user.id],
      [[sharedBed.id], ownerId]
    ]);
    expect(world.locationRepository.findOwnedByIdsCalls()).toEqual([
      [[ownSite.id], world.user.id],
      [[sharedSite.id], ownerId]
    ]);
  });
});
