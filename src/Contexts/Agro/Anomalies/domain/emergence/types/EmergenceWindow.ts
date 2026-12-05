import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { DegreeDayProjection } from '../../../../shared/domain/degreeDays/index.js';
import type { EmergencePoint } from './EmergencePoint.js';

export type EmergenceProjection =
  | DegreeDayProjection
  | {
      readonly kind: 'unavailable';
      readonly reason: 'weatherHistoryIncomplete';
    };

type EmergenceThresholdBase = {
  readonly point: EmergencePoint;
  readonly degreeDays: number;
  readonly approximate: boolean;
};

export type EmergenceThresholdOutlook =
  | (EmergenceThresholdBase & {
      readonly state: 'reached';
      readonly reachedAt: CalendarDate;
    })
  | (EmergenceThresholdBase & {
      readonly state: 'expected';
      readonly projection: EmergenceProjection;
    });

export type EmergenceWindow = {
  readonly slug: string;
  readonly name: string;
  readonly scientificName?: string;
  readonly countFrom: CalendarDate;
  readonly started: boolean;
  readonly accumulatedDegreeDays: number;
  readonly daysWithoutWeather: number;
  readonly approximate: boolean;
  readonly thresholds: readonly EmergenceThresholdOutlook[];
};
