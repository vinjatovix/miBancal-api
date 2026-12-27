import {
  anomalyAlertCountsOf,
  type AnomalyOutlookPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import type { BedEnvironment } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { GetAnomalyAlertSummary } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/GetAnomalyAlertSummary.js';
import { GetLocationAnomalyOutlook } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationAnomalyOutlook.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import type { SiteWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { AnomalyReadRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyReadRepositoryMock.js';
import { RemedySummaryReaderMock } from '../../../Anomalies/__mocks__/RemedySummaryReaderMock.js';
import { PestEmergenceViewMother } from '../../../Anomalies/domain/emergence/PestEmergenceViewMother.js';
import { AnomalyRemedyMother } from '../../../Anomalies/domain/mothers/AnomalyRemedyMother.js';
import { RiskSeasonMother } from '../../../Anomalies/domain/weatherRisk/RiskSeasonMother.js';
import { WeatherRiskViewMother } from '../../../Anomalies/domain/weatherRisk/WeatherRiskViewMother.js';
import { gardenAccessOver } from '../../../LocationSharing/fixtures/gardenAccess.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { LivingCropsSetup } from '../../../PlantInstances/application/useCases/LivingCropsSetup.js';
import { SiteWeatherReaderFake } from '../../../shared/__mocks__/SiteWeatherReaderFake.js';
import {
  day,
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

const NOW_PEST = 'mosca-de-la-zanahoria';
const SOON_PEST = 'gusano-de-alambre';
const WATCH_PEST = 'pulgon';

const HUMID_DAY = { min: 10, max: 20, humidHours: 8 };

const humidMarchDays = new Map(
  Array.from({ length: 26 }, (_, offset) => [
    day('2026-03-01').addDays(offset).toString(),
    HUMID_DAY
  ])
);

const marchWeather = SiteWeatherMother.on('2026-03-10')
  .withForecast(temperatures(10, 20))
  .withConstantPast('2026-03-01', '2026-03-09', temperatures(10.07, 20))
  .withDayWeather(humidMarchDays)
  .build();

const weatherWithoutForecast = SiteWeatherMother.on('2026-03-10').build();

const pestStartingAt = (degreeDays: number, slug: string) =>
  PestEmergenceViewMother.withModel(
    {
      countFrom: { month: 3, day: 1 },
      flights: [{ thresholds: [{ point: 'start', degreeDays }] }]
    },
    { slug, remedies: [AnomalyRemedyMother.of('malla-antiinsectos')] }
  );

const countsShownBy = (outlook: AnomalyOutlookPrimitives) =>
  outlook.status === 'available' ? anomalyAlertCountsOf(outlook) : outlook;

describe('GetAnomalyAlertSummary', () => {
  const owner = createUserId(random.uuid());

  let locations: LocationRepositoryMock;
  let anomalies: AnomalyReadRepositoryMock;
  let weatherBySite: Map<string, SiteWeather>;
  let weather: SiteWeatherReaderFake;
  let crops: LivingCropsSetup;
  let useCase: GetAnomalyAlertSummary;

  const clock = () => new Date('2026-03-10T12:00:00.000Z');

  beforeEach(() => {
    locations = new LocationRepositoryMock();
    anomalies = new AnomalyReadRepositoryMock();
    weatherBySite = new Map();
    weather = new SiteWeatherReaderFake(weatherBySite, marchWeather);
    crops = new LivingCropsSetup(owner);
    useCase = new GetAnomalyAlertSummary({
      locationRepository: locations,
      gardenAccess: gardenAccessOver({ locationRepository: locations }),
      anomalyReadRepository: anomalies,
      siteWeatherReader: weather,
      listLocationLivingCrops: crops.useCase(),
      clock
    });
    anomalies.givenPestEmergences(
      pestStartingAt(60, NOW_PEST),
      pestStartingAt(150, SOON_PEST),
      pestStartingAt(100_000, WATCH_PEST)
    );
  });

  const stored = (location: Location): Location => {
    locations.addToStorage(location);
    return location;
  };

  const ownedSite = (overrides: { name?: string } = {}): Location =>
    stored(LocationFactory.domainBase({ userId: owner, ...overrides }));

  const siteWithoutCoordinates = (overrides: { name?: string } = {}) =>
    stored(LocationFactory.withoutCoordinates({ userId: owner, ...overrides }));

  const plantGrowing = (
    location: Location,
    anomalySlugs: readonly string[],
    environment: BedEnvironment = 'outdoor'
  ): void => {
    const bed = crops.bed(location.id, { environment });
    crops.crop(bed, crops.plant(`plant-${random.uuid()}`, anomalySlugs));
  };

  describe('counts of the locations with coordinates', () => {
    it('counts the anomalies at now and at soon that threaten a living crop of each location', async () => {
      const both = ownedSite();
      const soonOnly = ownedSite();
      plantGrowing(both, [NOW_PEST, SOON_PEST, WATCH_PEST]);
      plantGrowing(soonOnly, [SOON_PEST]);

      const summary = await useCase.execute(owner);

      expect(summary.locations).toStrictEqual([
        {
          locationId: both.id,
          permission: 'owner',
          status: 'available',
          now: 1,
          soon: 1
        },
        {
          locationId: soonOnly.id,
          permission: 'owner',
          status: 'available',
          now: 0,
          soon: 1
        }
      ]);
    });

    it('adds the counts of the available locations into the totals', async () => {
      const first = ownedSite();
      const second = ownedSite();
      plantGrowing(first, [NOW_PEST, SOON_PEST]);
      plantGrowing(second, [NOW_PEST]);

      const summary = await useCase.execute(owner);

      expect(summary.totals).toStrictEqual({ now: 2, soon: 1 });
    });

    it('reads each catalog once and the weather once, with one need per location', async () => {
      const first = ownedSite();
      const second = ownedSite();
      anomalies.givenWeatherRisks(WeatherRiskViewMother.disease());

      await useCase.execute(owner);

      expect(anomalies.pestEmergenceReads).toBe(1);
      expect(anomalies.weatherRisksReads).toBe(1);
      expect(weather.readCount).toBe(1);
      expect(
        weather.calls[0]?.map(({ siteId, coordinates, pastFrom }) => ({
          siteId,
          coordinates,
          pastFrom: pastFrom?.toString()
        }))
      ).toEqual(
        [first, second].map((location) => ({
          siteId: location.id,
          coordinates: {
            latitude: location.latitude,
            longitude: location.longitude
          },
          pastFrom: '2026-03-01'
        }))
      );
    });

    it('reads the living crops of each location once, for the user', async () => {
      const first = ownedSite();
      const second = ownedSite();
      const readBeds = jest.spyOn(crops.beds, 'findByUserId');

      await useCase.execute(owner);

      expect(readBeds).toHaveBeenCalledTimes(2);
      expect(readBeds).toHaveBeenCalledWith(owner, { locationId: first.id });
      expect(readBeds).toHaveBeenCalledWith(owner, { locationId: second.id });
    });

    it('reports a location with coordinates and no living crop with no alert', async () => {
      const empty = ownedSite();

      await expect(useCase.execute(owner)).resolves.toStrictEqual({
        totals: { now: 0, soon: 0 },
        locations: [
          {
            locationId: empty.id,
            permission: 'owner',
            status: 'available',
            now: 0,
            soon: 0
          }
        ]
      });
    });

    it.each([
      [
        'the locations',
        () =>
          jest
            .spyOn(locations, 'findAllOwnedOrShared')
            .mockRejectedValue(new DomainNotFoundException('Location'))
      ],
      [
        'the catalog',
        () =>
          jest
            .spyOn(anomalies, 'listActivePestEmergences')
            .mockRejectedValue(new DomainNotFoundException('Anomaly'))
      ],
      [
        'the crops',
        () =>
          jest
            .spyOn(crops.beds, 'findByUserId')
            .mockRejectedValue(new DomainNotFoundException('Bed'))
      ],
      [
        'the weather',
        () =>
          jest
            .spyOn(weather, 'read')
            .mockRejectedValue(new DomainNotFoundException('Weather'))
      ]
    ])('fails when reading %s fails', async (_read, failRead) => {
      ownedSite();
      failRead();

      await expect(useCase.execute(owner)).rejects.toBeInstanceOf(
        DomainNotFoundException
      );
    });
  });

  describe('locations without coordinates', () => {
    it('lists a location without coordinates as unavailable, adding nothing to the totals', async () => {
      const located = ownedSite();
      const unlocated = siteWithoutCoordinates();
      plantGrowing(located, [NOW_PEST]);
      plantGrowing(unlocated, [NOW_PEST]);

      await expect(useCase.execute(owner)).resolves.toStrictEqual({
        totals: { now: 1, soon: 0 },
        locations: [
          {
            locationId: located.id,
            permission: 'owner',
            status: 'available',
            now: 1,
            soon: 0
          },
          {
            locationId: unlocated.id,
            permission: 'owner',
            status: 'unavailable',
            reason: 'noSiteCoordinates'
          }
        ]
      });
    });

    it('reads neither the catalog, nor the crops, nor the weather when no location has coordinates', async () => {
      siteWithoutCoordinates();
      const readBeds = jest.spyOn(crops.beds, 'findByUserId');

      await useCase.execute(owner);

      expect(anomalies.pestEmergenceReads).toBe(0);
      expect(anomalies.weatherRisksReads).toBe(0);
      expect(readBeds).not.toHaveBeenCalled();
      expect(weather.readCount).toBe(0);
    });

    it('answers no location and no alert to a user without locations, reading only the locations', async () => {
      await expect(useCase.execute(owner)).resolves.toStrictEqual({
        totals: { now: 0, soon: 0 },
        locations: []
      });
      expect(locations.foundOwnedOrShared).toHaveLength(1);
      expect(anomalies.pestEmergenceReads).toBe(0);
      expect(weather.readCount).toBe(0);
    });
  });

  it('keeps the order of the locations read, mixing available and unavailable ones', async () => {
    const ordered = [
      siteWithoutCoordinates({ name: 'a' }),
      ownedSite({ name: 'b' }),
      siteWithoutCoordinates({ name: 'c' }),
      ownedSite({ name: 'd' })
    ];

    const summary = await useCase.execute(owner);

    expect(summary.locations.map(({ locationId }) => locationId)).toEqual(
      ordered.map(({ id }) => id)
    );
  });

  describe('locations that others share', () => {
    let garden: SharedGarden;

    beforeEach(() => {
      garden = new SharedGarden();
      crops = new LivingCropsSetup(createUserId(garden.owner.id));
      useCase = new GetAnomalyAlertSummary({
        locationRepository: garden.locationRepository,
        gardenAccess: garden.gardenAccess,
        anomalyReadRepository: anomalies,
        siteWeatherReader: weather,
        listLocationLivingCrops: crops.useCase(),
        clock
      });
    });

    it('counts the crops of the owner in a shared location, marks it and adds it to the totals', async () => {
      plantGrowing(garden.shared, [NOW_PEST, SOON_PEST]);
      plantGrowing(garden.unshared, [NOW_PEST]);

      const summary = await useCase.execute(garden.editor.id);

      expect(summary.totals).toStrictEqual({ now: 1, soon: 1 });
      expect(summary.locations).toHaveLength(2);
      expect(summary.locations).toEqual(
        expect.arrayContaining([
          {
            locationId: garden.shared.id,
            permission: 'editor',
            status: 'available',
            now: 1,
            soon: 1
          },
          {
            locationId: garden.editorsOwn.id,
            permission: 'owner',
            status: 'available',
            now: 0,
            soon: 0
          }
        ])
      );
    });

    it('marks a shared location without coordinates as unavailable', async () => {
      const unlocated = LocationFactory.withoutCoordinates({
        userId: createUserId(garden.owner.id)
      });
      garden.locationRepository.addToStorage(unlocated);
      garden.share(unlocated, garden.editor);

      const summary = await useCase.execute(garden.editor.id);

      expect(summary.locations).toContainEqual({
        locationId: unlocated.id,
        permission: 'editor',
        status: 'unavailable',
        reason: 'noSiteCoordinates'
      });
    });

    it('leaves the location out once the access ended', async () => {
      await garden.endAccess();

      const summary = await useCase.execute(garden.editor.id);

      expect(summary.locations.map(({ locationId }) => locationId)).toEqual([
        garden.editorsOwn.id
      ]);
    });

    it('asks for the own locations and those that others share', async () => {
      await useCase.execute(garden.editor.id);

      expect(garden.locationRepository.foundOwnedOrShared).toEqual([
        {
          userId: garden.editor.id,
          sharedIds: [garden.shared.id]
        }
      ]);
    });
  });

  describe('parity with the anomaly outlook of each location', () => {
    let remedies: RemedySummaryReaderMock;
    let outlookUseCase: GetLocationAnomalyOutlook;

    beforeEach(() => {
      remedies = new RemedySummaryReaderMock();
      remedies.givenSummaries({
        id: random.uuid(),
        slug: 'malla-antiinsectos',
        name: 'Malla antiinsectos',
        category: 'physical'
      });
      outlookUseCase = new GetLocationAnomalyOutlook({
        gardenAccess: gardenAccessOver({ locationRepository: locations }),
        anomalyReadRepository: anomalies,
        siteWeatherReader: weather,
        remedySummaryReader: remedies,
        listLocationLivingCrops: crops.useCase(),
        clock
      });
      anomalies.givenWeatherRisks(
        WeatherRiskViewMother.pest({ slug: NOW_PEST }),
        WeatherRiskViewMother.disease({
          slug: 'mildiu',
          riskSeason: RiskSeasonMother.allYear()
        })
      );
    });

    it('gives every location the counts its outlook shows, whatever the remedy names', async () => {
      const outdoor = ownedSite();
      const indoor = ownedSite();
      const greenhouse = ownedSite();
      const withoutForecast = ownedSite();
      const unlocated = siteWithoutCoordinates();
      plantGrowing(outdoor, [NOW_PEST, SOON_PEST, WATCH_PEST, 'mildiu']);
      plantGrowing(indoor, [NOW_PEST, SOON_PEST], 'indoor');
      plantGrowing(greenhouse, [SOON_PEST, 'mildiu'], 'greenhouse');
      plantGrowing(withoutForecast, [NOW_PEST, SOON_PEST]);
      weatherBySite.set(withoutForecast.id, weatherWithoutForecast);
      const expected = {
        outdoor: { now: 2, soon: 1 },
        indoor: { now: 0, soon: 0 },
        greenhouse: { now: 1, soon: 1 },
        withoutForecast: { now: 0, soon: 0 }
      };

      const summary = await useCase.execute(owner);

      const shown = await Promise.all(
        [outdoor, indoor, greenhouse, withoutForecast].map(async ({ id }) =>
          countsShownBy(await outlookUseCase.execute(id, owner))
        )
      );
      expect(shown).toStrictEqual([
        expected.outdoor,
        expected.indoor,
        expected.greenhouse,
        expected.withoutForecast
      ]);
      expect(summary).toStrictEqual({
        totals: { now: 3, soon: 2 },
        locations: [
          {
            locationId: outdoor.id,
            permission: 'owner',
            status: 'available',
            ...expected.outdoor
          },
          {
            locationId: indoor.id,
            permission: 'owner',
            status: 'available',
            ...expected.indoor
          },
          {
            locationId: greenhouse.id,
            permission: 'owner',
            status: 'available',
            ...expected.greenhouse
          },
          {
            locationId: withoutForecast.id,
            permission: 'owner',
            status: 'available',
            ...expected.withoutForecast
          },
          {
            locationId: unlocated.id,
            permission: 'owner',
            status: 'unavailable',
            reason: 'noSiteCoordinates'
          }
        ]
      });
    });
  });
});
