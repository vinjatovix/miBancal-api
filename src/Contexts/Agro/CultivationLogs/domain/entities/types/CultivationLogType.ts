/** The work that a person can write down. */
export const REPORTABLE_LOG_TYPES = [
  'watering',
  'fertilization',
  'pruning',
  'harvest',
  'treatment',
  'transplant',
  'recovery',
  'weeding',
  'mulching',
  'staking',
  'soilPreparation'
] as const;

export type ReportableLogType = (typeof REPORTABLE_LOG_TYPES)[number];

/** The application writes it from another action, and it names a set of crops. */
export const AUTOMATIC_CROP_SET_LOG_TYPES = [
  'thinning',
  'prickingOut',
  'sowing'
] as const;

export type AutomaticCropSetLogType =
  (typeof AUTOMATIC_CROP_SET_LOG_TYPES)[number];

export const CULTIVATION_LOG_TYPES = [
  ...REPORTABLE_LOG_TYPES,
  'handover',
  ...AUTOMATIC_CROP_SET_LOG_TYPES
] as const;

export type CultivationLogType = (typeof CULTIVATION_LOG_TYPES)[number];

export const isAutomaticCropSetType = (
  type: CultivationLogType
): type is AutomaticCropSetLogType =>
  (AUTOMATIC_CROP_SET_LOG_TYPES as readonly CultivationLogType[]).includes(
    type
  );
