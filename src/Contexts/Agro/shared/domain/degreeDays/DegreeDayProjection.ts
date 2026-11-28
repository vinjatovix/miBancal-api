import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';

export const ProjectionUnavailableReason = {
  typicalTemperaturesUnavailable: 'typicalTemperaturesUnavailable',
  notReachedWithinYear: 'notReachedWithinYear'
} as const;

export type ProjectionUnavailableReason =
  (typeof ProjectionUnavailableReason)[keyof typeof ProjectionUnavailableReason];

export type ForecastProjection = {
  readonly kind: 'forecast';
  readonly expectedAt: CalendarDate;
};

export type TypicalRangeProjection =
  | {
      readonly kind: 'typicalRange';
      readonly earliestAt: CalendarDate;
      readonly latestAt: CalendarDate;
    }
  | {
      readonly kind: 'typicalRange';
      readonly earliestAt: CalendarDate;
      readonly latestAfter: CalendarDate;
    };

export type UnavailableProjection = {
  readonly kind: 'unavailable';
  readonly reason: ProjectionUnavailableReason;
};

export type DegreeDayProjection =
  ForecastProjection | TypicalRangeProjection | UnavailableProjection;
