import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  assessCropThermalProgress,
  thermalProgressToPrimitives,
  type CropThermalProgress,
  type CropThermalProgressPrimitives,
  type MilestoneProgressPrimitives
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import type { PlantThermalMilestonePrimitives } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantThermalPrimitives.js';
import type { PlantThermal } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/PlantThermal.js';
import type { SiteWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import {
  PlantThermalBuilder,
  ThermalMilestoneMother
} from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import {
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';
import { CropPlacesMother } from './CropPlacesMother.js';

const SOWN_AT = '2026-06-01';
const TODAY = '2026-06-21';
const FIFTEEN_A_DAY = temperatures(20, 30);

type ProgressSetup = {
  crop: PlantInstance;
  thermal?: PlantThermal | 'none';
  beds: readonly Bed[];
  sites?: readonly Location[];
  weather?: SiteWeather;
};

const site = CropPlacesMother.site();
const garden = CropPlacesMother.gardenBed(site);
const standardWeather = SiteWeatherMother.on(TODAY)
  .withConstantPast(SOWN_AT, '2026-06-20', FIFTEEN_A_DAY)
  .withForecast(FIFTEEN_A_DAY)
  .withTypical(FIFTEEN_A_DAY)
  .build();

const profileWith = (
  ...milestones: PlantThermalMilestonePrimitives[]
): PlantThermal =>
  PlantThermalBuilder.tomato()
    .withBaseTemperature(10)
    .withUpperCutoff(30)
    .withMilestones(milestones)
    .build();

const harvestFromSowing = (
  targetGdd = 1_000
): PlantThermalMilestonePrimitives =>
  ThermalMilestoneMother.harvestFromTransplant({
    fromEvent: ThermalMilestoneMother.floweringFromSowing().fromEvent,
    targetGdd
  });

const progressOf = ({
  crop,
  thermal = profileWith(harvestFromSowing()),
  beds,
  sites = [site],
  weather = standardWeather
}: ProgressSetup): CropThermalProgress =>
  assessCropThermalProgress({
    crop,
    thermal: thermal === 'none' ? undefined : thermal,
    places: CropPlacesMother.places(beds, sites),
    weatherBySite: new Map(sites.map((each) => [each.id, weather]))
  });

const primitivesOf = (setup: ProgressSetup): CropThermalProgressPrimitives =>
  thermalProgressToPrimitives(progressOf(setup));

const milestonesOf = (setup: ProgressSetup): MilestoneProgressPrimitives[] => {
  const progress = primitivesOf(setup);
  return progress.status === 'tracked' ? progress.milestones : [];
};

const cropIn = (
  bed: Bed,
  overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
): PlantInstance =>
  PlantInstanceMother.create({
    bedId: bed.id,
    sownAt: PlantInstanceMother.sownOn(SOWN_AT),
    ...overrides
  });

const movedFrom = (first: Bed, then: Bed, on: string): PlantInstance =>
  cropIn(then, {
    transplants: [
      TransplantRecordMother.between(first.id, then.id, on, {
        withoutLocations: true
      })
    ]
  });

describe('CropThermalProgress', () => {
  describe('reasons a crop is not tracked', () => {
    const indoor = CropPlacesMother.gardenBed(
      CropPlacesMother.siteWithoutCoordinates(),
      { environment: 'indoor' }
    );

    it('reports a harvested crop before anything else', () => {
      const crop = cropIn(indoor, { growthStatus: CropGrowthStatus.HARVESTED });

      expect(primitivesOf({ crop, thermal: 'none', beds: [indoor] })).toEqual({
        status: 'unavailable',
        reason: 'harvested'
      });
    });

    it('reports a dead crop as not tracked', () => {
      const garden = CropPlacesMother.gardenBed(site);
      const crop = cropIn(garden, { growthStatus: CropGrowthStatus.DEAD });

      expect(primitivesOf({ crop, beds: [garden] })).toEqual({
        status: 'unavailable',
        reason: 'dead'
      });
    });

    it('reports a dead crop before a missing profile and an indoor bed', () => {
      const crop = cropIn(indoor, { growthStatus: CropGrowthStatus.DEAD });

      expect(primitivesOf({ crop, thermal: 'none', beds: [indoor] })).toEqual({
        status: 'unavailable',
        reason: 'dead'
      });
    });

    it('reports a plant without thermal profile before an indoor bed', () => {
      expect(
        primitivesOf({ crop: cropIn(indoor), thermal: 'none', beds: [indoor] })
      ).toEqual({ status: 'unavailable', reason: 'noThermalProfile' });
    });

    it('reports an indoor bed before missing coordinates', () => {
      expect(primitivesOf({ crop: cropIn(indoor), beds: [indoor] })).toEqual({
        status: 'unavailable',
        reason: 'indoor'
      });
    });

    it.each([
      ['the current bed is not found', [] as Bed[], [site]],
      ['the bed has no location', [CropPlacesMother.gardenBed(undefined)], []],
      [
        'the location has no coordinates',
        [garden],
        [CropPlacesMother.siteWithoutCoordinates()]
      ]
    ])('reports missing coordinates when %s', (_case, beds, sites) => {
      const crop = cropIn(beds[0] ?? garden);

      expect(primitivesOf({ crop, beds, sites })).toEqual({
        status: 'unavailable',
        reason: 'noSiteCoordinates'
      });
    });
  });

  describe('tracked crops', () => {
    it("lists the milestones in profile order as of the site's day", () => {
      const thermal = profileWith(
        ThermalMilestoneMother.maturityFromSowing(),
        ThermalMilestoneMother.floweringFromSowing()
      );

      const progress = primitivesOf({
        crop: cropIn(garden),
        thermal,
        beds: [garden]
      });

      expect(progress).toMatchObject({
        status: 'tracked',
        asOf: TODAY,
        warnings: [],
        daysIndoors: 0,
        daysWithoutWeather: 0
      });
      expect(
        milestonesOf({ crop: cropIn(garden), thermal, beds: [garden] }).map(
          ({ milestone }) => milestone
        )
      ).toEqual(['maturity', 'flowering']);
    });

    it('shows only the shared keys while a crop waits for its transplant', () => {
      const seedbed = CropPlacesMother.seedbed(site);
      const thermal = profileWith(
        ThermalMilestoneMother.harvestFromTransplant()
      );

      expect(
        milestonesOf({ crop: cropIn(seedbed), thermal, beds: [seedbed] })
      ).toEqual([
        {
          milestone: 'harvest',
          fromEvent: 'transplant',
          targetGdd: 1200,
          approximate: false,
          state: 'awaitingTransplant'
        }
      ]);
    });

    it('counts the degree days and the rounded percentage of a milestone', () => {
      expect(milestonesOf({ crop: cropIn(garden), beds: [garden] })).toEqual([
        expect.objectContaining({
          state: 'counting',
          countsFrom: SOWN_AT,
          accumulatedGdd: 300,
          percent: 30,
          projection: {
            kind: 'typicalRange',
            earliestAt: '2026-08-05',
            latestAt: '2026-08-10'
          }
        })
      ]);
    });

    it('shows 100 % while still counting at 99.5 % or more', () => {
      const thermal = profileWith(harvestFromSowing(301));

      expect(
        milestonesOf({ crop: cropIn(garden), thermal, beds: [garden] })
      ).toEqual([expect.objectContaining({ state: 'counting', percent: 100 })]);
    });

    it('marks a milestone reached on the day its target was reached, and keeps adding', () => {
      const thermal = profileWith(harvestFromSowing(100));

      expect(
        milestonesOf({ crop: cropIn(garden), thermal, beds: [garden] })
      ).toEqual([
        {
          milestone: 'harvest',
          fromEvent: 'sowing',
          targetGdd: 100,
          approximate: false,
          state: 'reached',
          countsFrom: SOWN_AT,
          accumulatedGdd: 300,
          percent: 100,
          reachedAt: '2026-06-07'
        }
      ]);
    });

    it('copies the approximate flag of the plant milestone', () => {
      const thermal = profileWith(
        ThermalMilestoneMother.approximate(harvestFromSowing())
      );

      expect(
        milestonesOf({ crop: cropIn(garden), thermal, beds: [garden] })
      ).toEqual([expect.objectContaining({ approximate: true })]);
    });

    it('warns when the crop grows in a greenhouse', () => {
      const greenhouse = CropPlacesMother.gardenBed(site, {
        environment: 'greenhouse'
      });

      expect(
        primitivesOf({ crop: cropIn(greenhouse), beds: [greenhouse] })
      ).toMatchObject({ warnings: ['greenhouse'] });
    });

    it('keeps warning when a crop now outdoors spent counted days in a greenhouse', () => {
      const greenhouse = CropPlacesMother.gardenBed(site, {
        environment: 'greenhouse'
      });

      expect(
        primitivesOf({
          crop: movedFrom(greenhouse, garden, '2026-06-11'),
          beds: [greenhouse, garden]
        })
      ).toMatchObject({ warnings: ['greenhouse'] });
    });

    it('counts indoor days and days without weather in the measured window', () => {
      const indoor = CropPlacesMother.seedbed(site, { environment: 'indoor' });
      const gappy = SiteWeatherMother.on(TODAY)
        .withConstantPast(SOWN_AT, '2026-06-17', FIFTEEN_A_DAY)
        .build();

      expect(
        primitivesOf({
          crop: movedFrom(indoor, garden, '2026-06-06'),
          beds: [indoor, garden],
          weather: gappy
        })
      ).toMatchObject({ daysIndoors: 5, daysWithoutWeather: 3 });
    });

    it('measures from the earliest started milestone', () => {
      const indoor = CropPlacesMother.seedbed(site, { environment: 'indoor' });
      const crop = movedFrom(indoor, garden, '2026-06-11');

      expect(
        primitivesOf({
          crop,
          thermal: profileWith(ThermalMilestoneMother.harvestFromTransplant()),
          beds: [indoor, garden]
        })
      ).toMatchObject({ daysIndoors: 0 });
      expect(
        primitivesOf({
          crop,
          thermal: profileWith(
            ThermalMilestoneMother.floweringFromSowing(),
            ThermalMilestoneMother.harvestFromTransplant()
          ),
          beds: [indoor, garden]
        })
      ).toMatchObject({ daysIndoors: 10 });
    });

    it('starts from zero for a crop sown today and projects from today', () => {
      const crop = cropIn(garden, {
        sownAt: PlantInstanceMother.sownOn(TODAY)
      });

      expect(milestonesOf({ crop, beds: [garden] })).toEqual([
        expect.objectContaining({
          state: 'counting',
          countsFrom: TODAY,
          accumulatedGdd: 0,
          percent: 0,
          projection: {
            kind: 'typicalRange',
            earliestAt: '2026-08-24',
            latestAt: '2026-09-01'
          }
        })
      ]);
    });

    it('counts a planned sowing from its sowing day', () => {
      const crop = cropIn(garden, {
        sownAt: PlantInstanceMother.sownOn('2026-06-25')
      });
      const thermal = profileWith(harvestFromSowing(30));

      expect(milestonesOf({ crop, thermal, beds: [garden] })).toEqual([
        expect.objectContaining({
          state: 'counting',
          countsFrom: '2026-06-25',
          accumulatedGdd: 0,
          percent: 0,
          projection: { kind: 'forecast', expectedAt: '2026-06-26' }
        })
      ]);
    });
  });

  describe('primitives', () => {
    const oneDay = SiteWeatherMother.on(TODAY)
      .withConstantPast('2026-06-20', '2026-06-20', temperatures(20.37, 30))
      .withForecast(FIFTEEN_A_DAY)
      .build();

    it('rounds the degree days to one decimal and compares unrounded values', () => {
      const crop = cropIn(garden, {
        sownAt: PlantInstanceMother.sownOn('2026-06-20')
      });
      const thermal = profileWith(harvestFromSowing(15.2));

      expect(
        milestonesOf({ crop, thermal, beds: [garden], weather: oneDay })
      ).toEqual([
        expect.objectContaining({
          state: 'counting',
          targetGdd: 15.2,
          accumulatedGdd: 15.2
        })
      ]);
    });

    it('rounds the target to one decimal', () => {
      const thermal = profileWith(harvestFromSowing(1_000.25));

      expect(
        milestonesOf({ crop: cropIn(garden), thermal, beds: [garden] })
      ).toEqual([expect.objectContaining({ targetGdd: 1_000.3 })]);
    });
  });

  describe('bought seedlings', () => {
    const NURSERY_SOWN_AT = '2026-05-12';
    const PLANTED_AT = '2026-06-11';
    const FIVE_A_DAY = temperatures(10, 20);
    const nurseryWeather = SiteWeatherMother.on(TODAY)
      .withConstantPast(NURSERY_SOWN_AT, '2026-06-20', FIVE_A_DAY)
      .withForecast(FIVE_A_DAY)
      .withTypical(FIVE_A_DAY)
      .build();
    const sowingAndTransplant = profileWith(
      ThermalMilestoneMother.floweringFromSowing({ targetGdd: 1_000 }),
      ThermalMilestoneMother.harvestFromTransplant({ targetGdd: 1_000 })
    );

    const seedlingIn = (
      bed: Bed,
      {
        sownAt = NURSERY_SOWN_AT,
        plantedAt = PLANTED_AT,
        sownAtEstimated = false
      } = {}
    ): PlantInstance =>
      PlantInstanceMother.boughtSeedling(
        { plantedAt, sownAt, sownAtEstimated },
        { bedId: bed.id }
      );

    const trackedOf = (
      setup: ProgressSetup
    ): Extract<CropThermalProgressPrimitives, { status: 'tracked' }> => {
      const progress = primitivesOf(setup);
      if (progress.status !== 'tracked') {
        throw new TypeError(`Progress is ${progress.status}`);
      }
      return progress;
    };

    it('counts sowing milestones from the sowing day and transplant ones from the planting day', () => {
      const progress = trackedOf({
        crop: seedlingIn(garden),
        thermal: sowingAndTransplant,
        beds: [garden],
        weather: nurseryWeather
      });

      expect(progress.milestones).toEqual([
        expect.objectContaining({
          fromEvent: 'sowing',
          countsFrom: NURSERY_SOWN_AT,
          accumulatedGdd: 200
        }),
        expect.objectContaining({
          fromEvent: 'transplant',
          countsFrom: PLANTED_AT,
          accumulatedGdd: 50
        })
      ]);
      expect(progress.warnings).toEqual(['nursery']);
      expect(progress.daysWithoutWeather).toBe(0);
    });

    it('counts a crop handed over as a bought seedling, without the nursery warning', () => {
      const arrived = trackedOf({
        crop: PlantInstanceMother.arrived(
          {
            arrivedAt: PLANTED_AT,
            sownAt: NURSERY_SOWN_AT,
            sownAtEstimated: true
          },
          { bedId: garden.id }
        ),
        thermal: sowingAndTransplant,
        beds: [garden],
        weather: nurseryWeather
      });
      const bought = trackedOf({
        crop: seedlingIn(garden, { sownAtEstimated: true }),
        thermal: sowingAndTransplant,
        beds: [garden],
        weather: nurseryWeather
      });

      expect(arrived.milestones).toEqual(bought.milestones);
      expect(arrived.milestones[0]).toMatchObject({
        countsFrom: NURSERY_SOWN_AT,
        countsFromEstimated: true,
        accumulatedGdd: 200
      });
      expect(arrived.warnings).toEqual([]);
      expect(arrived.daysWithoutWeather).toBe(0);
    });

    it('counts transplant milestones as for a crop sown on the planting day', () => {
      const thermal = profileWith(
        ThermalMilestoneMother.harvestFromTransplant()
      );
      const ordinary = PlantInstanceMother.create({
        bedId: garden.id,
        sownAt: PlantInstanceMother.sownOn(PLANTED_AT)
      });

      expect(
        milestonesOf({
          crop: seedlingIn(garden),
          thermal,
          beds: [garden],
          weather: nurseryWeather
        })
      ).toEqual(
        milestonesOf({
          crop: ordinary,
          thermal,
          beds: [garden],
          weather: nurseryWeather
        })
      );
    });

    it('labels only the sowing milestones of an estimated sowing day', () => {
      const [sowing, transplant] = trackedOf({
        crop: seedlingIn(garden, { sownAtEstimated: true }),
        thermal: sowingAndTransplant,
        beds: [garden],
        weather: nurseryWeather
      }).milestones;

      expect(sowing).toMatchObject({ countsFromEstimated: true });
      expect(transplant).not.toHaveProperty('countsFromEstimated');
    });

    it('labels a reached sowing milestone of an estimated sowing day', () => {
      const [sowing] = trackedOf({
        crop: seedlingIn(garden, { sownAtEstimated: true }),
        thermal: profileWith(
          ThermalMilestoneMother.floweringFromSowing({ targetGdd: 100 })
        ),
        beds: [garden],
        weather: nurseryWeather
      }).milestones;

      expect(sowing).toMatchObject({
        state: 'reached',
        countsFromEstimated: true
      });
    });

    it('raises no nursery warning for a plant with only transplant milestones', () => {
      expect(
        trackedOf({
          crop: seedlingIn(garden),
          thermal: profileWith(ThermalMilestoneMother.harvestFromTransplant()),
          beds: [garden],
          weather: nurseryWeather
        }).warnings
      ).toEqual([]);
    });

    it('raises no nursery warning when sown and planted the same day', () => {
      expect(
        trackedOf({
          crop: seedlingIn(garden, { sownAt: PLANTED_AT }),
          thermal: sowingAndTransplant,
          beds: [garden],
          weather: nurseryWeather
        }).warnings
      ).toEqual([]);
    });

    it('lists the greenhouse warning before the nursery warning', () => {
      const greenhouse = CropPlacesMother.gardenBed(site, {
        environment: 'greenhouse'
      });

      expect(
        trackedOf({
          crop: seedlingIn(greenhouse),
          thermal: sowingAndTransplant,
          beds: [greenhouse],
          weather: nurseryWeather
        }).warnings
      ).toEqual(['greenhouse', 'nursery']);
    });

    it('labels no milestone and raises no warning for a crop sown in place', () => {
      const progress = trackedOf({
        crop: cropIn(garden),
        thermal: sowingAndTransplant,
        beds: [garden]
      });

      expect(progress.warnings).toEqual([]);
      expect(
        progress.milestones.map(
          (milestone) => 'countsFromEstimated' in milestone
        )
      ).toEqual([false, false]);
    });

    it('counts the nursery days already passed for a seedling planted in the future', () => {
      const progress = trackedOf({
        crop: seedlingIn(garden, {
          sownAt: '2026-06-01',
          plantedAt: '2026-06-26'
        }),
        thermal: sowingAndTransplant,
        beds: [garden],
        weather: nurseryWeather
      });

      expect(progress.milestones).toEqual([
        expect.objectContaining({
          fromEvent: 'sowing',
          state: 'counting',
          accumulatedGdd: 100
        }),
        expect.objectContaining({
          fromEvent: 'transplant',
          state: 'counting',
          countsFrom: '2026-06-26',
          accumulatedGdd: 0
        })
      ]);
      expect(progress.warnings).toEqual(['nursery']);
    });

    it('counts every milestone from the future for a seedling sown and planted later', () => {
      const progress = trackedOf({
        crop: seedlingIn(garden, {
          sownAt: '2026-06-25',
          plantedAt: '2026-07-10'
        }),
        thermal: sowingAndTransplant,
        beds: [garden],
        weather: nurseryWeather
      });

      expect(progress.milestones).toEqual([
        expect.objectContaining({
          countsFrom: '2026-06-25',
          accumulatedGdd: 0
        }),
        expect.objectContaining({ countsFrom: '2026-07-10', accumulatedGdd: 0 })
      ]);
      expect(progress.warnings).toEqual([]);
    });

    it('still reports a harvested bought seedling as not tracked', () => {
      expect(
        primitivesOf({
          crop: PlantInstanceMother.boughtSeedling(
            { plantedAt: PLANTED_AT, sownAt: NURSERY_SOWN_AT },
            { bedId: garden.id, growthStatus: CropGrowthStatus.HARVESTED }
          ),
          beds: [garden]
        })
      ).toEqual({ status: 'unavailable', reason: 'harvested' });
    });

    it('still reports a bought seedling in an indoor bed as not tracked', () => {
      const indoor = CropPlacesMother.gardenBed(site, {
        environment: 'indoor'
      });

      expect(
        primitivesOf({ crop: seedlingIn(indoor), beds: [indoor] })
      ).toEqual({ status: 'unavailable', reason: 'indoor' });
    });
  });
});
