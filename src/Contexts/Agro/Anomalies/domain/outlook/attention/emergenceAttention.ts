import type {
  EmergenceFlightOutlook,
  EmergenceProjection,
  EmergenceWindow
} from '../../emergence/index.js';
import type { Attention } from './Attention.js';

const unavailableAttention = (
  reason: Extract<EmergenceProjection, { kind: 'unavailable' }>['reason']
): Attention => {
  switch (reason) {
    case 'weatherHistoryIncomplete':
    case 'typicalTemperaturesUnavailable':
      return 'watch';
    case 'notReachedWithinYear':
      return 'none';
  }
};

const expectedStartAttention = (projection: EmergenceProjection): Attention => {
  switch (projection.kind) {
    case 'forecast':
      return 'soon';
    case 'typicalRange':
      return 'watch';
    case 'unavailable':
      return unavailableAttention(projection.reason);
  }
};

const firstExpectedFlight = (
  flights: readonly EmergenceFlightOutlook[]
): EmergenceFlightOutlook | undefined =>
  flights.find(({ state }) => state === 'expected');

const expectedFlightAttention = ({
  thresholds
}: EmergenceFlightOutlook): Attention => {
  const start = thresholds.find(({ point }) => point === 'start');
  return start?.state === 'expected'
    ? expectedStartAttention(start.projection)
    : 'none';
};

export const emergenceAttention = ({ flights }: EmergenceWindow): Attention => {
  if (flights.some(({ state }) => state === 'underway')) return 'now';
  const next = firstExpectedFlight(flights);
  return next === undefined ? 'none' : expectedFlightAttention(next);
};
