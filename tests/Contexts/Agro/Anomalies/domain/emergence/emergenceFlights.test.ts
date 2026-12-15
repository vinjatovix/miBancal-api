import {
  type EmergenceFlightPrimitives,
  emergenceFlightsOf
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';
import { PestEmergenceMother } from './PestEmergenceMother.js';

const { closedFlight } = PestEmergenceMother;

const flightsStartingAt = (...starts: number[]): EmergenceFlightPrimitives[] =>
  starts.map((start) => closedFlight(start, start + 10, start + 20));

const refusedPaths = (flights: EmergenceFlightPrimitives[]): string[] =>
  Object.keys(invalidArgumentErrorsOf(() => emergenceFlightsOf(flights)));

describe('emergenceFlightsOf', () => {
  it.each([1, 5])('accepts %d flights in season order', (count) => {
    const flights = flightsStartingAt(
      ...Array.from({ length: count }, (_, index) => 100 * (index + 1))
    );

    expect(
      emergenceFlightsOf(flights).map((flight) => flight.toPrimitives())
    ).toStrictEqual(flights);
  });

  it.each([0, 6])('refuses %d flights', (count) => {
    const flights = flightsStartingAt(
      ...Array.from({ length: count }, (_, index) => 100 * (index + 1))
    );

    expect(refusedPaths(flights)).toEqual(['emergence.flights']);
  });

  it.each([
    ['equal to', 100],
    ['lower than', 90]
  ])(
    "refuses a flight whose start is %s the previous flight's start",
    (_case, secondStart) => {
      expect(refusedPaths(flightsStartingAt(100, secondStart))).toEqual([
        'emergence.flights.1.thresholds.0.degreeDays'
      ]);
    }
  );

  it("accepts a flight whose peak and end come after the next flight's start", () => {
    expect(() =>
      emergenceFlightsOf([
        closedFlight(100, 300, 400),
        closedFlight(200, 450, 500)
      ])
    ).not.toThrow();
  });

  it("accepts an end equal to the next flight's start", () => {
    expect(() =>
      emergenceFlightsOf([
        closedFlight(100, 150, 200),
        closedFlight(200, 250, 300)
      ])
    ).not.toThrow();
  });
});
