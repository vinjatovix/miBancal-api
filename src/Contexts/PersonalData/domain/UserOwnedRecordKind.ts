export const USER_OWNED_RECORD_KINDS = [
  'locations',
  'beds',
  'crops',
  'seedLots',
  'greenhouses',
  'reminders',
  'cultivationLogEntries',
  'bookmarks',
  'plantLikes'
] as const;

export type UserOwnedRecordKind = (typeof USER_OWNED_RECORD_KINDS)[number];
