export const REMINDER_ORIGINS = ['user', 'system'] as const;

export type ReminderOrigin = (typeof REMINDER_ORIGINS)[number];
