import type { EmergenceProjection } from '../../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  type Attention,
  emergenceAttention
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import {
  date,
  EmergenceWindowMother,
  expected,
  flight,
  type FlightSketch,
  forecastOn,
  reached
} from './EmergenceWindowMother.js';

const typicalRange = { kind: 'typicalRange' as const };

const attentionOf = (...flights: FlightSketch[]): Attention =>
  emergenceAttention(EmergenceWindowMother.withFlights(...flights));

const expectedFlight = (projection: EmergenceProjection): FlightSketch =>
  flight(
    'expected',
    expected('start', projection),
    expected('end', forecastOn('2026-05-20'))
  );

const overFlight = (): FlightSketch =>
  flight('over', reached('start', '2026-04-01'), reached('end', '2026-04-20'));

const underwayFlight = (): FlightSketch =>
  flight(
    'underway',
    reached('start', '2026-05-01'),
    expected('end', forecastOn('2026-05-20'))
  );

const expectedStartCases: [string, EmergenceProjection, Attention][] = [
  ['a forecast day', forecastOn('2026-05-14'), 'soon'],
  [
    'a typical range with a latest day',
    {
      ...typicalRange,
      earliestAt: date('2026-06-01'),
      latestAt: date('2026-06-10')
    },
    'watch'
  ],
  [
    'a typical range open at its end',
    {
      ...typicalRange,
      earliestAt: date('2026-06-01'),
      latestAfter: date('2026-06-10')
    },
    'watch'
  ],
  [
    'an incomplete weather history',
    { kind: 'unavailable', reason: 'weatherHistoryIncomplete' },
    'watch'
  ],
  [
    'no typical temperatures',
    { kind: 'unavailable', reason: 'typicalTemperaturesUnavailable' },
    'watch'
  ],
  [
    'no date within a year',
    { kind: 'unavailable', reason: 'notReachedWithinYear' },
    'none'
  ]
];

describe('emergence attention', () => {
  describe('before the first flight', () => {
    it.each(expectedStartCases)(
      'with first adults on %s is %s',
      (_case, projection, attention) => {
        expect(attentionOf(expectedFlight(projection))).toBe(attention);
      }
    );

    it('is soon for a window not started yet whose first adults are on a forecast day', () => {
      const window = {
        ...EmergenceWindowMother.withFlights(
          expectedFlight(forecastOn('2026-05-14'))
        ),
        countFrom: date('2026-05-12'),
        started: false
      };

      expect(emergenceAttention(window)).toBe('soon');
    });
  });

  describe('during a flight', () => {
    it('is now while a flight is under way', () => {
      expect(attentionOf(underwayFlight())).toBe('now');
    });

    it('is now while a flight is under way even with a reached peak', () => {
      expect(
        attentionOf(
          flight(
            'underway',
            reached('start', '2026-04-01'),
            reached('peak', '2026-05-09'),
            expected('end', forecastOn('2026-05-20'))
          )
        )
      ).toBe('now');
    });

    it.each([1, 2, 3, 4, 5])(
      'is now when the only flight under way is flight %d of five',
      (underway) => {
        const flights = [1, 2, 3, 4, 5].map((generation) => {
          if (generation < underway) return overFlight();
          if (generation === underway) return underwayFlight();
          return expectedFlight(forecastOn('2026-05-14'));
        });

        expect(attentionOf(...flights)).toBe('now');
      }
    );
  });

  describe('between flights', () => {
    it.each(expectedStartCases)(
      'with the next first adults on %s is %s',
      (_case, projection, attention) => {
        expect(attentionOf(overFlight(), expectedFlight(projection))).toBe(
          attention
        );
      }
    );

    it('follows the first expected flight, not a later one', () => {
      expect(
        attentionOf(
          overFlight(),
          expectedFlight({
            kind: 'unavailable',
            reason: 'notReachedWithinYear'
          }),
          expectedFlight(forecastOn('2026-05-14'))
        )
      ).toBe('none');
    });
  });

  describe('after the season', () => {
    it('is none once every flight is over', () => {
      expect(attentionOf(overFlight(), overFlight())).toBe('none');
    });

    it('is none once a flight with a reached peak is over', () => {
      expect(
        attentionOf(
          flight(
            'over',
            reached('start', '2026-04-01'),
            reached('peak', '2026-05-09')
          )
        )
      ).toBe('none');
    });
  });
});
