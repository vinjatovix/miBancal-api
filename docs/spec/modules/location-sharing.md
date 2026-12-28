# MODULE: LOCATION SHARING

version: 1.1.0
source-spec: specs/144-share-location, specs/162-shared-work-log
status: stable

---

## 1. PURPOSE

Lets the owner of a location share it with other people, who edit it from their own accounts (Delivered — [Iteration 94](../../roadmap.md#iteration-94-share-a-location-with-another-user)). The decision about who can open what is [ADR 0008](../../adr/0008-location-access-rule.md).

---

## 2. RESPONSIBILITIES

- Invite an email, list the invited emails and withdraw one.
- Accept or decline an invitation.
- List the editors of a location, revoke one, or leave a location.
- Answer who can open a location, a bed, a crop or a seed lot, and what a list can hold (`GardenAccess`).

It does not hold gardens, beds or crops, and it does not transfer anything between owners.

---

## 3. PERMISSIONS

| Permission | How it is obtained                        |
| ---------- | ----------------------------------------- |
| `owner`    | The location has the `userId` of the user |
| `editor`   | The user has an access to that location   |

- An editor reads and edits the location, its layout, greenhouses, beds and crops, batches included. They link the owner's seed lots to crops and read those lots.
- The owner and the editors share the cultivation log ([cultivation-logs.md §9.1](cultivation-logs.md)), the reminders ([reminders.md §3.8](reminders.md)), the anomaly outlook and the alert summary ([location.md](location.md)) of the location, since [Iteration 94b](../../roadmap.md#iteration-94b-shared-work-log-reminders-and-alerts).
- An editor deletes the log entries and the reminders that they created there, and gets `403` for the others.
- The bed decides who reads a reminder. A pending crop reminder follows its crops, so it leaves or arrives with them. A completed or dismissed one stays in its bed, and an editor changes or deletes it only when they can open the place of every crop of its set, otherwise `403` ([Iteration 94e](../../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations), [reminders.md §3.8](reminders.md)).
- Only the owner deletes the location, invites, withdraws, lists or revokes. Only the owner changes a seed lot or reads its germination ratio. An editor gets `403`.
- Anyone else gets `404`, before any other check on the record.
- Everything created in a location belongs to its owner. The audit data names whoever acted.
- The word `collaborator` is never used here: it is the global role that maintains the catalog.

`GardenAccess` rules:

- An owner id is safe only for what is reached from the opened record. Every other id of the request is opened on its own: the destination of a bed move, both beds of a transplant, every crop of a batch and every bed of a list filter.
- The checks run in this order: request shape `400`, unknown record `404`, not allowed `403`, different owners `409`, stale version `412`, then the other rules.
- A bed or a crop never changes owner. The refusal is `409` with `conflictType: differentOwner`, alone. Handing them over is Iteration 94c.
- A list that mixes owners matches them only through a scope of `GardenAccess`, computed on each request:
  - `reachOf`: the own id and, per owner, the shared locations. The log and the alert summary use it.
  - `bedReachOf`: the same with the active beds of those locations. The reminders use it.
- `locationsOfBeds` says where the beds of the listed reminders are now. It is only for beds of items that the reader can already see.
- `cropsInOpenPlaces` says which crops of one owner are, or last stood, in a place that the user can open. It accepts removed crops and deleted beds. The change of a finished reminder uses it.
- `openWorkedCrop` opens the crop of a log entry in the bed where it stood that day.
- When an access ends, the next request finds nothing of the location: not even the entries and reminders that the person created. A person who gets access again can delete them.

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

The export holds both sides of every shared location and what the person did in the gardens of others, without the names of those gardens ([auth.md §3.7](auth.md)). It includes the reminders that left with their crops, with the ids of their current bed and crops. The erasure of an account ends its accesses, invitations and invited emails, and replaces its name with a neutral mark in the gardens of others, the cultivation log and the reminders included ([auth.md §7.1](auth.md)).

Log entries: `Location access granted`, `Location access revoked` and `Location access left`, with `locationId`, `ownerId` and `editorId`. No entry of the application log holds an email, a username or the name of a location, and the event `cultivation-log-entry.recorded` holds no username either.

**Backups.** The encrypted daily copies of the database include the invited emails, also those of people without an account. For the privacy policy: _"If someone invites you to a garden, we store your email address for 7 days after the last invitation, or until the invitation is withdrawn, even if you have no account. It can remain in our encrypted backup copies for up to about 30 more days."_

**After a recovery** from a copy, the accesses that ended later are back. The owner of the application removes them by hand before opening, with the log entries above: the last entry of each pair of location and editor decides ([runbook](../../runbooks/database-backup-and-recovery.md#3-repeat-what-the-copy-does-not-have)). An invitation withdrawn after the copy leaves no log, so it returns until it expires.

---

## 8. API

The endpoints and their schemas are in [openapi.md](openapi.md) and `openapi.yaml`. No answer of this module carries an `ETag`.
