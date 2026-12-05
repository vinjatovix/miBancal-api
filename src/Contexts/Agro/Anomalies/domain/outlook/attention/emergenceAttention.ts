import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type {
  EmergenceProjection,
  EmergenceThresholdOutlook,
  EmergenceWindow
} from '../../emergence/index.js';
import { PAST_DAYS_SHOWN } from '../../favourableConditions/index.js';
import type { Attention } from './Attention.js';

type ReachedThreshold = Extract<
  EmergenceThresholdOutlook,
  { state: 'reached' }
>;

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

const isRecent = (reachedAt: CalendarDate, today: CalendarDate): boolean =>
  !reachedAt.addDays(PAST_DAYS_SHOWN).isBefore(today);

const reachedStartAttention = (
  start: ReachedThreshold,
  end: EmergenceThresholdOutlook | undefined,
  today: CalendarDate
): Attention => {
  if (end !== undefined) return end.state === 'reached' ? 'none' : 'now';

  return isRecent(start.reachedAt, today) ? 'now' : 'watch';
};

export const emergenceAttention = (
  window: EmergenceWindow,
  today: CalendarDate
): Attention => {
  const start = window.thresholds.find(({ point }) => point === 'start');
  const end = window.thresholds.find(({ point }) => point === 'end');

  if (start === undefined) return 'none';

  return start.state === 'reached'
    ? reachedStartAttention(start, end, today)
    : expectedStartAttention(start.projection);
};
