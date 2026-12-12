import {
  oneDecimal,
  projectionToPrimitives
} from '../../../shared/domain/degreeDays/index.js';
import type {
  EmergenceFlightOutlook,
  EmergenceFlightOutlookPrimitives,
  EmergenceProjection,
  EmergenceProjectionPrimitives,
  EmergenceThresholdOutlook,
  EmergenceThresholdOutlookPrimitives,
  EmergenceWindow,
  EmergenceWindowPrimitives
} from './types/index.js';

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

const flightToPrimitives = ({
  generation,
  state,
  thresholds
}: EmergenceFlightOutlook): EmergenceFlightOutlookPrimitives => ({
  generation,
  state,
  thresholds: thresholds.map(thresholdToPrimitives)
});

export const emergenceWindowToPrimitives = (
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
  flights: window.flights.map(flightToPrimitives)
});
