# ADR 0008: One component decides who can open a garden record

- **Status**: Accepted (2026-12-23)
- **Iteration**: [94](../roadmap.md#iteration-94-share-a-location-with-another-user)
- **Module**: [location-sharing.md](../spec/modules/location-sharing.md)

## Context

Until now every read and write of a garden used the id of the session user as the owner. Repositories, indexes, domain events, consumers, the personal data export and the account erasure all work by that owner id.

The owner of a location can now let other people edit it. A request can therefore come from someone who is not the owner, for a location, a greenhouse, a bed, a crop or a seed lot. A read or write that misses the new rule would either show the garden of another person or refuse a legitimate editor.

## Decision

1. One application service, `GardenAccess` (`Agro/LocationSharing/application/services`), answers `{ record, ownerId, permission }` for a session user and a location, bed, crop or seed lot:
   - the owner of the record is the session user: `owner`;
   - otherwise, a `location_accesses` record exists for that user, that location and that owner: `editor`;
   - otherwise the record does not exist: `404`.
2. Use cases then run the owner-scoped queries they already had, with `ownerId` instead of the session's id. The session's username is still the author in the audit data.
3. An owner id is safe only for records reached from the one that was opened. Every other id of the request is opened on its own, because the owner has other locations that are not shared.
4. In a request, `GardenAccess` is the only caller of the finders that take an id without an owner.
5. `GardenAccess` returns the record it loaded, which replaces the read that the use case did before.
6. The permission is read from the database on every request.

## Note of 2026-12-27: lists and single records of several owners

[Iteration 94b](../roadmap.md#iteration-94b-shared-work-log-reminders-and-alerts) shares the cultivation log and the reminders, and it completes points 2 and 4:

- A list MAY match several owners only through a scope that `GardenAccess` returns (`reachOf`, `bedReachOf`). No repository reads `location_accesses` to build its own.
- The use cases of the log and of the reminders MAY load one entry or one reminder by its id, without an owner. They MUST check it against `GardenAccess` before anything about it is shown or changed. To put the scope inside that query, opening one reminder would read every shared bed, and telling `404` from `403` would need a second query.

`GardenAccess` still decides every permission. The second point is a default of the flow. The owner saw it on 2026-12-27, in the pause before the implementation, and decided to implement with it.

## Note of 2026-12-27: finished reminders of crops that left

[Iteration 94e](../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations) keeps a completed or dismissed reminder in the bed where the work was done, also when its crops leave. Two places then count:

- The bed decides who reads it, in the list and by its id.
- The places of its crops decide which editor changes, reopens or deletes it. `GardenAccess.cropsInOpenPlaces` says which crops are, or last stood, in a place that the editor can open. One crop out of their reach is enough for a `403`. The owner of the garden is never checked.

A reopening repeats that check inside its transaction, because it takes the reminder to the bed of its crops.

## Note of 2026-12-28: things that go to another owner

[Iteration 94c](../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden) lets a person hand over their own beds and crops to a garden that they edit. The owner of a record still never changes: what is handed over is a **new record** of the owner of the garden, with a new id, and the record of the giver is closed. So every query, index, event and consumer that works by the owner id stays as it was, and so do the personal data export and the account erasure.

`GardenAccess` opens the origin and the destination on their own, and it opens the destination again inside the transaction.

Changing the owner of the existing record was rejected. The history of the bed, the log, the rotation and the germination ratio of the giver find their records by owner, so the giver would lose them.

## Consequences

- **Gained**: Repositories, indexes, events and consumers did not change. Everything created in a garden belongs to its owner.
- **Gained**: A revocation takes effect on the next request.
- **Gained**: An owner pays no extra query, with two exceptions. A list that filters by a location or by beds first reads them, and the list of locations first reads the user's accesses.
- **Cost**: An editor pays at most two more reads, the bed of a crop and the access.
- **Cost**: A new use case on garden records must call `GardenAccess`. No type or lint rule enforces it, so the acceptance features under `tests/apps/agroApi/features/LocationSharing` cover each operation for an owner, an editor and a stranger.

## Alternatives considered

| Alternative                                                   | Why it was rejected                                                                                         |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Widen every owner filter with the ids of shared locations** | About 40 queries would each hold a copy of the rule, and one that missed it would give no sign.             |
| **An Express middleware**                                     | The id of a crop or a bed does not name its location, and the batch operations carry their ids in the body. |
| **The permission in the session token**                       | It would survive a revocation until the token expires.                                                      |
| **Store `locationId` on each crop**                           | It would save one read for an editor, and add a field to keep in step with every move of a bed.             |
