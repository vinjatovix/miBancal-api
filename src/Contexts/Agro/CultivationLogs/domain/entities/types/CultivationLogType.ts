export const CULTIVATION_LOG_TYPES = [
  'watering',
  'fertilization',
  'pruning',
  'harvest',
  'treatment',
  'transplant',
  'recovery'
] as const;

export type CultivationLogType = (typeof CULTIVATION_LOG_TYPES)[number];
