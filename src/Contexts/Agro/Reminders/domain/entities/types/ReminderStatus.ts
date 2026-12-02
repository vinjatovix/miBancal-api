export const REMINDER_STATUSES = ['pending', 'completed', 'dismissed'] as const;

export type ReminderStatus = (typeof REMINDER_STATUSES)[number];
