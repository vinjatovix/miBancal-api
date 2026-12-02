import type { EmergenceProjection } from '../../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  type Attention,
  emergenceAttention
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/outlook/index.js';
import {
  date,
  EmergenceWindowMother,
  expected,
  forecastOn,
  reached
} from './EmergenceWindowMother.js';

const TODAY = date('2026-05-10');
const typicalRange = { kind: 'typicalRange' as const };

describe('emergence attention', () => {
  describe('before first adults', () => {
    it.each<[string, EmergenceProjection, Attention]>([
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
    ])('is %s → %s', (_case, projection, attention) => {
      expect(
        emergenceAttention(
          EmergenceWindowMother.with(
            expected('start', projection),
            expected('end', forecastOn('2026-05-20'))
          ),
          TODAY
        )
      ).toBe(attention);
    });

    it('is soon for a window not started yet whose first adults are on a forecast day', () => {
      const window = {
        ...EmergenceWindowMother.with(
          expected('start', forecastOn('2026-05-14'))
        ),
        countFrom: date('2026-05-12'),
        started: false
      };

      expect(emergenceAttention(window, TODAY)).toBe('soon');
    });
  });

  describe('after first adults', () => {
    it('is now while the end threshold is expected', () => {
      expect(
        emergenceAttention(
          EmergenceWindowMother.with(
            reached('start', '2026-04-01'),
            expected('end', forecastOn('2026-05-20'))
          ),
          TODAY
        )
      ).toBe('now');
    });

    it('is none once the end threshold is reached', () => {
      expect(
        emergenceAttention(
          EmergenceWindowMother.with(
            reached('start', '2026-04-01'),
            reached('end', '2026-05-01')
          ),
          TODAY
        )
      ).toBe('none');
    });

    it.each<[string, string, Attention]>([
      ['the day they are reached', '2026-05-10', 'now'],
      ['seven days after', '2026-05-03', 'now'],
      ['eight days after', '2026-05-02', 'watch']
    ])(
      'without an end threshold, is %s → %s',
      (_case, reachedAt, attention) => {
        expect(
          emergenceAttention(
            EmergenceWindowMother.with(reached('start', reachedAt)),
            TODAY
          )
        ).toBe(attention);
      }
    );

    it('ignores a reached peak when there is no end threshold', () => {
      expect(
        emergenceAttention(
          EmergenceWindowMother.with(
            reached('start', '2026-04-01'),
            reached('peak', '2026-05-09')
          ),
          TODAY
        )
      ).toBe('watch');
    });

    it('finds the thresholds by point, not by position', () => {
      expect(
        emergenceAttention(
          EmergenceWindowMother.with(
            expected('end', forecastOn('2026-05-20')),
            reached('start', '2026-04-01')
          ),
          TODAY
        )
      ).toBe('now');
    });
  });
});
