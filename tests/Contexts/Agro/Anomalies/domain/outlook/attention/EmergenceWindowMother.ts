import type {
  EmergenceFlightState,
  EmergenceProjection,
  EmergenceThresholdOutlook,
  EmergenceWindow
} from '../../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { CalendarDate } from '../../../../../../../src/shared/domain/value-objects/index.js';

export const date = (value: string): CalendarDate =>
  CalendarDate.parse(value, 'date');

type Point = EmergenceThresholdOutlook['point'];

export const reached = (
  point: Point,
  reachedAt: string
): EmergenceThresholdOutlook => ({
  point,
  degreeDays: 100,
  approximate: false,
  state: 'reached',
  reachedAt: date(reachedAt)
});

export const expected = (
  point: Point,
  projection: EmergenceProjection
): EmergenceThresholdOutlook => ({
  point,
  degreeDays: 500,
  approximate: false,
  state: 'expected',
  projection
});

export const forecastOn = (day: string): EmergenceProjection => ({
  kind: 'forecast',
  expectedAt: date(day)
});

export type FlightSketch = {
  readonly state: EmergenceFlightState;
  readonly thresholds: readonly EmergenceThresholdOutlook[];
};

export const flight = (
  state: EmergenceFlightState,
  ...thresholds: EmergenceThresholdOutlook[]
): FlightSketch => ({ state, thresholds });

export const EmergenceWindowMother = {
  withFlights: (...flights: FlightSketch[]): EmergenceWindow => ({
    slug: 'mosca-de-la-zanahoria',
    name: 'Mosca de la zanahoria',
    countFrom: date('2026-03-01'),
    started: true,
    accumulatedDegreeDays: 120,
    daysWithoutWeather: 0,
    approximate: false,
    flights: flights.map((sketch, index) => ({
      generation: index + 1,
      ...sketch
    }))
  })
};
