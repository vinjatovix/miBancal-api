import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { ProjectionUnavailableReason } from './ThermalCodes.js';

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

export type MilestoneProjection =
  ForecastProjection | TypicalRangeProjection | UnavailableProjection;
