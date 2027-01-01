export const REMINDER_TYPES = [
  'watering',
  'fertilization',
  'pruning',
  'treatment',
  'rotation',
  'harvest',
  'transplant',
  'weeding',
  'mulching',
  'staking',
  'soilPreparation',
  'thinning',
  'prickingOut',
  'sowing'
] as const;

export type ReminderType = (typeof REMINDER_TYPES)[number];

export const CROP_DEPENDENT_REMINDER_TYPES = [
  'pruning',
  'treatment',
  'harvest',
  'staking',
  'thinning'
] as const satisfies readonly ReminderType[];

/** The rest are completed by their status, without an entry in the log. */
export const WORK_RECORDING_REMINDER_TYPES = [
  'watering',
  'fertilization',
  'pruning',
  'treatment',
  'harvest',
  'weeding',
  'mulching',
  'staking',
  'soilPreparation'
] as const satisfies readonly ReminderType[];

export type WorkRecordingReminderType =
  (typeof WORK_RECORDING_REMINDER_TYPES)[number];

/** Its crops do not exist yet when it is planned. */
export const isOnlyForWholeBed = (type: ReminderType): boolean =>
  type === 'sowing';

export const isCropDependent = (type: ReminderType): boolean =>
  (CROP_DEPENDENT_REMINDER_TYPES as readonly string[]).includes(type);
