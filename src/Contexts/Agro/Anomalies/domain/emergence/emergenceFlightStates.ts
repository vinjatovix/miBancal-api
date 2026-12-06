import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import { PAST_DAYS_SHOWN } from '../favourableConditions/index.js';
import type {
  EmergenceFlightOutlook,
  EmergenceFlightState,
  EmergencePoint,
  EmergenceThresholdOutlook
} from './types/index.js';

type FlightThresholdOutlooks = readonly EmergenceThresholdOutlook[];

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

const closingDayOf = (
  thresholds: FlightThresholdOutlooks,
  next: FlightThresholdOutlooks | undefined,
  startedAt: CalendarDate
): CalendarDate | undefined => {
  if (hasPoint(thresholds, 'end')) return reachedAtOf(thresholds, 'end');
  return next === undefined
    ? startedAt.addDays(PAST_DAYS_SHOWN)
    : reachedAtOf(next, 'start');
};

const stateOf = (
  thresholds: FlightThresholdOutlooks,
  next: FlightThresholdOutlooks | undefined,
  today: CalendarDate
): EmergenceFlightState => {
  const startedAt = reachedAtOf(thresholds, 'start');
  if (startedAt === undefined) return 'expected';
  const closingDay = closingDayOf(thresholds, next, startedAt);
  return closingDay !== undefined && !today.isBefore(closingDay)
    ? 'over'
    : 'underway';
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
