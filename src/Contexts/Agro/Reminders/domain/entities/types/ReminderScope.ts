export const REMINDER_SCOPES = ['bed', 'crops'] as const;

export type ReminderScope = (typeof REMINDER_SCOPES)[number];
