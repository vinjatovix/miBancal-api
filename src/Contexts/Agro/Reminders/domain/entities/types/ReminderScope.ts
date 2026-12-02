export const REMINDER_SCOPES = ['bed', 'instance'] as const;

export type ReminderScope = (typeof REMINDER_SCOPES)[number];
