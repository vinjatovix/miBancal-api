import type { PestEmergenceView } from '../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import {
  assessEmergenceWindow,
  type EmergenceThresholdOutlook,
  type EmergenceWindow
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import type { SiteWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import {
  SiteWeatherMother,
  temperatures
} from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { PestEmergenceViewMother } from './PestEmergenceViewMother.js';

const TODAY = '2026-03-10';
const FROM_MARCH = { countFrom: { month: 3, day: 1 } };
const TEN_A_DAY = temperatures(10, 20);

const weatherOn = (today: string): SiteWeatherMother =>
  SiteWeatherMother.on(today).withForecast(TEN_A_DAY).withTypical(TEN_A_DAY);

const nineDaysSoFar = weatherOn(TODAY)
  .withConstantPast('2026-03-01', '2026-03-09', TEN_A_DAY)
  .build();

const assess = (
  pest: PestEmergenceView,
  weather: SiteWeather = nineDaysSoFar,
  hemisphere: 'north' | 'south' = 'north'
): EmergenceWindow => assessEmergenceWindow({ pest, weather, hemisphere });

const describedDates = (
  threshold: EmergenceThresholdOutlook
): Record<string, string> => {
  const dates =
    threshold.state === 'reached'
      ? { reachedAt: threshold.reachedAt }
      : threshold.projection;

  return Object.fromEntries(
    Object.entries(dates).map(([key, value]) => [key, String(value)])
  );
};

const firstFlightOf = (
  window: EmergenceWindow
): readonly EmergenceThresholdOutlook[] => window.flights[0]?.thresholds ?? [];

const thresholdsOf = (window: EmergenceWindow): Record<string, string>[] =>
  firstFlightOf(window).map((threshold) => ({
    point: threshold.point,
    state: threshold.state,
    ...describedDates(threshold)
  }));

const earliestDayOf = (threshold: EmergenceThresholdOutlook): string => {
  const dates = describedDates(threshold);

  return String(dates.reachedAt ?? dates.expectedAt ?? dates.earliestAt);
};

describe('assessEmergenceWindow', () => {
  it('identifies the pest and what the site has accumulated', () => {
    const window = assess(PestEmergenceViewMother.startingAt(150, FROM_MARCH));

    expect(window).toMatchObject({
      slug: 'mosca-de-la-zanahoria',
      name: 'Mosca de la zanahoria',
      scientificName: 'Psila rosae',
      started: true,
      accumulatedDegreeDays: 90,
      daysWithoutWeather: 0,
      approximate: false
    });
    expect(window.countFrom.toString()).toBe('2026-03-01');
  });

  it('gives a single flight the first generation, under way once it starts', () => {
    const window = assess(PestEmergenceViewMother.startingAt(60, FROM_MARCH));

    expect(
      window.flights.map(({ generation, state }) => ({ generation, state }))
    ).toEqual([{ generation: 1, state: 'underway' }]);
  });

  it('omits the scientific name a sheet does not have', () => {
    const { scientificName: _omitted, ...pest } =
      PestEmergenceViewMother.base();

    expect(assess(pest)).not.toHaveProperty('scientificName');
  });

  it('shows the day an exceeded threshold was reached and no projection', () => {
    const window = assess(PestEmergenceViewMother.startingAt(30, FROM_MARCH));

    expect(thresholdsOf(window)).toEqual([
      { point: 'start', state: 'reached', reachedAt: '2026-03-03' }
    ]);
    expect(firstFlightOf(window)[0]).not.toHaveProperty('projection');
  });

  it('expects the forecast day on which the rest is accumulated', () => {
    const window = assess(PestEmergenceViewMother.startingAt(150, FROM_MARCH));

    expect(thresholdsOf(window)).toEqual([
      {
        point: 'start',
        state: 'expected',
        kind: 'forecast',
        expectedAt: '2026-03-15'
      }
    ]);
  });

  it('keeps a threshold reached later in the forecast as expected', () => {
    const window = assess(PestEmergenceViewMother.startingAt(91, FROM_MARCH));

    expect(thresholdsOf(window)).toEqual([
      {
        point: 'start',
        state: 'expected',
        kind: 'forecast',
        expectedAt: TODAY
      }
    ]);
  });

  it('expects a range from typical temperatures beyond the forecast', () => {
    const window = assess(PestEmergenceViewMother.startingAt(350, FROM_MARCH));

    expect(thresholdsOf(window)).toEqual([
      {
        point: 'start',
        state: 'expected',
        kind: 'typicalRange',
        earliestAt: '2026-04-03',
        latestAt: '2026-04-06'
      }
    ]);
  });

  it.each<[string, [number, number, number], string[]]>([
    [
      'all expected the same day',
      [121, 125, 130],
      ['2026-03-13', '2026-03-13', '2026-03-13']
    ],
    [
      'reached, forecast and beyond it',
      [30, 150, 400],
      ['2026-03-03', '2026-03-15', '2026-04-08']
    ],
    [
      'forecast, forecast end and beyond it',
      [150, 250, 251],
      ['2026-03-15', '2026-03-25', '2026-03-26']
    ]
  ])(
    'keeps the points in order, never an earlier day for a later one (%s)',
    (_case, degreeDays, expectedDays) => {
      const window = assess(
        PestEmergenceViewMother.withThresholds(
          PestEmergenceViewMother.thresholdsAt(...degreeDays),
          FROM_MARCH
        )
      );

      expect(firstFlightOf(window).map(({ point }) => point)).toEqual([
        'start',
        'peak',
        'end'
      ]);
      expect(firstFlightOf(window).map(earliestDayOf)).toEqual(expectedDays);
    }
  );

  describe('a count-from day still ahead', () => {
    const beforeCounting = weatherOn('2026-02-10')
      .withConstantPast('2026-01-01', '2026-02-09', TEN_A_DAY)
      .build();

    it('has not started and accumulates nothing', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(100, FROM_MARCH),
        beforeCounting
      );

      expect(window).toMatchObject({
        started: false,
        accumulatedDegreeDays: 0,
        daysWithoutWeather: 0
      });
      expect(window.countFrom.toString()).toBe('2026-03-01');
    });

    it('projects from the count-from day', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(100, FROM_MARCH),
        beforeCounting
      );

      expect(thresholdsOf(window)).toEqual([
        {
          point: 'start',
          state: 'expected',
          kind: 'typicalRange',
          earliestAt: '2026-03-09',
          latestAt: '2026-03-12'
        }
      ]);
    });

    it('ignores the forecast days before the count-from day', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(30, FROM_MARCH),
        weatherOn('2026-02-25').build()
      );

      expect(thresholdsOf(window)).toEqual([
        {
          point: 'start',
          state: 'expected',
          kind: 'forecast',
          expectedAt: '2026-03-03'
        }
      ]);
    });
  });

  it('counts from today with nothing accumulated on the count-from day', () => {
    const window = assess(
      PestEmergenceViewMother.startingAt(20, FROM_MARCH),
      weatherOn('2026-03-01').build()
    );

    expect(window).toMatchObject({ started: true, accumulatedDegreeDays: 0 });
    expect(thresholdsOf(window)[0]).toMatchObject({
      expectedAt: '2026-03-02'
    });
  });

  it('marks an approximate threshold and only that one', () => {
    const window = assess(
      PestEmergenceViewMother.withThresholds(
        [
          { point: 'start', degreeDays: 100 },
          { point: 'peak', degreeDays: 200, approximate: true }
        ],
        FROM_MARCH
      )
    );

    expect(firstFlightOf(window).map(({ approximate }) => approximate)).toEqual(
      [false, true]
    );
  });

  it('counts a southern site from six months later and marks it approximate', () => {
    const southern = weatherOn('2026-07-10')
      .withConstantPast('2026-07-01', '2026-07-09', TEN_A_DAY)
      .build();

    const window = assess(
      PestEmergenceViewMother.startingAt(30),
      southern,
      'south'
    );

    expect(window.countFrom.toString()).toBe('2026-07-01');
    expect(window.approximate).toBe(true);
    expect(window.accumulatedDegreeDays).toBe(90);
  });

  describe('with missing data', () => {
    const recordedFrom = (from: string): SiteWeather =>
      weatherOn(TODAY).withConstantPast(from, '2026-03-09', TEN_A_DAY).build();
    const reachedAndPending = PestEmergenceViewMother.withThresholds(
      PestEmergenceViewMother.thresholdsAt(10, 100, 150),
      FROM_MARCH
    );

    it('still gives dates with seven days without weather', () => {
      const window = assess(reachedAndPending, recordedFrom('2026-03-08'));

      expect(window.daysWithoutWeather).toBe(7);
      expect(thresholdsOf(window).map(({ kind }) => kind)).toEqual([
        undefined,
        'forecast',
        'forecast'
      ]);
    });

    it('gives no date to a pending threshold from the eighth day without weather', () => {
      const window = assess(reachedAndPending, recordedFrom('2026-03-09'));
      const noDate = {
        state: 'expected',
        kind: 'unavailable',
        reason: 'weatherHistoryIncomplete'
      };

      expect(window.daysWithoutWeather).toBe(8);
      expect(thresholdsOf(window)).toEqual([
        { point: 'start', state: 'reached', reachedAt: '2026-03-09' },
        { point: 'peak', ...noDate },
        { point: 'end', ...noDate }
      ]);
    });

    it('counts no day without weather before the count starts', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(100, FROM_MARCH),
        weatherOn('2026-02-10').build()
      );

      expect(window.daysWithoutWeather).toBe(0);
    });

    const withoutForecast = SiteWeatherMother.on(TODAY).withConstantPast(
      '2026-03-01',
      '2026-03-09',
      TEN_A_DAY
    );

    it('projects from today with typical temperatures without a forecast', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(120, FROM_MARCH),
        withoutForecast.withTypical(TEN_A_DAY).build()
      );

      expect(thresholdsOf(window)[0]).toMatchObject({
        kind: 'typicalRange',
        earliestAt: '2026-03-12',
        latestAt: '2026-03-13'
      });
    });

    it('says when the typical temperatures are not available', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(500, FROM_MARCH),
        withoutForecast.withForecast(TEN_A_DAY).build()
      );

      expect(thresholdsOf(window)[0]).toMatchObject({
        kind: 'unavailable',
        reason: 'typicalTemperaturesUnavailable'
      });
    });

    const coolTypical = withoutForecast.withTypical(temperatures(4, 8)).build();

    it('says when not even the warmer run gets there within a year', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(1_090, FROM_MARCH),
        coolTypical
      );

      expect(thresholdsOf(window)[0]).toMatchObject({
        kind: 'unavailable',
        reason: 'notReachedWithinYear'
      });
    });

    it('leaves the latest end open at the season end when only the cooler run misses', () => {
      const window = assess(
        PestEmergenceViewMother.startingAt(590, FROM_MARCH),
        coolTypical
      );

      expect(thresholdsOf(window)[0]).toMatchObject({
        kind: 'typicalRange',
        earliestAt: '2026-09-25',
        latestAfter: '2026-12-31'
      });
    });

    it('does not project a threshold into the next season', () => {
      const weather = SiteWeatherMother.on('2026-12-30')
        .withTypical((date) =>
          date.month === 1 ? TEN_A_DAY : temperatures(-10, -10)
        )
        .build();

      const window = assess(
        PestEmergenceViewMother.startingAt(30, {
          countFrom: { month: 12, day: 30 }
        }),
        weather
      );

      expect(thresholdsOf(window)[0]).toMatchObject({
        kind: 'unavailable',
        reason: 'notReachedWithinYear'
      });
    });
  });

  describe('across seasons', () => {
    const wholeYear = (today: string): SiteWeather =>
      weatherOn(today)
        .withConstantPast('2026-01-01', '2026-12-31', TEN_A_DAY)
        .build();
    const pest = PestEmergenceViewMother.withThresholds(
      PestEmergenceViewMother.thresholdsAt(30, 100, 200)
    );

    it('keeps every reached day until the season ends', () => {
      const window = assess(pest, wholeYear('2026-12-31'));

      expect(thresholdsOf(window).map(({ reachedAt }) => reachedAt)).toEqual([
        '2026-01-03',
        '2026-01-10',
        '2026-01-20'
      ]);
    });

    it('starts counting again in the next season', () => {
      const window = assess(pest, wholeYear('2027-01-01'));

      expect(window.countFrom.toString()).toBe('2027-01-01');
      expect(window.accumulatedDegreeDays).toBe(0);
      expect(firstFlightOf(window).map(({ state }) => state)).toEqual([
        'expected',
        'expected',
        'expected'
      ]);
    });
  });

  describe('a model with three flights', () => {
    const threeFlights = PestEmergenceViewMother.withFlights(
      [
        { thresholds: PestEmergenceViewMother.thresholdsAt(10, 20, 30) },
        { thresholds: PestEmergenceViewMother.thresholdsAt(50, 80, 150) },
        {
          thresholds: [
            { point: 'start', degreeDays: 350 },
            { point: 'end', degreeDays: 400 }
          ]
        }
      ],
      FROM_MARCH
    );

    it('numbers the flights in model order and gives each its state', () => {
      const window = assess(threeFlights);

      expect(
        window.flights.map(({ generation, state }) => ({ generation, state }))
      ).toEqual([
        { generation: 1, state: 'over' },
        { generation: 2, state: 'underway' },
        { generation: 3, state: 'expected' }
      ]);
    });

    it('counts every flight from the same day and the same accumulated degree days', () => {
      const window = assess(threeFlights);

      expect(
        window.flights.map(({ thresholds }) => thresholds.map(earliestDayOf))
      ).toEqual([
        ['2026-03-01', '2026-03-02', '2026-03-03'],
        ['2026-03-05', '2026-03-08', '2026-03-15'],
        ['2026-04-03', '2026-04-08']
      ]);
    });
  });
});
