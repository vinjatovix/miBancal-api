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
