import { EmergenceFlight } from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PestEmergenceMother } from './PestEmergenceMother.js';

const { startAt, peakAt, endAt } = PestEmergenceMother;

describe('EmergenceFlight', () => {
  it('gives the degree days of its start', () => {
    expect(
      EmergenceFlight.fromPrimitives(PestEmergenceMother.closedFlight(), 0)
        .startDegreeDays
    ).toBe(260);
  });

  it.each([
    ['with an end', [startAt(100), endAt(200)], true],
    ['with only a peak after its start', [startAt(100), peakAt(150)], false],
    ['with only a start', [startAt(100)], false]
  ])('tells whether a flight %s has an end', (_case, thresholds, hasEnd) => {
    expect(EmergenceFlight.fromPrimitives({ thresholds }, 0).hasEnd).toBe(
      hasEnd
    );
  });

  it('returns its thresholds unchanged, with no false approximate mark', () => {
    const flight = EmergenceFlight.fromPrimitives(
      { thresholds: [{ ...startAt(100), approximate: false }, endAt(200)] },
      0
    );

    expect(flight.toPrimitives()).toStrictEqual({
      thresholds: [startAt(100), endAt(200)]
    });
  });

  it.each([
    ['no threshold', [], 'emergence.flights.2.thresholds'],
    [
      'a first point other than start',
      [peakAt(100)],
      'emergence.flights.2.thresholds.0.point'
    ],
    [
      'a point out of order',
      [startAt(100), endAt(200), peakAt(300)],
      'emergence.flights.2.thresholds.2.point'
    ],
    [
      'degree days not increasing',
      [startAt(100), endAt(100)],
      'emergence.flights.2.thresholds.1.degreeDays'
    ],
    [
      'non-positive degree days',
      [startAt(0)],
      'emergence.flights.2.thresholds.0.degreeDays'
    ]
  ])('names its own field when refusing %s', (_case, thresholds, path) => {
    expect(
      Object.keys(
        invalidArgumentErrorsOf(() =>
          EmergenceFlight.fromPrimitives({ thresholds }, 2)
        )
      )
    ).toEqual([path]);
  });
});
