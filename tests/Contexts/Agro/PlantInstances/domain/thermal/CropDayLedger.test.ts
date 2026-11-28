import type { Bed } from '../../../../../../src/Contexts/Agro/Beds/domain/entities/Bed.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { PlantInstance } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/entities/PlantInstance.js';
import {
  CropDayLedger,
  nurseryPeriodOf
} from '../../../../../../src/Contexts/Agro/PlantInstances/domain/thermal/index.js';
import type { SiteWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { LocationFactory } from '../../../Locations/domain/mothers/LocationFactory.js';
import { PlantThermalBuilder } from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import {
  day,
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { PlantInstanceMother } from '../mothers/PlantInstanceMother.js';
import { TransplantRecordMother } from '../mothers/TransplantRecordMother.js';
import { CropPlacesMother } from './CropPlacesMother.js';

const SOWN_AT = '2026-06-01';
const TODAY = '2026-06-21';
const LAST_DAY = '2026-06-20';
const PROFILE = PlantThermalBuilder.tomato()
  .withBaseTemperature(10)
  .withUpperCutoff(30)
  .build();

type LedgerSetup = {
  crop: PlantInstance;
  beds: readonly Bed[];
  sites?: readonly Location[];
  weather?: ReadonlyArray<readonly [Location, SiteWeather]>;
  from?: string;
  today?: string;
};

const ledgerOf = ({
  crop,
  beds,
  sites = [],
  weather = [],
  from = SOWN_AT,
  today = TODAY
}: LedgerSetup): CropDayLedger =>
  CropDayLedger.build({
    residences: crop.residences(),
    places: CropPlacesMother.places(beds, sites),
    weatherBySite: new Map(weather.map(([site, w]) => [site.id, w])),
    profile: PROFILE,
    from: day(from),
    today: day(today),
    nursery: nurseryPeriodOf(crop)
  });

const sownIn = (bed: Bed): PlantInstance =>
  PlantInstanceMother.create({
    bedId: bed.id,
    sownAt: PlantInstanceMother.sownOn(SOWN_AT)
  });

const movedOn = (
  from: { bed: Bed; site?: Location },
  to: { bed: Bed; site?: Location },
  on: string
): PlantInstance =>
  PlantInstanceMother.create({
    bedId: to.bed.id,
    sownAt: PlantInstanceMother.sownOn(SOWN_AT),
    transplants: [
      TransplantRecordMother.between(from.bed.id, to.bed.id, on, {
        withoutLocations: true,
        ...(from.site !== undefined && { fromLocationId: from.site.id }),
        ...(to.site !== undefined && { toLocationId: to.site.id })
      })
    ]
  });

const constantWeather = (min: number, max: number): SiteWeather =>
  SiteWeatherMother.on(TODAY)
    .withConstantPast(SOWN_AT, LAST_DAY, temperatures(min, max))
    .build();

describe('CropDayLedger', () => {
  const siteA = CropPlacesMother.site(40.4, -3.7);
  const siteB = CropPlacesMother.site(43.3, -8.4);
  const warmA = constantWeather(20, 30);
  const coolB = constantWeather(10, 20);

  it('sums twenty outdoor days at one site as by hand', () => {
    const bed = CropPlacesMother.gardenBed(siteA);
    const past = new Map(
      Array.from({ length: 20 }, (_, offset) => [
        day(SOWN_AT).addDays(offset).toString(),
        offset < 10 ? temperatures(8, 34) : temperatures(12, 22)
      ])
    );
    const weather = SiteWeatherMother.on(TODAY).withPastDays(past).build();

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [siteA],
      weather: [[siteA, weather]]
    });

    expect(ledger.sumFrom(day(SOWN_AT))).toBeCloseTo(10 * 10 + 10 * 7, 1);
    expect(ledger.daysIndoors).toBe(0);
    expect(ledger.daysWithoutWeather).toBe(0);
  });

  it("uses each site's weather on the days the crop spent there", () => {
    const bedA = CropPlacesMother.gardenBed(siteA);
    const bedB = CropPlacesMother.gardenBed(siteB);

    const ledger = ledgerOf({
      crop: movedOn(
        { bed: bedA, site: siteA },
        { bed: bedB, site: siteB },
        '2026-06-11'
      ),
      beds: [bedA, bedB],
      sites: [siteA, siteB],
      weather: [
        [siteA, warmA],
        [siteB, coolB]
      ]
    });

    expect(ledger.sumFrom(day(SOWN_AT))).toBeCloseTo(10 * 15 + 10 * 5, 6);
  });

  it('adds nothing for days in an indoor bed and counts them', () => {
    const indoor = CropPlacesMother.seedbed(siteA, { environment: 'indoor' });
    const garden = CropPlacesMother.gardenBed(siteA);

    const ledger = ledgerOf({
      crop: movedOn({ bed: indoor }, { bed: garden }, '2026-06-06'),
      beds: [indoor, garden],
      sites: [siteA],
      weather: [[siteA, warmA]]
    });

    expect(ledger.daysIndoors).toBe(5);
    expect(ledger.sumFrom(day(SOWN_AT))).toBe(15 * 15);
  });

  it('counts days without weather when the bed has no location', () => {
    const unplaced = CropPlacesMother.gardenBed(undefined);

    const ledger = ledgerOf({ crop: sownIn(unplaced), beds: [unplaced] });

    expect(ledger.daysWithoutWeather).toBe(20);
    expect(ledger.sumFrom(day(SOWN_AT))).toBe(0);
  });

  it('counts days without weather when the location has no coordinates', () => {
    const nowhere = CropPlacesMother.siteWithoutCoordinates();
    const bed = CropPlacesMother.gardenBed(nowhere);

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [nowhere],
      weather: [[nowhere, warmA]]
    });

    expect(ledger.daysWithoutWeather).toBe(20);
  });

  it('counts days without weather when a day has no temperatures', () => {
    const bed = CropPlacesMother.gardenBed(siteA);
    const weather = SiteWeatherMother.on(TODAY)
      .withConstantPast(SOWN_AT, '2026-06-15', temperatures(20, 30))
      .build();

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [siteA],
      weather: [[siteA, weather]]
    });

    expect(ledger.daysWithoutWeather).toBe(5);
    expect(ledger.sumFrom(day(SOWN_AT))).toBe(15 * 15);
  });

  it('counts a greenhouse day and notes the visit', () => {
    const greenhouse = CropPlacesMother.gardenBed(siteA, {
      environment: 'greenhouse'
    });
    const garden = CropPlacesMother.gardenBed(siteA);

    const ledger = ledgerOf({
      crop: movedOn({ bed: greenhouse }, { bed: garden }, '2026-06-11'),
      beds: [greenhouse, garden],
      sites: [siteA],
      weather: [[siteA, warmA]]
    });

    expect(ledger.visitedGreenhouse).toBe(true);
    expect(ledger.sumFrom(day(SOWN_AT))).toBe(20 * 15);
  });

  it('treats a bed without environment as outdoors with no visit noted', () => {
    const bed = CropPlacesMother.bed(siteA);

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [siteA],
      weather: [[siteA, warmA]]
    });

    expect(ledger.visitedGreenhouse).toBe(false);
    expect(ledger.sumFrom(day(SOWN_AT))).toBe(20 * 15);
  });

  it("prefers the site recorded with the move over the bed's current site", () => {
    const bedA = CropPlacesMother.gardenBed(siteA);
    const movedAway = CropPlacesMother.gardenBed(siteA);

    const ledger = ledgerOf({
      crop: movedOn(
        { bed: bedA, site: siteA },
        { bed: movedAway, site: siteB },
        '2026-06-11'
      ),
      beds: [bedA, movedAway],
      sites: [siteA, siteB],
      weather: [
        [siteA, warmA],
        [siteB, coolB]
      ]
    });

    expect(ledger.sumFrom(day('2026-06-11'))).toBe(10 * 5);
  });

  it('still counts days at a location deleted since', () => {
    const deleted = LocationFactory.deleted({
      latitude: 40.4,
      longitude: -3.7
    });
    const bed = CropPlacesMother.gardenBed(deleted);

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [deleted],
      weather: [[deleted, warmA]]
    });

    expect(ledger.sumFrom(day(SOWN_AT))).toBe(20 * 15);
  });

  it('sums only the days from a later start', () => {
    const bed = CropPlacesMother.gardenBed(siteA);

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [siteA],
      weather: [[siteA, warmA]]
    });

    expect(ledger.sumFrom(day('2026-06-16'))).toBe(5 * 15);
    expect(ledger.sumFrom(day(TODAY))).toBe(0);
  });

  it('finds the exact day the running sum reaches the target, equality included', () => {
    const bed = CropPlacesMother.gardenBed(siteA);

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [siteA],
      weather: [[siteA, warmA]]
    });

    expect(ledger.reachedOn(day(SOWN_AT), 45)?.toString()).toBe('2026-06-03');
    expect(ledger.reachedOn(day(SOWN_AT), 46)?.toString()).toBe('2026-06-04');
    expect(ledger.reachedOn(day('2026-06-11'), 15)?.toString()).toBe(
      '2026-06-11'
    );
    expect(ledger.reachedOn(day(SOWN_AT), 1_000)).toBeUndefined();
  });

  it('is empty when the window starts today or later', () => {
    const bed = CropPlacesMother.gardenBed(siteA);

    const ledger = ledgerOf({
      crop: sownIn(bed),
      beds: [bed],
      sites: [siteA],
      weather: [[siteA, warmA]],
      from: TODAY
    });

    expect(ledger.sumFrom(day(TODAY))).toBe(0);
    expect(ledger.daysIndoors).toBe(0);
    expect(ledger.daysWithoutWeather).toBe(0);
  });

  describe('nursery days of a bought seedling', () => {
    const PLANTED_AT = '2026-06-11';

    const seedlingIn = (
      bed: Bed,
      overrides: Parameters<typeof PlantInstanceMother.create>[0] = {}
    ): PlantInstance =>
      PlantInstanceMother.boughtSeedling(
        { plantedAt: PLANTED_AT, sownAt: SOWN_AT },
        { bedId: bed.id, ...overrides }
      );

    it('counts the nursery days with the outdoor weather of the planting site', () => {
      const bed = CropPlacesMother.gardenBed(siteA);

      const ledger = ledgerOf({
        crop: seedlingIn(bed),
        beds: [bed],
        sites: [siteA],
        weather: [[siteA, coolB]]
      });

      expect(ledger.sumFrom(day(SOWN_AT))).toBe(20 * 5);
      expect(ledger.sumFrom(day(PLANTED_AT))).toBe(10 * 5);
      expect(ledger.daysWithoutWeather).toBe(0);
      expect(ledger.includesNurseryDays).toBe(true);
    });

    it('uses the location recorded on the first move for the nursery days', () => {
      const bedA = CropPlacesMother.gardenBed(siteB);
      const bedB = CropPlacesMother.gardenBed(siteB);
      const crop = PlantInstanceMother.boughtSeedling(
        { plantedAt: PLANTED_AT, sownAt: SOWN_AT },
        {
          bedId: bedB.id,
          transplants: [
            TransplantRecordMother.between(bedA.id, bedB.id, '2026-06-16', {
              withoutLocations: true,
              fromLocationId: siteA.id,
              toLocationId: siteB.id
            })
          ]
        }
      );

      const ledger = ledgerOf({
        crop,
        beds: [bedA, bedB],
        sites: [siteA, siteB],
        weather: [
          [siteA, warmA],
          [siteB, coolB]
        ]
      });

      expect(ledger.sumFrom(day(SOWN_AT))).toBe(15 * 15 + 5 * 5);
    });

    it('counts nursery days without weather at a site without coordinates', () => {
      const nowhere = CropPlacesMother.siteWithoutCoordinates();
      const bed = CropPlacesMother.gardenBed(nowhere);

      const ledger = ledgerOf({
        crop: seedlingIn(bed),
        beds: [bed],
        sites: [nowhere],
        weather: [[nowhere, coolB]]
      });

      expect(ledger.daysWithoutWeather).toBe(20);
    });

    it('counts a nursery day without temperatures as a day without weather', () => {
      const bed = CropPlacesMother.gardenBed(siteA);
      const weather = SiteWeatherMother.on(TODAY)
        .withConstantPast('2026-06-03', LAST_DAY, temperatures(10, 20))
        .build();

      const ledger = ledgerOf({
        crop: seedlingIn(bed),
        beds: [bed],
        sites: [siteA],
        weather: [[siteA, weather]]
      });

      expect(ledger.daysWithoutWeather).toBe(2);
      expect(ledger.sumFrom(day(SOWN_AT))).toBe(18 * 5);
    });

    it('counts nursery days outdoors when the planting bed is indoors', () => {
      const indoor = CropPlacesMother.seedbed(siteA, {
        environment: 'indoor'
      });

      const ledger = ledgerOf({
        crop: seedlingIn(indoor),
        beds: [indoor],
        sites: [siteA],
        weather: [[siteA, coolB]]
      });

      expect(ledger.sumFrom(day(SOWN_AT))).toBe(10 * 5);
      expect(ledger.daysIndoors).toBe(10);
    });

    it('never notes a greenhouse visit for nursery days', () => {
      const greenhouse = CropPlacesMother.gardenBed(siteA, {
        environment: 'greenhouse'
      });

      const ledger = ledgerOf({
        crop: seedlingIn(greenhouse),
        beds: [greenhouse],
        sites: [siteA],
        weather: [[siteA, coolB]],
        today: PLANTED_AT
      });

      expect(ledger.visitedGreenhouse).toBe(false);
      expect(ledger.includesNurseryDays).toBe(true);
    });

    it('includes no nursery days in a window starting on the planting day', () => {
      const bed = CropPlacesMother.gardenBed(siteA);

      const ledger = ledgerOf({
        crop: seedlingIn(bed),
        beds: [bed],
        sites: [siteA],
        weather: [[siteA, coolB]],
        from: PLANTED_AT
      });

      expect(ledger.includesNurseryDays).toBe(false);
      expect(ledger.sumFrom(day(PLANTED_AT))).toBe(10 * 5);
    });

    it('includes no nursery days for a crop sown in place', () => {
      const bed = CropPlacesMother.gardenBed(siteA);

      const ledger = ledgerOf({
        crop: sownIn(bed),
        beds: [bed],
        sites: [siteA],
        weather: [[siteA, coolB]]
      });

      expect(ledger.includesNurseryDays).toBe(false);
    });

    it('keeps days before the sowing day without weather even when the site recorded them', () => {
      const bed = CropPlacesMother.gardenBed(siteA);
      const recordedBeforeSowing = SiteWeatherMother.on(TODAY)
        .withConstantPast('2026-05-30', LAST_DAY, temperatures(10, 20))
        .build();

      const ledger = ledgerOf({
        crop: seedlingIn(bed),
        beds: [bed],
        sites: [siteA],
        weather: [[siteA, recordedBeforeSowing]],
        from: '2026-05-30'
      });

      expect(ledger.daysWithoutWeather).toBe(2);
      expect(ledger.sumFrom(day('2026-05-30'))).toBe(20 * 5);
    });
  });
});
