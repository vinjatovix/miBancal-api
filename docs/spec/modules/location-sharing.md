# MODULE: LOCATION SHARING

version: 1.0.0
source-spec: specs/144-share-location
status: stable

---

## 1. PURPOSE

Lets the owner of a location share it with other people, who edit it from their own accounts (Delivered — [Iteration 94](../../roadmap.md#iteration-94-share-a-location-with-another-user)). The decision about who can open what is [ADR 0008](../../adr/0008-location-access-rule.md).

---

## 2. RESPONSIBILITIES

- Invite an email, list the invited emails and withdraw one.
- Accept or decline an invitation.
- List the editors of a location, revoke one, or leave a location.
- Answer who can open a location, a bed, a crop or a seed lot (`GardenAccess`).

It does not hold gardens, beds or crops, and it does not transfer anything between owners.

---

## 3. PERMISSIONS

| Permission | How it is obtained                        |
| ---------- | ----------------------------------------- |
| `owner`    | The location has the `userId` of the user |
| `editor`   | The user has an access to that location   |

- An editor reads and edits the location, its layout, greenhouses, beds and crops, batches included. They link the owner's seed lots to crops and read those lots.
- Only the owner deletes the location, invites, withdraws, lists or revokes. Only the owner changes a seed lot or reads its germination ratio. An editor gets `403`.
- Anyone else gets `404`, before any other check on the record.
- Everything created in a location belongs to its owner. The audit data names whoever acted.
- The word `collaborator` is never used here: it is the global role that maintains the catalog.

`GardenAccess` rules:

- An owner id is safe only for what is reached from the opened record. Every other id of the request is opened on its own: the destination of a bed move, both beds of a transplant, every crop of a batch and every bed of a list filter.
- The checks run in this order: request shape `400`, unknown record `404`, not allowed `403`, different owners `409`, stale version `412`, then the other rules.
- A bed or a crop never changes owner. The refusal is `409` with `conflictType: differentOwner`, alone. Handing them over is Iteration 94c.
- The anomaly outlook, the alert summary, the reminders and the cultivation log are still visible only to the owner, until Iteration 94b.

---

## 4. DATA

| Collection                   | One document per     | Holds                                                                                       |
| ---------------------------- | -------------------- | ------------------------------------------------------------------------------------------- |
| `location_accesses`          | Editor and location  | `locationId`, `ownerId`, `editorId`, `permission` (`editor`), `since`                       |
| `location_invited_emails`    | Location and email   | `locationId`, `ownerId`, `email`, `sentAt`, `expiresAt`, and `invitation` if it has account |
| `location_invitation_quotas` | Account that invites | The instants of its last 10 requests                                                        |

- `invitation` (`id`, `accountId`, `status`: `pending` or `declined`) exists only for an active account. Nothing the owner reads depends on it.
- MongoDB deletes an invited email when it expires and a quota after 24 hours without requests. MongoDB can take some minutes, so every read leaves out what has expired.
- No document stores a username. Names are read through `AccountNameReader` of Auth.

---

## 5. INVITATIONS

- An invited email lasts 7 days. Inviting it again renews its dates and keeps one entry. It can stay up to about 30 more days in the encrypted backups (§7).
- Only an active account gets an invitation and an email. For an account that is not activated, one that asked to be deleted, or no account, the owner gets the same answer, and the same database operations run.
- The owner can invite again at any time, also after a refusal. The list does not tell that the person declined.
- An account can make 10 requests in 24 hours (`429` afterwards). The limit is counted outside the transaction, so a later refusal does not give the request back.
- A location has at most 10 editors.
- The email is sent after the transaction commits, in the background. It has a constant subject and links to `<frontend>/invitations` without a token.
- Accepting deletes the entry and creates the access. An invitation that is expired, declined, withdrawn, accepted or addressed to another account answers `404`.

---

## 6. CONCURRENCY

Inviting, accepting, and deleting the location reserve the same guard on the location (`LocationRepository.reserveSharingGuard`) inside their transaction. This keeps the limit of editors and prevents an access to a location that is being deleted. The guard does not change the version or the `ETag` of the location. A request that loses the race can answer `409` with `conflictType: concurrentModification`; nothing changed, and it can be repeated.

Deleting a location ends its accesses and its invited emails in the same transaction. Its greenhouses and beds follow asynchronously ([location.md](location.md)).

---

## 7. PERSONAL DATA

The export holds both sides of every shared location ([auth.md §3.7](auth.md)). The erasure of an account ends its accesses, invitations and invited emails, and replaces its name with a neutral mark in the gardens of others ([auth.md §7.1](auth.md)).

Log entries: `Location access granted`, `Location access revoked` and `Location access left`, with `locationId`, `ownerId` and `editorId`. No entry holds an email, a username or the name of a location.

**Backups.** The encrypted daily copies of the database include the invited emails, also those of people without an account. For the privacy policy: _"If someone invites you to a garden, we store your email address for 7 days after the last invitation, or until the invitation is withdrawn, even if you have no account. It can remain in our encrypted backup copies for up to about 30 more days."_

**After a recovery** from a copy, the accesses that ended later are back. The owner of the application removes them by hand before opening, with the log entries above: the last entry of each pair of location and editor decides ([runbook](../../runbooks/database-backup-and-recovery.md#6-repeat-the-changes-that-the-copy-does-not-have)). An invitation withdrawn after the copy leaves no log, so it returns until it expires.

---

## 8. API

The endpoints and their schemas are in [openapi.md](openapi.md) and `openapi.yaml`. No answer of this module carries an `ETag`.
