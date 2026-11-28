import type { PestEmergenceView } from '../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import {
  anomalyOutlookToPrimitives,
  assessAnomalyOutlook
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/degreeDays/SiteWeatherMother.js';
import { PestEmergenceViewMother } from './PestEmergenceViewMother.js';

const weather = SiteWeatherMother.on('2026-03-10')
  .withForecast(temperatures(10, 20))
  .withConstantPast('2026-03-01', '2026-03-09', temperatures(10.07, 20))
  .build();
const FROM_MARCH = { countFrom: { month: 3, day: 1 } };

const outlookOf = (pests: PestEmergenceView[]) =>
  assessAnomalyOutlook({ hemisphere: 'north', weather, pests });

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
      emergenceWindows: []
    });
  });

  it('writes calendar days and degree days with one decimal', () => {
    const pest = PestEmergenceViewMother.withModel({
      ...FROM_MARCH,
      thresholds: [
        { point: 'start', degreeDays: 30.04 },
        { point: 'peak', degreeDays: 150.06 }
      ]
    });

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
          thresholds: [
            {
              point: 'start',
              degreeDays: 30,
              approximate: false,
              state: 'reached',
              reachedAt: '2026-03-03'
            },
            {
              point: 'peak',
              degreeDays: 150.1,
              approximate: false,
              state: 'expected',
              projection: { kind: 'forecast', expectedAt: '2026-03-15' }
            }
          ]
        }
      ]
    });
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
    });
  });
});
