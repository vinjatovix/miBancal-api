import { GetLocationAnomalyOutlook } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationAnomalyOutlook.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { AnomalyReadRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyReadRepositoryMock.js';
import { PestEmergenceViewMother } from '../../../Anomalies/domain/emergence/PestEmergenceViewMother.js';
import { FavourableConditionsViewMother } from '../../../Anomalies/domain/favourableConditions/FavourableConditionsViewMother.js';
import { SiteWeatherReaderFake } from '../../../shared/__mocks__/SiteWeatherReaderFake.js';
import { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

describe('GetLocationAnomalyOutlook', () => {
  const owner = createUserId(random.uuid());

  let locations: LocationRepositoryMock;
  let anomalies: AnomalyReadRepositoryMock;
  let weather: SiteWeatherReaderFake;
  let now: string;
  let useCase: GetLocationAnomalyOutlook;

  beforeEach(() => {
    locations = new LocationRepositoryMock();
    anomalies = new AnomalyReadRepositoryMock();
    weather = new SiteWeatherReaderFake();
    now = '2026-06-21T12:00:00.000Z';
    useCase = new GetLocationAnomalyOutlook({
      locationRepository: locations,
      anomalyReadRepository: anomalies,
      siteWeatherReader: weather,
      clock: () => new Date(now)
    });
  });

  const stored = (location: Location): Location => {
    locations.addToStorage(location);
    return location;
  };

  const ownedSite = (latitude = 40.4168): Location =>
    stored(LocationFactory.domainBase({ userId: owner, latitude }));

  const countedFrom = (month: number, dayOfMonth: number, slug: string) =>
    PestEmergenceViewMother.withModel(
      { countFrom: { month, day: dayOfMonth } },
      { slug }
    );

  const requestedPastFrom = (): string | undefined =>
    weather.calls[0]?.[0]?.pastFrom?.toString();

  const sheetsWithConditions = (count: number) =>
    Array.from({ length: count }, (_value, index) =>
      FavourableConditionsViewMother.base({ slug: `sheet-${index}` })
    );

  it.each([
    [0, 0],
    [1, 0],
    [0, 1],
    [2, 1]
  ])(
    'reads the weather once and each catalog once for %i models and %i sheets with conditions',
    async (models, sheets) => {
      const location = ownedSite();
      anomalies.givenPestEmergences(
        ...Array.from({ length: models }, (_value, index) =>
          countedFrom(1, 1, `pest-${index}`)
        )
      );
      anomalies.givenFavourableConditions(...sheetsWithConditions(sheets));

      const outlook = await useCase.execute(location.id, owner);

      expect(weather.readCount).toBe(1);
      expect(weather.calls[0]).toHaveLength(1);
      expect(anomalies.pestEmergenceReads).toBe(1);
      expect(anomalies.favourableConditionsReads).toBe(1);
      expect(outlook).toMatchObject({ status: 'available' });
      expect(
        outlook.status === 'available' && outlook.emergenceWindows
      ).toHaveLength(models);
      expect(
        outlook.status === 'available' && outlook.favourableConditions
      ).toHaveLength(sheets);
    }
  );

  it('asks for the seven days before the earliest site day when only sheets with conditions exist', async () => {
    const location = ownedSite();
    anomalies.givenFavourableConditions(...sheetsWithConditions(1));

    await useCase.execute(location.id, owner);

    expect(requestedPastFrom()).toBe('2026-06-13');
  });

  it.each([
    ['a count-from day earlier than the conditions need', 2, 1, '2026-02-01'],
    ['a count-from day later than the conditions need', 6, 20, '2026-06-13']
  ])(
    'asks for the earlier past day with %s',
    async (_case, month, dayOfMonth, expected) => {
      const location = ownedSite();
      anomalies.givenPestEmergences(countedFrom(month, dayOfMonth, 'pest'));
      anomalies.givenFavourableConditions(...sheetsWithConditions(1));

      await useCase.execute(location.id, owner);

      expect(requestedPastFrom()).toBe(expected);
    }
  );

  it('lists both a model and the conditions of a pest that has both', async () => {
    const location = ownedSite();
    anomalies.givenPestEmergences(countedFrom(1, 1, 'arana-roja'));
    anomalies.givenFavourableConditions(FavourableConditionsViewMother.pest());

    const outlook = await useCase.execute(location.id, owner);

    expect(outlook).toMatchObject({
      emergenceWindows: [{ slug: 'arana-roja' }],
      favourableConditions: [{ slug: 'arana-roja' }]
    });
  });

  it.each([0, 1, 3])(
    'reads the weather of the site once for %i pests',
    async (count) => {
      const location = ownedSite();
      anomalies.givenPestEmergences(
        ...Array.from({ length: count }, (_value, index) =>
          countedFrom(1, 1, `pest-${index}`)
        )
      );

      const outlook = await useCase.execute(location.id, owner);

      expect(weather.readCount).toBe(1);
      expect(weather.calls[0]).toEqual([
        expect.objectContaining({
          siteId: location.id,
          coordinates: {
            latitude: location.latitude,
            longitude: location.longitude
          }
        })
      ]);
      expect(outlook).toMatchObject({
        status: 'available',
        asOf: '2026-06-21'
      });
      expect(
        outlook.status === 'available' && outlook.emergenceWindows
      ).toHaveLength(count);
    }
  );

  it('asks for past days from the earliest count-from day of the season', async () => {
    const location = ownedSite();
    anomalies.givenPestEmergences(
      countedFrom(3, 1, 'later'),
      countedFrom(2, 1, 'earlier')
    );

    await useCase.execute(location.id, owner);

    expect(requestedPastFrom()).toBe('2026-02-01');
  });

  it.each([
    ['2027-01-01T00:30:00.000Z', '2026-01-01'],
    ['2027-01-02T00:30:00.000Z', '2027-01-01']
  ])(
    'covers the earliest season any site can be in at %s',
    async (instant, expected) => {
      now = instant;
      const location = ownedSite();
      anomalies.givenPestEmergences(countedFrom(1, 1, 'pest'));

      await useCase.execute(location.id, owner);

      expect(requestedPastFrom()).toBe(expected);
    }
  );

  it('asks for no past day when no pest has a model and no sheet has conditions', async () => {
    const location = ownedSite();

    await useCase.execute(location.id, owner);

    expect(weather.calls[0]?.[0]).not.toHaveProperty('pastFrom');
  });

  it('is unavailable without coordinates and reads neither pests nor weather', async () => {
    const location = stored(
      LocationFactory.withoutCoordinates({ userId: owner })
    );

    await expect(useCase.execute(location.id, owner)).resolves.toStrictEqual({
      status: 'unavailable',
      reason: 'noSiteCoordinates'
    });
    expect(anomalies.pestEmergenceReads).toBe(0);
    expect(anomalies.favourableConditionsReads).toBe(0);
    expect(weather.readCount).toBe(0);
  });

  it.each([
    [
      'of another user',
      () =>
        stored(
          LocationFactory.domainBase({ userId: createUserId(random.uuid()) })
        ).id
    ],
    [
      'that was deleted',
      () => stored(LocationFactory.deleted({ userId: owner })).id
    ],
    ['that does not exist', () => random.uuid()]
  ])('does not find a location %s', async (_case, locationId) => {
    await expect(useCase.execute(locationId(), owner)).rejects.toBeInstanceOf(
      DomainNotFoundException
    );
    expect(weather.readCount).toBe(0);
  });

  it('answers an empty outlook when no pest has a model and no sheet has conditions', async () => {
    const location = ownedSite();

    await expect(useCase.execute(location.id, owner)).resolves.toStrictEqual({
      status: 'available',
      asOf: '2026-06-21',
      hemisphere: 'north',
      emergenceWindows: [],
      favourableConditions: []
    });
  });

  it('is unavailable without coordinates even when sheets have conditions', async () => {
    const location = stored(
      LocationFactory.withoutCoordinates({ userId: owner })
    );
    anomalies.givenFavourableConditions(...sheetsWithConditions(2));

    await expect(useCase.execute(location.id, owner)).resolves.toStrictEqual({
      status: 'unavailable',
      reason: 'noSiteCoordinates'
    });
    expect(anomalies.favourableConditionsReads).toBe(0);
    expect(weather.readCount).toBe(0);
  });

  it('lists the conditions of a site whose forecast is empty, every forecast day without weather', async () => {
    const location = ownedSite();
    anomalies.givenFavourableConditions(...sheetsWithConditions(1));

    const outlook = await useCase.execute(location.id, owner);

    expect(outlook).toMatchObject({
      status: 'available',
      favourableConditions: [{ slug: 'sheet-0', daysWithoutWeather: 23 }]
    });
  });

  it('answers an outlook with neither forecast nor typical temperatures', async () => {
    const location = ownedSite();
    anomalies.givenPestEmergences(countedFrom(6, 20, 'pest'));

    const outlook = await useCase.execute(location.id, owner);

    expect(outlook).toMatchObject({
      status: 'available',
      emergenceWindows: [
        {
          thresholds: [
            {
              projection: {
                kind: 'unavailable',
                reason: 'typicalTemperaturesUnavailable'
              }
            }
          ]
        }
      ]
    });
  });

  it.each([
    [[1, 3], '2026-07-01'],
    [[3], '2026-09-01']
  ])(
    'shifts the count-from months %p of a southern site into its July season',
    async (months, expected) => {
      now = '2026-07-10T12:00:00.000Z';
      const location = ownedSite(-34.6);
      anomalies.givenPestEmergences(
        ...months.map((month) => countedFrom(month, 1, `pest-${month}`))
      );

      await useCase.execute(location.id, owner);

      expect(requestedPastFrom()).toBe(expected);
    }
  );
});
