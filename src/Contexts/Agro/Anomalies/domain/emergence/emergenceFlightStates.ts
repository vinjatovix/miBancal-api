import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import { PAST_DAYS_SHOWN } from '../favourableConditions/index.js';
import type {
  EmergenceFlightOutlook,
  EmergenceFlightState,
  EmergencePoint,
  EmergenceThresholdOutlook
} from './types/index.js';

type FlightThresholdOutlooks = readonly EmergenceThresholdOutlook[];

// The longest adult flight in the curated sources (codling moth's first,
// mid-April to late June). Where the season cools before a flight's end or the
// next start is reached, the degree days never arrive and the flight would
// otherwise stay under way into winter.
const FLIGHT_DAYS_MAX = 70;

const hasPoint = (
  thresholds: FlightThresholdOutlooks,
  point: EmergencePoint
): boolean => thresholds.some((threshold) => threshold.point === point);

const reachedAtOf = (
  thresholds: FlightThresholdOutlooks,
  point: EmergencePoint
): CalendarDate | undefined => {
  const threshold = thresholds.find((outlook) => outlook.point === point);
  return threshold?.state === 'reached' ? threshold.reachedAt : undefined;
};

const closingDayReachedOf = (
  thresholds: FlightThresholdOutlooks,
  next: FlightThresholdOutlooks | undefined,
  startedAt: CalendarDate
): CalendarDate | undefined => {
  if (hasPoint(thresholds, 'end')) return reachedAtOf(thresholds, 'end');
  return next === undefined
    ? startedAt.addDays(PAST_DAYS_SHOWN)
    : reachedAtOf(next, 'start');
};

const closingDayOf = (
  thresholds: FlightThresholdOutlooks,
  next: FlightThresholdOutlooks | undefined,
  startedAt: CalendarDate
): CalendarDate =>
  closingDayReachedOf(thresholds, next, startedAt) ??
  startedAt.addDays(FLIGHT_DAYS_MAX);

const stateOf = (
  thresholds: FlightThresholdOutlooks,
  next: FlightThresholdOutlooks | undefined,
  today: CalendarDate
): EmergenceFlightState => {
  const startedAt = reachedAtOf(thresholds, 'start');
  if (startedAt === undefined) return 'expected';
  return today.isBefore(closingDayOf(thresholds, next, startedAt))
    ? 'underway'
    : 'over';
};

export const emergenceFlightStates = (
  thresholdsByFlight: readonly FlightThresholdOutlooks[],
  today: CalendarDate
): EmergenceFlightOutlook[] =>
  thresholdsByFlight.map((thresholds, index) => ({
    generation: index + 1,
    state: stateOf(thresholds, thresholdsByFlight[index + 1], today),
    thresholds
  }));
