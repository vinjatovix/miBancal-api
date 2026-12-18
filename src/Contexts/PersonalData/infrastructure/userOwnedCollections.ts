import type { UserOwnedRecordKind } from '../domain/index.js';

export const USER_OWNED_COLLECTIONS: Readonly<
  Record<UserOwnedRecordKind, string>
> = {
  locations: 'locations',
  beds: 'beds',
  crops: 'plant_instances',
  seedLots: 'seed_lots',
  greenhouses: 'greenhouses',
  reminders: 'reminders',
  cultivationLogEntries: 'cultivation_log_entries',
  bookmarks: 'user_bookmarks',
  plantLikes: 'plant_likes'
};
