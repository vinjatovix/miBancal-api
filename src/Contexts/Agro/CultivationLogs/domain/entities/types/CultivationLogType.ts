/** The work that a person can write down. */
export const REPORTABLE_LOG_TYPES = [
  'watering',
  'fertilization',
  'pruning',
  'harvest',
  'treatment',
  'transplant',
  'recovery'
] as const;

export type ReportableLogType = (typeof REPORTABLE_LOG_TYPES)[number];

export const CULTIVATION_LOG_TYPES = [
  ...REPORTABLE_LOG_TYPES,
  'handover'
] as const;

export type CultivationLogType = (typeof CULTIVATION_LOG_TYPES)[number];
