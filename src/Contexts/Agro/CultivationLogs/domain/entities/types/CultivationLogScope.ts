export const CULTIVATION_LOG_SCOPES = ['bed', 'instance', 'crops'] as const;

export type CultivationLogScope = (typeof CULTIVATION_LOG_SCOPES)[number];
