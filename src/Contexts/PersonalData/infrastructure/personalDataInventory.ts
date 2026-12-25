import type { ErasableRecordKind } from '../domain/index.js';

/** Where the records of a kind are stored and which field names their account. */
export type HeldRecords = {
  readonly collection: string;
  readonly holderField: string;
};

export const PERSONAL_DATA_INVENTORY: Readonly<
  Record<ErasableRecordKind, HeldRecords>
> = {
  locations: { collection: 'locations', holderField: 'userId' },
  beds: { collection: 'beds', holderField: 'userId' },
  crops: { collection: 'plant_instances', holderField: 'userId' },
  seedLots: { collection: 'seed_lots', holderField: 'userId' },
  greenhouses: { collection: 'greenhouses', holderField: 'userId' },
  reminders: { collection: 'reminders', holderField: 'userId' },
  cultivationLogEntries: {
    collection: 'cultivation_log_entries',
    holderField: 'userId'
  },
  bookmarks: { collection: 'user_bookmarks', holderField: 'userId' },
  plantLikes: { collection: 'plant_likes', holderField: 'userId' },
  sentInvitations: {
    collection: 'location_invited_emails',
    holderField: 'ownerId'
  },
  grantedAccesses: { collection: 'location_accesses', holderField: 'ownerId' },
  heldAccesses: { collection: 'location_accesses', holderField: 'editorId' },
  invitationQuota: {
    collection: 'location_invitation_quotas',
    holderField: '_id'
  },
  sessions: { collection: 'user_sessions', holderField: 'userId' }
};

/** The link that the erasure removes without deleting the entry of the owner. */
export const INVITED_ACCOUNT_LINK: HeldRecords = {
  collection: 'location_invited_emails',
  holderField: 'invitation.accountId'
};
