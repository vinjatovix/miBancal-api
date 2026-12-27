import {
  USER_OWNED_RECORD_KINDS,
  type UserOwnedRecordKind
} from './UserOwnedRecordKind.js';

/**
 * What an account holds about shared locations: the emails it invited, the
 * accesses that others have to its locations, the accesses it has to those of
 * others and its limit of invitation requests.
 */
export type SharingRecordKind =
  'sentInvitations' | 'grantedAccesses' | 'heldAccesses' | 'invitationQuota';

export type ErasableRecordKind =
  UserOwnedRecordKind | SharingRecordKind | 'sessions';

/**
 * In the order of the erasure. The entries go before the accesses, so nobody
 * can accept an invitation to a location whose accesses are already gone.
 */
export const ERASABLE_RECORD_KINDS: readonly ErasableRecordKind[] = [
  'sentInvitations',
  'grantedAccesses',
  ...USER_OWNED_RECORD_KINDS,
  'heldAccesses',
  'invitationQuota',
  'sessions'
];
