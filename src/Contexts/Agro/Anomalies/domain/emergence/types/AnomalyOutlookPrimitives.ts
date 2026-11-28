import type { Hemisphere } from '../../../../Locations/domain/entities/types/Hemisphere.js';
import type { DegreeDayProjectionPrimitives } from '../../../../shared/domain/degreeDays/index.js';
import type { UnavailableAnomalyOutlook } from './AnomalyOutlook.js';
import type { EmergencePoint } from './EmergencePoint.js';

export type EmergenceProjectionPrimitives =
  | DegreeDayProjectionPrimitives
  | { kind: 'unavailable'; reason: 'weatherHistoryIncomplete' };

type EmergenceThresholdBasePrimitives = {
  point: EmergencePoint;
  degreeDays: number;
  approximate: boolean;
};

export type EmergenceThresholdOutlookPrimitives =
  | (EmergenceThresholdBasePrimitives & {
      state: 'reached';
      reachedAt: string;
    })
  | (EmergenceThresholdBasePrimitives & {
      state: 'expected';
      projection: EmergenceProjectionPrimitives;
    });

export type EmergenceWindowPrimitives = {
  slug: string;
  name: string;
  scientificName?: string;
  countFrom: string;
  started: boolean;
  accumulatedDegreeDays: number;
  daysWithoutWeather: number;
  approximate: boolean;
  thresholds: EmergenceThresholdOutlookPrimitives[];
};

export type AnomalyOutlookPrimitives =
  | UnavailableAnomalyOutlook
  | {
      status: 'available';
      asOf: string;
      hemisphere: Hemisphere;
      emergenceWindows: EmergenceWindowPrimitives[];
    };
