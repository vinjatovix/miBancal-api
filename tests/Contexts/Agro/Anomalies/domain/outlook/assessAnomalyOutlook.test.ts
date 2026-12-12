import type {
  PestEmergenceView,
  WeatherRiskView
} from '../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import {
  assessEmergenceWindow,
  emergenceWindowToPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  type AnomalyOutlookInput,
  anomalyOutlookToPrimitives,
  assessAnomalyOutlook,
  type OutlookCrop
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import {
  assessWeatherRisk,
  outlookDays,
  weatherRiskEntryToPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import {
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { PestEmergenceViewMother } from '../emergence/PestEmergenceViewMother.js';
import { AnomalyRemedyMother } from '../mothers/AnomalyRemedyMother.js';
import { WeatherRiskViewMother } from '../weatherRisk/WeatherRiskViewMother.js';
import { OutlookCropMother } from './cropRisk/OutlookCropMother.js';

const weather = SiteWeatherMother.on('2026-03-10')
  .withForecast(temperatures(10, 20))
  .withConstantPast('2026-03-01', '2026-03-09', temperatures(10.07, 20))
  .build();
const FROM_MARCH = { countFrom: { month: 3, day: 1 } };

const NO_REMEDY_NAMES: ReadonlyMap<string, string> = new Map();

const outlookOf = (
  pests: PestEmergenceView[],
  weatherRisks: WeatherRiskView[] = [],
  crops: OutlookCrop[] = []
) =>
  assessAnomalyOutlook({
    hemisphere: 'north',
    weather,
    pests,
    weatherRisks,
    crops,
    remedyNames: NO_REMEDY_NAMES
  });

describe('anomaly outlook', () => {
  it("is available as of the site's today with one window per pest in read order", () => {
    const outlook = outlookOf([
      PestEmergenceViewMother.base({ slug: 'a-first' }),
      PestEmergenceViewMother.base({ slug: 'b-second' })
    ]);

    expect(outlook).toMatchObject({
      status: 'available',
      hemisphere: 'north'
    });
    expect(
      outlook.status === 'available' && [
        outlook.asOf.toString(),
        ...outlook.emergenceWindows.map(({ slug }) => slug)
      ]
    ).toEqual(['2026-03-10', 'a-first', 'b-second']);
  });

  it('is available with no window when no pest has a model', () => {
    expect(anomalyOutlookToPrimitives(outlookOf([]))).toStrictEqual({
      status: 'available',
      asOf: '2026-03-10',
      hemisphere: 'north',
      emergenceWindows: [],
      weatherRisks: [],
      cropsWithoutAnomalyList: []
    });
  });

  it('writes calendar days and degree days with one decimal', () => {
    const pest = PestEmergenceViewMother.withThresholds(
      [
        { point: 'start', degreeDays: 30.04 },
        { point: 'end', degreeDays: 150.06 }
      ],
      FROM_MARCH
    );

    expect(anomalyOutlookToPrimitives(outlookOf([pest]))).toStrictEqual({
      status: 'available',
      asOf: '2026-03-10',
      hemisphere: 'north',
      emergenceWindows: [
        {
          slug: 'mosca-de-la-zanahoria',
          name: 'Mosca de la zanahoria',
          scientificName: 'Psila rosae',
          countFrom: '2026-03-01',
          started: true,
          accumulatedDegreeDays: 90.3,
          daysWithoutWeather: 0,
          approximate: false,
          flights: [
            {
              generation: 1,
              state: 'underway',
              thresholds: [
                {
                  point: 'start',
                  degreeDays: 30,
                  approximate: false,
                  state: 'reached',
                  reachedAt: '2026-03-03'
                },
                {
                  point: 'end',
                  degreeDays: 150.1,
                  approximate: false,
                  state: 'expected',
                  projection: { kind: 'forecast', expectedAt: '2026-03-15' }
                }
              ]
            }
          ],
          affectedCrops: [],
          remedies: [],
          attention: 'now'
        }
      ],
      weatherRisks: [],
      cropsWithoutAnomalyList: []
    });
  });

  it('needs no attention for a pest whose every flight is over', () => {
    const pest = PestEmergenceViewMother.withFlights(
      [
        { thresholds: PestEmergenceViewMother.thresholdsAt(10, 20, 30) },
        { thresholds: PestEmergenceViewMother.thresholdsAt(40, 50, 60) }
      ],
      FROM_MARCH
    );

    const [window] = outlookOf([pest]).emergenceWindows;

    expect(window?.flights.map(({ state }) => state)).toEqual(['over', 'over']);
    expect(window?.attention).toBe('none');
  });

  it('omits an absent scientific name', () => {
    const { scientificName: _omitted, ...pest } =
      PestEmergenceViewMother.base();

    const primitives = anomalyOutlookToPrimitives(outlookOf([pest]));

    expect(primitives).toMatchObject({
      emergenceWindows: [{ slug: pest.slug }]
    });
    expect(primitives).not.toHaveProperty([
      'emergenceWindows',
      '0',
      'scientificName'
    ]);
  });

  it('writes why a threshold has no date when the weather history is incomplete', () => {
    const pest = PestEmergenceViewMother.startingAt(500, {
      countFrom: { month: 1, day: 1 }
    });

    expect(anomalyOutlookToPrimitives(outlookOf([pest]))).toMatchObject({
      emergenceWindows: [
        {
          flights: [
            {
              state: 'expected',
              thresholds: [
                {
                  projection: {
                    kind: 'unavailable',
                    reason: 'weatherHistoryIncomplete'
                  }
                }
              ]
            }
          ]
        }
      ]
    });
  });

  it('lists one weather-risk entry per sheet, in read order, over the same days', () => {
    const outlook = outlookOf(
      [PestEmergenceViewMother.base()],
      [
        WeatherRiskViewMother.disease({ slug: 'a-first' }),
        WeatherRiskViewMother.pest({ slug: 'b-second' })
      ]
    );

    expect(outlook.emergenceWindows).toHaveLength(1);
    expect(outlook.weatherRisks.map(({ slug }) => slug)).toEqual([
      'a-first',
      'b-second'
    ]);
    expect(outlook.weatherRisks.map(({ days }) => days.length)).toEqual([
      23, 23
    ]);
    expect(outlook.weatherRisks[0]?.days[7]?.date).toEqual(outlook.asOf);
  });

  it('lists a pest with a model and a risk season in both lists', () => {
    const primitives = anomalyOutlookToPrimitives(
      outlookOf(
        [PestEmergenceViewMother.base({ slug: 'mosca' })],
        [WeatherRiskViewMother.pest({ slug: 'mosca' })]
      )
    );

    expect(primitives).toMatchObject({
      emergenceWindows: [{ slug: 'mosca' }],
      weatherRisks: [{ slug: 'mosca', category: 'pest' }]
    });
  });

  it('moves the season six months for a southern site and marks its entries approximate', () => {
    const weatherRisks = [WeatherRiskViewMother.diseaseWithSeasonOnly()];
    const outlookIn = (hemisphere: 'north' | 'south') =>
      assessAnomalyOutlook({
        hemisphere,
        weather,
        pests: [],
        weatherRisks,
        crops: [],
        remedyNames: NO_REMEDY_NAMES
      }).weatherRisks[0];

    expect(outlookIn('north')).toMatchObject({
      approximate: false,
      attention: 'none'
    });
    expect(outlookIn('south')).toMatchObject({
      approximate: true,
      attention: 'watch'
    });
  });

  it('lists an entry even when it threatens no crop', () => {
    const outlook = outlookOf([], [WeatherRiskViewMother.pest()]);

    expect(outlook.weatherRisks).toHaveLength(1);
    expect(outlook.weatherRisks[0]?.affectedCrops).toEqual([]);
  });

  it('keeps the unavailable outlook to its status and reason', () => {
    expect(
      anomalyOutlookToPrimitives({
        status: 'unavailable',
        reason: 'noSiteCoordinates'
      })
    ).toStrictEqual({ status: 'unavailable', reason: 'noSiteCoordinates' });
  });
  describe('crop risk', () => {
    const pest = PestEmergenceViewMother.withModel(FROM_MARCH, {
      slug: 'mosca-de-la-zanahoria'
    });
    const otherPest = PestEmergenceViewMother.withModel(FROM_MARCH, {
      slug: 'gusano-de-alambre'
    });
    const sheet = WeatherRiskViewMother.disease({
      slug: 'mildiu-de-la-tomatera'
    });
    const otherSheet = WeatherRiskViewMother.pest({
      slug: 'arana-roja'
    });
    const carrot = OutlookCropMother.of({
      bedId: 'b-1',
      plantInstanceId: 'c-1',
      plantSlug: 'zanahoria',
      anomalies: ['mosca-de-la-zanahoria']
    });
    const tomato = OutlookCropMother.of({
      bedId: 'b-1',
      plantInstanceId: 'c-2',
      plantSlug: 'tomate',
      anomalies: ['mildiu-de-la-tomatera']
    });
    const lettuce = OutlookCropMother.withoutList({
      bedId: 'b-2',
      plantInstanceId: 'c-3',
      plantSlug: 'lechuga'
    });

    const input = (
      overrides: Partial<AnomalyOutlookInput> = {}
    ): AnomalyOutlookInput => ({
      hemisphere: 'north',
      weather,
      pests: [pest, otherPest],
      weatherRisks: [sheet, otherSheet],
      crops: [carrot, tomato, lettuce],
      remedyNames: NO_REMEDY_NAMES,
      ...overrides
    });

    const affectedIdsBySlug = (outlookInput: AnomalyOutlookInput) => {
      const outlook = assessAnomalyOutlook(outlookInput);

      return [...outlook.emergenceWindows, ...outlook.weatherRisks].map(
        ({ slug, affectedCrops }) => [
          slug,
          affectedCrops.map(({ plantInstanceId }) => plantInstanceId)
        ]
      );
    };

    it('lists under each entry the crops whose plant names it, and none under the others', () => {
      expect(affectedIdsBySlug(input())).toEqual([
        ['mosca-de-la-zanahoria', ['c-1']],
        ['gusano-de-alambre', []],
        ['mildiu-de-la-tomatera', ['c-2']],
        ['arana-roja', []]
      ]);
    });

    it('lists every entry with no crop when the location has none', () => {
      expect(affectedIdsBySlug(input({ crops: [] }))).toEqual([
        ['mosca-de-la-zanahoria', []],
        ['gusano-de-alambre', []],
        ['mildiu-de-la-tomatera', []],
        ['arana-roja', []]
      ]);
    });

    it('lists the crops without an anomaly list once, and in no entry', () => {
      const outlook = assessAnomalyOutlook(input());

      expect(
        outlook.cropsWithoutAnomalyList.map(
          ({ plantInstanceId }) => plantInstanceId
        )
      ).toEqual(['c-3']);
      expect(
        affectedIdsBySlug(input()).flatMap(([, ids]) => ids)
      ).not.toContain('c-3');
    });

    it('has no crop without an anomaly list when the location has no crop', () => {
      expect(
        assessAnomalyOutlook(input({ crops: [] })).cropsWithoutAnomalyList
      ).toEqual([]);
    });

    it('gives every entry the same attention with or without crops', () => {
      const withCrops = assessAnomalyOutlook(input());
      const withoutCrops = assessAnomalyOutlook(input({ crops: [] }));
      const attentionOf = (outlook: typeof withCrops) =>
        [...outlook.emergenceWindows, ...outlook.weatherRisks].map(
          ({ attention }) => attention
        );

      expect(attentionOf(withCrops)).toEqual(attentionOf(withoutCrops));
    });

    it("lists each entry's own remedies with their names", () => {
      const outlook = assessAnomalyOutlook(
        input({
          pests: [
            {
              ...pest,
              remedies: [AnomalyRemedyMother.of('malla-antiinsectos')]
            },
            otherPest
          ],
          weatherRisks: [
            {
              ...sheet,
              remedies: [
                AnomalyRemedyMother.of('caldo-bordeles', ['preventive'])
              ]
            },
            otherSheet
          ],
          remedyNames: new Map([
            ['malla-antiinsectos', 'Malla antiinsectos'],
            ['caldo-bordeles', 'Caldo bordelés']
          ])
        })
      );

      expect(
        [...outlook.emergenceWindows, ...outlook.weatherRisks].map(
          ({ remedies }) => remedies
        )
      ).toEqual([
        [
          {
            slug: 'malla-antiinsectos',
            name: 'Malla antiinsectos',
            purposes: []
          }
        ],
        [],
        [
          {
            slug: 'caldo-bordeles',
            name: 'Caldo bordelés',
            purposes: ['preventive']
          }
        ],
        []
      ]);
    });

    it('writes the crop risk as plain values', () => {
      const primitives = anomalyOutlookToPrimitives(
        assessAnomalyOutlook(
          input({
            crops: [{ ...carrot, environment: 'greenhouse' }, lettuce],
            pests: [
              {
                ...pest,
                remedies: [AnomalyRemedyMother.of('malla-antiinsectos')]
              }
            ],
            weatherRisks: [],
            remedyNames: new Map([['malla-antiinsectos', 'Malla antiinsectos']])
          })
        )
      );

      expect(primitives).toMatchObject({
        emergenceWindows: [
          {
            affectedCrops: [
              {
                plantInstanceId: 'c-1',
                bedId: 'b-1',
                plantId: carrot.plantId,
                plantSlug: 'zanahoria',
                warnings: ['greenhouse']
              }
            ],
            remedies: [
              {
                slug: 'malla-antiinsectos',
                name: 'Malla antiinsectos',
                purposes: []
              }
            ]
          }
        ],
        cropsWithoutAnomalyList: [
          {
            plantInstanceId: 'c-3',
            bedId: 'b-2',
            plantId: lettuce.plantId,
            plantSlug: 'lechuga',
            warnings: []
          }
        ]
      });
    });

    it('keeps every field the window and the conditions assessments write', () => {
      const outlookInput = input();
      const primitives = anomalyOutlookToPrimitives(
        assessAnomalyOutlook(outlookInput)
      );
      const days = outlookDays(weather);

      expect(primitives).toMatchObject({
        status: 'available',
        asOf: '2026-03-10',
        hemisphere: 'north',
        emergenceWindows: outlookInput.pests.map((view) =>
          emergenceWindowToPrimitives(
            assessEmergenceWindow({ pest: view, weather, hemisphere: 'north' })
          )
        ),
        weatherRisks: outlookInput.weatherRisks.map((view) =>
          weatherRiskEntryToPrimitives(
            assessWeatherRisk({
              sheet: view,
              days,
              weather,
              hemisphere: 'north'
            })
          )
        )
      });
      expect(
        Object.keys(primitives).sort((a, b) => a.localeCompare(b))
      ).toEqual([
        'asOf',
        'cropsWithoutAnomalyList',
        'emergenceWindows',
        'hemisphere',
        'status',
        'weatherRisks'
      ]);
    });
  });
});
