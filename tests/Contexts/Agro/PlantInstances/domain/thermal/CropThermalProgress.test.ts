import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import { CropGrowthStatus } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import {
  assessCropThermalProgress,
  thermalProgressToPrimitives,
  type CropThermalProgress,
  type CropThermalProgressPrimitives,
  type MilestoneProgressPrimitives,
  type SiteWeather
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import type { PlantThermalMilestonePrimitives } from '../../../../../../src/Contexts/Agro/Plants/domain/entities/types/PlantThermalPrimitives.js';
import type { PlantThermal } from '../../../../../../src/Contexts/Agro/Plants/domain/value-objects/PlantThermal.js';
import {
  PlantThermalBuilder,
  ThermalMilestoneMother
} from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';
import { CropPlacesMother } from './CropPlacesMother.js';
import { SiteWeatherMother, temperatures } from './SiteWeatherMother.js';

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
});
