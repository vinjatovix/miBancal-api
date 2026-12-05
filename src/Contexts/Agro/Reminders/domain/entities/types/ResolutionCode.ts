import type { ReminderStatus } from './ReminderStatus.js';

export const COMPLETION_CODES = ['actionLogged'] as const;

export const DISMISSAL_CODES = [
  'anomalyRecovered',
  'instanceRemoved',
  'bedRemoved',
  'bedEmptied',
  'riskSubsided'
] as const;

export const RESOLUTION_CODES = [
  ...COMPLETION_CODES,
  ...DISMISSAL_CODES
] as const;

export type CompletionCode = (typeof COMPLETION_CODES)[number];

export type DismissalCode = (typeof DISMISSAL_CODES)[number];

export type ResolutionCode = (typeof RESOLUTION_CODES)[number];

const CODES_BY_STATUS: Record<ReminderStatus, readonly ResolutionCode[]> = {
  pending: [],
  completed: COMPLETION_CODES,
  dismissed: DISMISSAL_CODES
};

export const fitsStatus = (
  code: ResolutionCode,
  status: ReminderStatus
): boolean => CODES_BY_STATUS[status].includes(code);
