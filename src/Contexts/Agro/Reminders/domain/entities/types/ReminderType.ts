export const REMINDER_TYPES = [
  'watering',
  'fertilization',
  'pruning',
  'treatment',
  'rotation',
  'harvest',
  'transplant'
] as const;

export type ReminderType = (typeof REMINDER_TYPES)[number];

export const CROP_DEPENDENT_REMINDER_TYPES = [
  'watering',
  'pruning',
  'treatment',
  'harvest'
] as const satisfies readonly ReminderType[];

export const isCropDependent = (type: ReminderType): boolean =>
  (CROP_DEPENDENT_REMINDER_TYPES as readonly string[]).includes(type);
