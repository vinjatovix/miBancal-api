import type { Hemisphere } from '../../../Locations/domain/entities/types/Hemisphere.js';
import {
  oneDecimal,
  projectionToPrimitives,
  type SiteWeather
} from '../../../shared/domain/degreeDays/index.js';
import { assessEmergenceWindow } from './assessEmergenceWindow.js';
import type {
  AnomalyOutlook,
  AnomalyOutlookPrimitives,
  AvailableAnomalyOutlook,
  EmergenceProjection,
  EmergenceProjectionPrimitives,
  EmergenceThresholdOutlook,
  EmergenceThresholdOutlookPrimitives,
  EmergenceWindow,
  EmergenceWindowPrimitives,
  PestEmergenceView
} from './types/index.js';

export type AnomalyOutlookInput = {
  readonly hemisphere: Hemisphere;
  readonly weather: SiteWeather;
  readonly pests: readonly PestEmergenceView[];
};

export const assessAnomalyOutlook = ({
  hemisphere,
  weather,
  pests
}: AnomalyOutlookInput): AvailableAnomalyOutlook => ({
  status: 'available',
  asOf: weather.today,
  hemisphere,
  emergenceWindows: pests.map((pest) =>
    assessEmergenceWindow({ pest, weather, hemisphere })
  )
});

const emergenceProjectionToPrimitives = (
  projection: EmergenceProjection
): EmergenceProjectionPrimitives => {
  switch (projection.kind) {
    case 'unavailable':
      return { kind: 'unavailable', reason: projection.reason };
    case 'forecast':
    case 'typicalRange':
      return projectionToPrimitives(projection);
  }
};

const thresholdToPrimitives = (
  threshold: EmergenceThresholdOutlook
): EmergenceThresholdOutlookPrimitives => {
  const base = {
    point: threshold.point,
    degreeDays: oneDecimal(threshold.degreeDays),
    approximate: threshold.approximate
  };

  switch (threshold.state) {
    case 'reached':
      return {
        ...base,
        state: 'reached',
        reachedAt: threshold.reachedAt.toString()
      };
    case 'expected':
      return {
        ...base,
        state: 'expected',
        projection: emergenceProjectionToPrimitives(threshold.projection)
      };
  }
};

const windowToPrimitives = (
  window: EmergenceWindow
): EmergenceWindowPrimitives => ({
  slug: window.slug,
  name: window.name,
  ...(window.scientificName !== undefined && {
    scientificName: window.scientificName
  }),
  countFrom: window.countFrom.toString(),
  started: window.started,
  accumulatedDegreeDays: oneDecimal(window.accumulatedDegreeDays),
  daysWithoutWeather: window.daysWithoutWeather,
  approximate: window.approximate,
  thresholds: window.thresholds.map(thresholdToPrimitives)
});

export const anomalyOutlookToPrimitives = (
  outlook: AnomalyOutlook
): AnomalyOutlookPrimitives =>
  outlook.status === 'unavailable'
    ? { status: 'unavailable', reason: outlook.reason }
    : {
        status: 'available',
        asOf: outlook.asOf.toString(),
        hemisphere: outlook.hemisphere,
        emergenceWindows: outlook.emergenceWindows.map(windowToPrimitives)
      };
