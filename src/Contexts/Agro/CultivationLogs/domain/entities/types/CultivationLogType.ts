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
  'sowing',
  'seedlingPlanting'
] as const;

export type AutomaticCropSetLogType =
  (typeof AUTOMATIC_CROP_SET_LOG_TYPES)[number];

/** They say how a crop began, and follow it when it is corrected. */
export const CROP_START_LOG_TYPES = [
  'sowing',
  'seedlingPlanting'
] as const satisfies readonly AutomaticCropSetLogType[];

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
