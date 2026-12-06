import {
  type EmergenceFlightState,
  emergenceFlightStates,
  type EmergenceThresholdOutlook
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  date,
  expected,
  forecastOn,
  reached
} from '../outlook/attention/EmergenceWindowMother.js';

type Flight = EmergenceThresholdOutlook[];

const statesOn = (
  today: string,
  ...flights: Flight[]
): EmergenceFlightState[] =>
  emergenceFlightStates(flights, date(today)).map(({ state }) => state);

const notStarted = (): Flight => [
  expected('start', forecastOn('2026-06-20')),
  expected('end', forecastOn('2026-06-30'))
];

describe('emergenceFlightStates', () => {
  it('numbers the flights from one in model order and keeps their thresholds', () => {
    const first: Flight = [reached('start', '2026-05-01')];
    const second = notStarted();

    expect(emergenceFlightStates([first, second], date('2026-05-03'))).toEqual([
      { generation: 1, state: 'underway', thresholds: first },
      { generation: 2, state: 'expected', thresholds: second }
    ]);
  });

  describe('a single flight', () => {
    it('is expected while its start is projected', () => {
      expect(statesOn('2026-06-10', notStarted())).toEqual(['expected']);
    });

    it('is expected while the date of its start is unknown', () => {
      expect(
        statesOn('2026-06-10', [
          expected('start', {
            kind: 'unavailable',
            reason: 'weatherHistoryIncomplete'
          }),
          expected('end', {
            kind: 'unavailable',
            reason: 'weatherHistoryIncomplete'
          })
        ])
      ).toEqual(['expected']);
    });

    it('is under way from its start until its end is reached', () => {
      expect(
        statesOn('2026-06-10', [
          reached('start', '2026-06-01'),
          expected('end', forecastOn('2026-06-15'))
        ])
      ).toEqual(['underway']);
    });

    it('is under way even with its peak reached', () => {
      expect(
        statesOn('2026-06-10', [
          reached('start', '2026-06-01'),
          reached('peak', '2026-06-05'),
          expected('end', forecastOn('2026-06-15'))
        ])
      ).toEqual(['underway']);
    });

    it.each([
      ['the day after its end', '2026-06-09'],
      ['the day its end is reached', '2026-06-10']
    ])('is over %s', (_case, endReachedAt) => {
      expect(
        statesOn('2026-06-10', [
          reached('start', '2026-06-01'),
          reached('end', endReachedAt)
        ])
      ).toEqual(['over']);
    });

    it('is over on its start day when its end is reached that day', () => {
      expect(
        statesOn('2026-06-10', [
          reached('start', '2026-06-10'),
          reached('end', '2026-06-10')
        ])
      ).toEqual(['over']);
    });
  });

  describe('a stored last flight without an end', () => {
    const startedOn = (day: string): Flight => [reached('start', day)];

    it.each([
      {
        state: 'underway',
        elapsed: 'on its start day',
        startDay: '2026-06-10'
      },
      {
        state: 'underway',
        elapsed: 'six days after its start',
        startDay: '2026-06-04'
      },
      {
        state: 'over',
        elapsed: 'seven days after its start',
        startDay: '2026-06-03'
      }
    ])('is $state $elapsed', ({ startDay, state }) => {
      expect(statesOn('2026-06-10', startedOn(startDay))).toEqual([state]);
    });
  });

  describe('a flight whose closing threshold is never reached', () => {
    const startedOn = (day: string): Flight => [
      reached('start', day),
      expected('end', { kind: 'unavailable', reason: 'notReachedWithinYear' })
    ];

    it.each([
      { state: 'underway', elapsed: '69 days', startDay: '2026-08-02' },
      { state: 'over', elapsed: '70 days', startDay: '2026-08-01' }
    ])('is $state $elapsed after its start', ({ startDay, state }) => {
      expect(statesOn('2026-10-10', startedOn(startDay))).toEqual([state]);
    });

    it('is over 70 days after its start while the next flight is still to come', () => {
      expect(
        statesOn(
          '2026-10-10',
          [reached('start', '2026-08-01')],
          [
            expected('start', {
              kind: 'unavailable',
              reason: 'notReachedWithinYear'
            }),
            expected('end', {
              kind: 'unavailable',
              reason: 'notReachedWithinYear'
            })
          ]
        )
      ).toEqual(['over', 'expected']);
    });
  });

  describe('several flights', () => {
    it('closes a flight without an end once the next flight starts', () => {
      expect(
        statesOn(
          '2026-07-10',
          [reached('start', '2026-06-01')],
          [
            reached('start', '2026-07-05'),
            expected('end', forecastOn('2026-07-20'))
          ]
        )
      ).toEqual(['over', 'underway']);
    });

    it('keeps a flight without an end under way until the next flight starts', () => {
      expect(
        statesOn('2026-05-20', [reached('start', '2026-05-01')], notStarted())
      ).toEqual(['underway', 'expected']);
    });

    it('closes the first flight on the day its end is the second start', () => {
      expect(
        statesOn(
          '2026-07-05',
          [reached('start', '2026-05-01'), reached('end', '2026-07-05')],
          [
            reached('start', '2026-07-05'),
            expected('end', forecastOn('2026-07-20'))
          ]
        )
      ).toEqual(['over', 'underway']);
    });

    it('keeps two overlapping flights under way together', () => {
      expect(
        statesOn(
          '2026-07-10',
          [
            reached('start', '2026-06-01'),
            expected('end', forecastOn('2026-07-15'))
          ],
          [
            reached('start', '2026-07-05'),
            expected('end', forecastOn('2026-07-30'))
          ]
        )
      ).toEqual(['underway', 'underway']);
    });

    it('tells the flights already over from the one still to come', () => {
      expect(
        statesOn(
          '2026-07-10',
          [reached('start', '2026-04-01'), reached('end', '2026-04-30')],
          [reached('start', '2026-06-01'), reached('end', '2026-06-30')],
          [
            expected('start', forecastOn('2026-07-20')),
            expected('end', forecastOn('2026-08-10'))
          ]
        )
      ).toEqual(['over', 'over', 'expected']);
    });
  });
});
