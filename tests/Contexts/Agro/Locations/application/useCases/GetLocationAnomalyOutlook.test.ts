import { GetLocationAnomalyOutlook } from '../../../../../../src/Contexts/Agro/Locations/application/useCases/GetLocationAnomalyOutlook.js';
import type { Location } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/Location.js';
import { createUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import { DomainNotFoundException } from '../../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../../shared/fixtures/random.js';
import { AnomalyReadRepositoryMock } from '../../../Anomalies/__mocks__/AnomalyReadRepositoryMock.js';
import { RemedySummaryReaderMock } from '../../../Anomalies/__mocks__/RemedySummaryReaderMock.js';
import { PestEmergenceViewMother } from '../../../Anomalies/domain/emergence/PestEmergenceViewMother.js';
import { AnomalyRemedyMother } from '../../../Anomalies/domain/mothers/AnomalyRemedyMother.js';
import { RiskSeasonMother } from '../../../Anomalies/domain/weatherRisk/RiskSeasonMother.js';
import { WeatherRiskViewMother } from '../../../Anomalies/domain/weatherRisk/WeatherRiskViewMother.js';
import { SharedGarden } from '../../../LocationSharing/fixtures/SharedGarden.js';
import { LivingCropsSetup } from '../../../PlantInstances/application/useCases/LivingCropsSetup.js';
import { SiteWeatherReaderFake } from '../../../shared/__mocks__/SiteWeatherReaderFake.js';
import type { LocationRepositoryMock } from '../../__mocks__/LocationRepositoryMock.js';
import { LocationFactory } from '../../domain/mothers/LocationFactory.js';

describe('GetLocationAnomalyOutlook', () => {
  const owner = createUserId(random.uuid());

  let garden: SharedGarden;
  let locations: LocationRepositoryMock;
  let anomalies: AnomalyReadRepositoryMock;
  let weather: SiteWeatherReaderFake;
  let remedies: RemedySummaryReaderMock;
  let crops: LivingCropsSetup;
  let now: string;
  let useCase: GetLocationAnomalyOutlook;

  beforeEach(() => {
    garden = new SharedGarden();
    locations = garden.locationRepository;
    anomalies = new AnomalyReadRepositoryMock();
    weather = new SiteWeatherReaderFake();
    remedies = new RemedySummaryReaderMock();
    crops = new LivingCropsSetup(owner);
    now = '2026-06-21T12:00:00.000Z';
    useCase = new GetLocationAnomalyOutlook({
      gardenAccess: garden.gardenAccess,
      anomalyReadRepository: anomalies,
      siteWeatherReader: weather,
      remedySummaryReader: remedies,
      listLocationLivingCrops: crops.useCase(),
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

  const weatherRiskSheets = (count: number) =>
    Array.from({ length: count }, (_value, index) =>
      WeatherRiskViewMother.disease({
        slug: `sheet-${index}`,
        riskSeason: RiskSeasonMother.allYear()
      })
    );

  it.each([
    [0, 0],
    [1, 0],
    [0, 1],
    [2, 1]
  ])(
    'reads the weather once and each catalog once for %i models and %i weather-risk sheets',
    async (models, sheets) => {
      const location = ownedSite();
      anomalies.givenPestEmergences(
        ...Array.from({ length: models }, (_value, index) =>
          countedFrom(1, 1, `pest-${index}`)
        )
      );
      anomalies.givenWeatherRisks(...weatherRiskSheets(sheets));

      const outlook = await useCase.execute(location.id, owner);

      expect(weather.readCount).toBe(1);
      expect(weather.calls[0]).toHaveLength(1);
      expect(anomalies.pestEmergenceReads).toBe(1);
      expect(anomalies.weatherRisksReads).toBe(1);
      expect(outlook).toMatchObject({ status: 'available' });
      expect(
        outlook.status === 'available' && outlook.emergenceWindows
      ).toHaveLength(models);
      expect(
        outlook.status === 'available' && outlook.weatherRisks
      ).toHaveLength(sheets);
    }
  );

  it('gives an editor of the location what its owner gets, crops included', async () => {
    const gardenCrops = new LivingCropsSetup(createUserId(garden.owner.id));
    const bed = gardenCrops.bed(garden.shared.id, { environment: 'outdoor' });
    gardenCrops.crop(bed, gardenCrops.plant('judia', ['arana-roja']));
    anomalies.givenPestEmergences(countedFrom(1, 1, 'arana-roja'));
    useCase = new GetLocationAnomalyOutlook({
      gardenAccess: garden.gardenAccess,
      anomalyReadRepository: anomalies,
      siteWeatherReader: weather,
      remedySummaryReader: remedies,
      listLocationLivingCrops: gardenCrops.useCase(),
      clock: () => new Date(now)
    });

    const seenByTheOwner = await useCase.execute(
      garden.shared.id,
      garden.owner.id
    );
    const seenByTheEditor = await useCase.execute(
      garden.shared.id,
      garden.editor.id
    );

    expect(seenByTheEditor).toEqual(seenByTheOwner);
    expect(seenByTheEditor).toMatchObject({
      emergenceWindows: [{ affectedCrops: [expect.anything()] }]
    });
  });

  it('does not find the location for a stranger nor for a former editor', async () => {
    await garden.endAccess();

    for (const { id } of [garden.stranger, garden.editor]) {
      await expect(
        useCase.execute(garden.shared.id, id)
      ).rejects.toBeInstanceOf(DomainNotFoundException);
    }
  });

  it('asks for the seven days before the earliest site day when only weather-risk sheets exist', async () => {
    const location = ownedSite();
    anomalies.givenWeatherRisks(...weatherRiskSheets(1));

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
      anomalies.givenWeatherRisks(...weatherRiskSheets(1));

      await useCase.execute(location.id, owner);

      expect(requestedPastFrom()).toBe(expected);
    }
  );

  it('lists both a model and the conditions of a pest that has both', async () => {
    const location = ownedSite();
    anomalies.givenPestEmergences(countedFrom(1, 1, 'arana-roja'));
    anomalies.givenWeatherRisks(WeatherRiskViewMother.pest());

    const outlook = await useCase.execute(location.id, owner);

    expect(outlook).toMatchObject({
      emergenceWindows: [{ slug: 'arana-roja' }],
      weatherRisks: [{ slug: 'arana-roja' }]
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
    const readBeds = jest.spyOn(crops.beds, 'findByUserId');
    anomalies.givenPestEmergences(
      PestEmergenceViewMother.base({
        remedies: [AnomalyRemedyMother.of('malla-antiinsectos')]
      })
    );

    await expect(useCase.execute(location.id, owner)).resolves.toStrictEqual({
      status: 'unavailable',
      reason: 'noSiteCoordinates'
    });
    expect(anomalies.pestEmergenceReads).toBe(0);
    expect(anomalies.weatherRisksReads).toBe(0);
    expect(weather.readCount).toBe(0);
    expect(readBeds).not.toHaveBeenCalled();
    crops.plants.assertNotCalled();
    remedies.assertFindActiveSummariesBySlugsNotCalled();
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
      weatherRisks: [],
      cropsWithoutAnomalyList: []
    });
  });

  it('is unavailable without coordinates even when sheets have a risk season', async () => {
    const location = stored(
      LocationFactory.withoutCoordinates({ userId: owner })
    );
    anomalies.givenWeatherRisks(...weatherRiskSheets(2));

    await expect(useCase.execute(location.id, owner)).resolves.toStrictEqual({
      status: 'unavailable',
      reason: 'noSiteCoordinates'
    });
    expect(anomalies.weatherRisksReads).toBe(0);
    expect(weather.readCount).toBe(0);
  });

  it('lists the weather risks of a site whose forecast is empty, every forecast day without weather', async () => {
    const location = ownedSite();
    anomalies.givenWeatherRisks(...weatherRiskSheets(1));

    const outlook = await useCase.execute(location.id, owner);

    expect(outlook).toMatchObject({
      status: 'available',
      weatherRisks: [{ slug: 'sheet-0', daysWithoutWeather: 23 }]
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
          flights: [
            {
              state: 'expected',
              thresholds: ['start', 'peak', 'end'].map((point) => ({
                point,
                projection: {
                  kind: 'unavailable',
                  reason: 'typicalTemperaturesUnavailable'
                }
              }))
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
  describe('crops and remedies', () => {
    const afterOneTick = (): Promise<void> =>
      new Promise((resolve) => {
        setImmediate(resolve);
      });

    it('reads the beds of the location once, and the crops once, alongside the catalog reads', async () => {
      const location = ownedSite();
      crops.bed(location.id);
      const readBeds = jest.spyOn(crops.beds, 'findByUserId');
      const readCrops = jest.spyOn(crops.crops, 'findActiveByBedIds');
      let bedsReadDuringCatalogRead = false;
      const listPests = anomalies.listActivePestEmergences.bind(anomalies);
      jest
        .spyOn(anomalies, 'listActivePestEmergences')
        .mockImplementation(async () => {
          await afterOneTick();
          bedsReadDuringCatalogRead = readBeds.mock.calls.length > 0;

          return listPests();
        });

      await useCase.execute(location.id, owner);

      expect(readBeds).toHaveBeenCalledTimes(1);
      expect(readBeds).toHaveBeenCalledWith(owner, { locationId: location.id });
      expect(readCrops).toHaveBeenCalledTimes(1);
      expect(bedsReadDuringCatalogRead).toBe(true);
      expect(weather.readCount).toBe(1);
    });

    it('lists the living crops of the location under the anomaly their plant names', async () => {
      const location = ownedSite();
      const bed = crops.bed(location.id);
      const carrot = crops.plant('zanahoria', ['mosca-de-la-zanahoria']);
      const lettuce = crops.plant('lechuga');
      const carrotCrop = crops.crop(bed, carrot);
      const lettuceCrop = crops.crop(bed, lettuce);
      anomalies.givenPestEmergences(PestEmergenceViewMother.base());

      const outlook = await useCase.execute(location.id, owner);

      expect(outlook).toMatchObject({
        emergenceWindows: [
          {
            slug: 'mosca-de-la-zanahoria',
            affectedCrops: [
              {
                plantInstanceId: carrotCrop.id,
                bedId: bed.id,
                plantId: carrot.id,
                plantSlug: 'zanahoria',
                warnings: []
              }
            ]
          }
        ],
        cropsWithoutAnomalyList: [
          {
            plantInstanceId: lettuceCrop.id,
            bedId: bed.id,
            plantId: lettuce.id,
            plantSlug: 'lechuga',
            warnings: []
          }
        ]
      });
    });

    it('reads the names of every linked garden input once, alongside the weather', async () => {
      const location = ownedSite();
      anomalies.givenPestEmergences(
        PestEmergenceViewMother.base({
          remedies: [
            AnomalyRemedyMother.of('malla-antiinsectos'),
            AnomalyRemedyMother.of('aceite-de-neem', ['curative'])
          ]
        })
      );
      anomalies.givenWeatherRisks(
        WeatherRiskViewMother.disease({
          remedies: [AnomalyRemedyMother.of('aceite-de-neem', ['preventive'])]
        })
      );
      const readNames = jest.spyOn(remedies, 'findActiveSummariesBySlugs');
      let namesReadDuringWeatherRead = false;
      const readWeather = weather.read.bind(weather);
      jest.spyOn(weather, 'read').mockImplementation(async (requests) => {
        await afterOneTick();
        namesReadDuringWeatherRead = readNames.mock.calls.length > 0;

        return readWeather(requests);
      });

      await useCase.execute(location.id, owner);

      remedies.assertFindActiveSummariesBySlugsCalledOnceWith([
        'malla-antiinsectos',
        'aceite-de-neem'
      ]);
      expect(namesReadDuringWeatherRead).toBe(true);
      expect(weather.readCount).toBe(1);
    });

    it('reads no name when no anomaly links a garden input', async () => {
      const location = ownedSite();
      anomalies.givenPestEmergences(PestEmergenceViewMother.base());

      await useCase.execute(location.id, owner);

      remedies.assertFindActiveSummariesBySlugsNotCalled();
    });

    it('lists the linked garden inputs with their names', async () => {
      const location = ownedSite();
      remedies.givenSummaries({
        id: 'input-id',
        slug: 'malla-antiinsectos',
        name: 'Malla antiinsectos',
        category: 'physical'
      });
      anomalies.givenPestEmergences(
        PestEmergenceViewMother.base({
          remedies: [AnomalyRemedyMother.of('malla-antiinsectos')]
        })
      );

      const outlook = await useCase.execute(location.id, owner);

      expect(outlook).toMatchObject({
        emergenceWindows: [
          {
            remedies: [
              {
                slug: 'malla-antiinsectos',
                name: 'Malla antiinsectos',
                purposes: []
              }
            ]
          }
        ]
      });
    });
  });
});
