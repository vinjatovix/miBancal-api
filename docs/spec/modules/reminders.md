# MODULE: REMINDERS SYSTEM

version: 1.11.0
source-spec: v1.5.0
status: evolving

---

## 1. PURPOSE

This module defines the explicit, stateful and persisted care tasks of MiBancal.

A gardener plans care tasks (watering, fertilization, pruning, crop rotations…) for a bed or for one living crop, marks them as done or dismissed, and reads them back as an agenda. The aggregate and its CRUD are delivered ([Iteration 79](../../roadmap.md#iteration-79-implement-stateful-reminder-aggregate-and-crud)). Its final shape, which lets the system say that it made, moved or closed a reminder and why, and links a treatment to the anomaly it fights (§3.7), is delivered as an amendment of the same iteration. The agenda follows the cultivation log: logged work completes its reminders, a watering plans the next one and a recovery clears the treatments that are no longer needed (§5, [Iteration 80](../../roadmap.md#iteration-80-reschedule-reminders-and-cancel-treatments-on-anomaly-recovery-via-kafka-events)). Moving and making reminders from the weather and the risks is still target state (§7).

---

## 2. CORE CONCEPT

Unlike on-the-fly calculated warnings, a **Reminder** is a concrete, stateful, and persisted domain entity.

### 2.1 Performance Rationale

Persisting explicit reminder records (with statuses: `pending`, `completed`, `dismissed`) guarantees O(1) performance when rendering user dashboards and agenda views, completely avoiding heavy, real-time recalculation of agronomic schedules over hundreds of crop instances. The agenda is read from stored documents through indexed queries (§3.6); nothing is recomputed on read.

---

## 3. DATA MODEL

### 3.1 Reminder (Aggregate Root)

Each Reminder is owned by the owner of the garden and anchored to one of their beds, or to a set of crops in that bed.

- `id`: UUID, sent by the client on creation; a reused id → `409`.
- `userId`: UUID, the owner of the bed. Set from the bed, never from the body, also when an editor of the location creates the reminder (§3.8).
- `scope`: `'bed'` | `'crops'` (§4).
- `bedId`: UUID of the anchoring bed. For a pending crop reminder it is the bed where its crops are now: the system changes it when they are transplanted (§6 rule 3).
- `plantInstanceIds`: the crops the reminder covers, 1 to 1000 distinct UUIDs, in the order sent at creation less the crops released since and those that went to another bed (§6). Present exactly when `scope` is `'crops'`; a bed reminder has no such field at all. A single plant is a set of one. Never empty: a reminder dismissed because its crops left keeps the last ones.
- `type`: `'watering'` | `'fertilization'` | `'pruning'` | `'treatment'` | `'rotation'` | `'harvest'` | `'transplant'` | `'weeding'` | `'mulching'` | `'staking'` | `'soilPreparation'` | `'thinning'` | `'prickingOut'` | `'sowing'`. A sowing has target scope `'bed'`, as its crops do not exist yet when planned. Work in the log completes the reminders of its type (§5), except `rotation`, `sowing`, `thinning`, and a `transplant` or `prickingOut` of a whole bed, which the gardener completes by their status (§3.3). Nine types can also be completed with their work, which is then recorded (§3.3.1). The planting of bought seedlings (`seedlingPlanting`) is no type of reminder and completes none, not even a pending `transplant`.
- `scheduledDate`: the calendar day the task is due (`YYYY-MM-DD`), with no time of day. A day already past is accepted.
- `status`: `'pending'` | `'completed'` | `'dismissed'`.
- `resolvedAt`: instant the reminder was completed or dismissed, stamped by the server. Present exactly when `status` is not `'pending'`.
- `dismissedReason`: free text, trimmed, 1–200 characters. Present only when `status` is `'dismissed'`, and optional then.
- `notes`: free text, trimmed, 1–1000 characters, optional.
- `recordedEntryIds`: the ids of the log entries written when it was completed with its work (§3.3.1). Present only while the reminder is completed that way. Internal: no answer of the API and no export holds it.
- `notesByOther`: stored as `true` when the current notes were written by someone else than the creator. Internal: only the export reads it (§3.8), and no answer of the API holds it.
- `origin`: `'user'` | `'system'`, who made the reminder. Always present (§3.7).
- `anomalySlug`: slug of the anomaly a `treatment` fights. Optional; never changes (§3.7).
- `cause`: why the system made the reminder. Present exactly when `origin` is `'system'` (§3.7).
- `deferral`: `{ originalDate, reason }`, present only when the system moved `scheduledDate` (§3.7).
- `resolutionCode`: present only when the system completed or dismissed the reminder (§3.7).
- `metadata`: audit metadata (`createdAt`, `createdBy`, `updatedAt`, `updatedBy`).
- `version`: optimistic-concurrency version, exposed as a strong `ETag`. A matching `If-None-Match` on `GET /api/v1/reminders/{id}` answers `304`.

No field is ever stored or answered as `null`: an optional field without a value is left out. The client never changes the scope, the bed or the set. The bed and the set of a crop reminder change in three cases: the system takes removed crops out of the set, a transplant moves or divides a pending one, and a reopening places a finished one (§6). No operation adds a crop.

### 3.2 Creation rules

- The bed must be active and one that the user can open: their own, or one of a location they edit. Otherwise `404` (missing, foreign or soft-deleted). Seedbeds and indoor beds are accepted.
- For a crop reminder, `plantInstanceIds` holds 1 to 1000 distinct UUIDs (`400` otherwise: key `plantInstanceIds` for an empty or too long list, `plantInstanceIds.<index>: is repeated` for each repeat after its first occurrence). The bed is checked first; then the set is read in one query and every crop must be one of the owner's active crops (`404` when missing, foreign or removed, `not found`), live in the named bed (`400`, `must live in the reminder bed`) and still grow (`409` when harvested or dead, `no longer grows: it is harvested or dead`). The kinds are checked in that order and the first kind found is the answer, naming every crop of that kind as `plantInstanceIds.<index>` (its position in the sent set) and no crop of the other kinds. Crops of several species may share a set.
- These checks run at creation only. A reminder whose crops are later removed or harvested, or whose bed is later soft-deleted, can still be read, resolved, reopened and deleted.
- A new reminder is `pending`, at version `0`, with `origin: 'user'`.
- `anomalySlug` is accepted only with `type: 'treatment'` and must name an active anomaly (`400` otherwise). The bed and crop checks run first, so a foreign bed still answers `404`.

### 3.3 State changes and edits

One `PATCH /api/v1/reminders/{id}` (JSON Merge Patch, `If-Match` required) carries both state changes (`status`, `dismissedReason`) and edits (`scheduledDate`, `type`, `notes`). It is applied in a fixed order: reopen, details, resolve, reason. Completing this way records nothing in the log and plans nothing; §3.3.1 does both. Reopening this way changes only the reminder; §3.3.2 also undoes its work.

| From                      | To              | Effect                                                        |
| :------------------------ | :-------------- | :------------------------------------------------------------ |
| `pending`                 | `completed`     | `resolvedAt` stamped                                          |
| `pending`                 | `dismissed`     | `resolvedAt` stamped; a reason may be set in the same request |
| `completed`               | `dismissed`     | `resolvedAt` stamped again                                    |
| `dismissed`               | `completed`     | `resolvedAt` stamped again; the reason is removed             |
| `completed` / `dismissed` | `pending`       | reopened: `resolvedAt` and the reason are removed             |
| any                       | the same status | nothing changes (same `resolvedAt`, same version)             |

- **Reason**: a string sets or replaces it, `null` removes it; neither touches `resolvedAt`. A string reason is accepted with `status: dismissed` or on a reminder already dismissed: with another `status` in the body → `400`; on a reminder that is not dismissed → `409`.
- **Details**: `scheduledDate`, `type` and `notes` (`null` removes the notes) change only while the reminder is pending, or in the same request that reopens or resolves it; otherwise `409`.
- **Type lock**: changing `type` to another value on a reminder that is system-made or carries an `anomalySlug` → `409`; sending its current type changes nothing. A reminder that is not pending answers `409` first, as for every detail.
- **System traces**: moving `scheduledDate` to another day removes `deferral`; the same day keeps it. A real status change (complete, dismiss, reopen) removes `resolutionCode` and the link to the entries that closed the reminder (§3.6); the current status again keeps them. Changing only the reason keeps it.
- **Immutable fields**: `scope`, `bedId`, `plantInstanceIds`, `userId`, `resolvedAt`, `version`, `origin`, `anomalySlug`, `cause`, `deferral` and `resolutionCode` in the body → `400`.
- **Reopening a crop reminder**: it goes to the bed where its crops are now, by the placement rule of §6 rule 3, and it is divided when they are in several. The other changes of the request apply first, so the parts carry them. The original and its parts are written in one transaction and signed by the person who reopened. The answer holds only the original; the parts are in the agenda. A stale version answers `412`, as always.
- **Finished crop reminders of a shared garden**: an editor changes one only while they can open the place of every crop of its set, otherwise `403` (§3.8). Order of the refusals: `404`, `403`, `412`, `409`.
- A request that changes nothing keeps the version.

### 3.3.1 Completing a reminder with its work

`POST /api/v1/reminders/{id}/completion` (`If-Match` required, [Iteration 80b](../../roadmap.md#iteration-80b-completing-a-reminder-records-the-work)) completes the reminder, records its work in the cultivation log and plans the next watering. The three are one transaction: all is stored or nothing is. It is open to whoever can change the reminder with `PATCH`, and accepts a pending or a dismissed one.

**Body.** `type`, which must be that of the reminder, `date`, the day of the work, and optional `notes`. The client sends the day because the application does not know the time zone of the gardener. The rest depends on the type, with the details of the same entry written by hand ([cultivation-logs.md §5](cultivation-logs.md#5-types-and-details)):

| `type`                                               | Besides the day                                         |
| ---------------------------------------------------- | ------------------------------------------------------- |
| `watering`, `pruning`, `mulching`, `soilPreparation` | `details`, optional                                     |
| `weeding`, `staking`                                 | nothing                                                 |
| `fertilization`, `treatment`                         | `details`, required                                     |
| `harvest`                                            | `harvests`: 1 to 50 species, `{ plantId, yieldGrams? }` |

`transplant`, `rotation`, `sowing`, `thinning` and `prickingOut` record no work here (`400` on `type`). They are completed by their status only.

**What is recorded**

- One entry, with the target of the reminder: the whole bed, or exactly the crops that its set holds. A set of one crop gives an entry with scope `instance`.
- A harvest gives one entry for each species sent, with its own weight. In a set, each entry names the crops of its species. The reminder is completed also for the species left out.
- The entry of crops names the bed where they were on `date`. The next watering is planned for the bed where they are now.
- The entry of a treatment names the anomaly of the reminder, also when that anomaly was retired since.
- The entry belongs to the owner of the garden and names in `recordedBy` whoever completed the reminder. The notes of the reminder are not copied.
- The entries announce no event, so no other reminder is completed, dismissed or moved. Their work still counts as earlier work of its day (§5.2).

**Answer.** `200` with `{ reminder, entries, nextReminders }`. `nextReminders` is empty when nothing is planned (§5.3), and has one reminder for each bed when the crops of the set now live in several. There is no `ETag`, because the answer holds several resources: the version is in `reminder.version`.

**Refusals.** Nothing changes in any of them. The order is that of `PATCH`, and then:

1. `409`: the reminder is already completed, or its type is not the one sent.
2. `404`: the bed was deleted, or a crop is missing or stood on that day in a place that the user cannot open.
3. `400`, with the name of the field: `date` (a day that has not started anywhere on Earth, or the crops of one entry were in several beds or any in none), `harvests.<index>.plantId` (repeated, not in the set or not an active plant), `harvests.<index>.yieldGrams`, and `details` with its fields, as by hand. `details.anomalySlug` is also refused when it is not the anomaly of the reminder.

For a whole bed, the `400` of the day and of the details goes before the `404` of the deleted bed.

**Repeated requests.** The version guards the reminder, so a repeated request answers `412`, or `409` with the new version, and records nothing. When two people complete it at once, one is refused. After a lost answer, a `5xx`, a `409` or a `412`, the client reads the reminder again. If it is completed, by this request or by another person, it is shown as closed and nothing is sent again. If not, the person can try again with the version just read.

**Already recorded.** `PATCH` with `status: completed` closes the reminder, records nothing and plans nothing. It serves for work that is already in the log, for the five types above, for the reminder of a deleted bed and for the applications that do not know the new route.

**Link.** The reminder keeps the ids of its entries in `recordedEntryIds`, and the `recordedAt` of each one equals its `resolvedAt`. Reopening with `PATCH` or dismissing removes the link and leaves the entries in the log, so a reminder reopened that way and completed again with its work writes a second entry. §3.3.2 undoes both together.

### 3.3.2 Undoing and correcting a completion

The work that a completion recorded is one resource of the reminder ([Iteration 80c](../../roadmap.md#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together)): it can be read, deleted and replaced at `/api/v1/reminders/{id}/completion`.

**Reading.** `GET` answers `{ undo, entries }`, without `ETag`, to whoever can read the reminder.

| `undo`        | When                                                                                           | `entries`              |
| ------------- | ---------------------------------------------------------------------------------------------- | ---------------------- |
| `undoable`    | the completion recorded its work and the reader can undo it                                    | those still in the log |
| `forbidden`   | it recorded its work, but the reader cannot change the reminder or delete each of its entries  | empty                  |
| `notRecorded` | the reminder is pending or dismissed, or it was completed by its status or by an entry by hand | empty                  |

So the client can warn, before an undo, that details or notes will be lost. `undoable` with no entries means that they were already deleted: the undo is still possible.

**Undoing.** `DELETE` (`If-Match` required) reopens the reminder, deletes every entry of its present completion and deletes its untouched next waterings. All is done or nothing is. It answers `200` with the reminder and its `ETag`. The reopening is that of §3.3: the day, the type and the notes stay, and the reminder goes where its crops are. One that was dismissed before its completion is left pending. There is no time limit, and a deleted bed or removed crops do not prevent it.

**Untouched.** A next watering is untouched when it is pending and no person ever changed it. What the system does to it (following its crops, dividing it, taking out a removed crop) does not count, and every untouched part is deleted. One that a person moved, edited, completed, dismissed or reopened stays, also when the system changes it later. When a reminder closed by an entry written by hand is reopened and then completed with its work, undoing it also deletes the next watering that the entry had planned, if it is untouched.

**Correcting.** `PUT` (`If-Match` required) replaces the work, to add litres or a note or to change the day. The body is that of `POST` (§3.3.1), whole: what is not sent is lost. The previous entries are deleted and the new ones recorded, with new ids and with whoever corrects in `recordedBy`. The reminder is completed at every moment, and its `resolvedAt` is that of the correction. It answers as `POST`, and `nextReminders` holds only what this request planned.

- With the same day, or when the previous entries were already deleted, the agenda does not change.
- With another day, the untouched next waterings are deleted and the next one is planned again from the new day (§5.3), only for the targets of the deleted ones. When it was divided and a person changed or closed one part, the crops of that part get no other. When there is none to delete, because a person changed or closed it, none is planned.
- The new entries announce no event and close no other reminder.

**Refusals.** Nothing changes in any of them. The order is `404`, `403` (§3.8), `412` and `409`. The `409` says that the completion recorded no work or, in a `PUT`, that the type is not the one sent. Then a `PUT` checks the work as `POST` does, with its `404` and `400`. A change at the same moment answers `412`, or `409` with `conflictType: concurrentModification`.

**What does not undo.** `PATCH` with `status: pending` only reopens the reminder: its entries and its next watering stay, as the applications that do not know these routes expect. Dismissing or deleting a completed reminder leaves them too.

### 3.4 Deletion

`DELETE /api/v1/reminders/{id}` with `If-Match` removes the reminder for good, whatever its state (`204`). It is a hard delete, guarded by the version: a stale version → `412` and the reminder stays. The entries that it recorded stay in the log and its next watering stays in the agenda, so they can no longer be undone together. An editor deletes only the reminders they created: any other answers `403`, before the version is checked. So does a finished crop reminder with a crop in a place that they cannot open, also to its author (§3.8).

### 3.5 Agenda

`GET /api/v1/reminders` lists the reminders of the user and those of the locations they edit, paginated, with no `ETag`. Each item holds `permission` (`owner` or `editor`) and `locationId`, where its bed is now, absent when the bed has none:

- filters `permission` (`eq`/`in`, `owner` and `editor`; both kinds without it), `status`, `type` (`eq`/`in`), `bedId`, `anomaly` (`eq`/`in`), the crop filter `filter[plantInstanceIds][has]` (reminders whose set holds the crop) or `filter[plantInstanceIds][hasAny]` (holds any of the crops, each reminder once; the list operators of [query-dsl-contract.md](query-dsl-contract.md)), the retired `filter[plantInstanceId]` being refused as an unknown field, and the due-day range `filter[scheduledDate][gte|lte]`, both bounds included, one bound or both ([query-dsl-contract.md §4.4](query-dsl-contract.md)); a first day after the last answers `400` at `filter.scheduledDate`;
- sorted by `scheduledDate` (ascending when no `sort` is given, `desc` on request), with `_id` breaking ties in the same direction, so reminders due on the same day keep a stable order across pages.

A reminder that the user cannot open answers `404` everywhere and never says whether it exists.

### 3.6 Collection `reminders`

Created by the DDL-only migration `20261202120000-create-reminders-collection.js` (no seed data; `up` safe to rerun, `down` drops the indexes and keeps the collection).

- **Document**: `_id`, `userId`, `bedId` and, for a crop reminder, `plantInstanceIds` (an array) as UUID binaries; `scope`, `type`, `status`, `origin` and `scheduledDate` (`YYYY-MM-DD`) as strings; `resolvedAt` as a BSON date; optional `dismissedReason`, `notes`, `anomalySlug`, `cause` (its `previousReminderId` as a UUID binary), `deferral` (`originalDate` as `YYYY-MM-DD`), `resolutionCode`, `recordedEntryIds` (an array of UUID binaries), `resolvedByEntry` and `changedByPerson`; `metadata`; `version`. Absent values are left out, never stored as `null`.
- **Internal fields**, which no answer and no export shows:
  - `recordedEntryIds`: the entries that the completion recorded (§3.3.1).
  - `resolvedByEntry` `{ id, recordedAt }`: the entry written by hand, or by a move, that made the system complete the reminder or dismiss it (§5). `recordedAt` tells it from a later entry with the same id. Every later change of status removes it. It is ignored when the reminder is pending or its `resolutionCode` is neither `actionLogged` nor `anomalyRecovered`.
  - `changedByPerson` (`true`): a person changed a reminder made by the system. Nothing removes it, and the parts of a divided reminder keep it. A next watering without it, pending and last signed by `system`, is untouched (§3.3.2).
- **`reminders_userId_status_scheduledDate`** `{ userId: 1, status: 1, scheduledDate: 1, _id: 1 }`: serves the agenda filtered by state ("pending this week"), with its sort.
- **`reminders_userId_scheduledDate`** `{ userId: 1, scheduledDate: 1, _id: 1 }`: serves the agenda with no state filter, with its sort.
- **`reminders_userId_anomalySlug_status_scheduledDate`** `{ userId: 1, anomalySlug: 1, status: 1, scheduledDate: 1, _id: 1 }`, partial on `{ anomalySlug: { $exists: true } }`: serves `filter[anomaly]`, with or without a state filter. Created by the DDL-only migration `20261202130000-create-reminders-anomaly-index.js` (`up` reconciles it by name, comparing key and partial filter; `down` drops it). The `scheduledDate, _id` suffix, added to the decided `{ userId, anomalySlug, status }`, lets the outlook's query (several anomalies, pending, by due day) take its sort from the index; only linked reminders enter it.
- **`reminders_userId_plantInstanceIds_status_scheduledDate`** `{ userId: 1, plantInstanceIds: 1, status: 1, scheduledDate: 1, _id: 1 }`, multikey, partial on `{ plantInstanceIds: { $exists: true } }`: serves the crop reactions (the owner's pending reminders whose set holds any of some crops, §5 and §6 rules 1 to 3) and the agenda's `filter[plantInstanceIds][has|hasAny]` with or without a state filter. Created by the migration `20261209121000-replace-reminders-crop-index.js` (`up` reconciles it by name, comparing key and partial filter, and drops the single-crop index `reminders_userId_plantInstanceId_status_scheduledDate` of `20261208120000-create-reminders-crop-index.js`; `down` restores it). Only crop reminders enter it.
- **`reminders_userId_resolvedByEntry`** `{ userId: 1, 'resolvedByEntry.id': 1 }`, partial on `{ 'resolvedByEntry.id': { $exists: true } }`, and **`reminders_userId_recordedEntryIds`** `{ userId: 1, recordedEntryIds: 1 }`, partial on `{ recordedEntryIds: { $exists: true } }`: find the reminders that an entry closed, before its deletion (§5.5). Created by the DDL-only migration `20270102120000-create-reminder-entry-link-indexes.js` (`down` drops them).
- **`reminders_metadata_createdBy_userId`** `{ 'metadata.createdBy': 1, userId: 1 }` and **`reminders_metadata_updatedBy`** `{ 'metadata.updatedBy': 1 }`: serve the export and the erasure of an editor. Created by the migration `20261227120000-create-shared-work-indexes.js`.
- **Conversion**: the schema migration `20261209120000-reminders-crop-sets.js` turned every stored `scope: 'instance'` reminder into `scope: 'crops'` with `plantInstanceIds: [<its crop>]`, version + 1, `metadata.updatedBy: 'system'` (so cached representations revalidate). Its `down` refuses, changing nothing, while any set holds more than one crop.
- **`reminders_userId_bedId_status_scheduledDate`** `{ userId: 1, bedId: 1, status: 1, scheduledDate: 1, _id: 1 }`, not partial (every reminder has a bed): serves the reactions to the log and the bed dismissals (the owner's pending reminders of one bed, §5 and §6 rule 2) and the agenda's `filter[bedId]`. With a state filter the agenda takes its sort from the index; without one `status` stays unbounded, so the bed's reminders are read from the index and sorted in memory, a sort over one bed's reminders only. `status` stays before `scheduledDate` on purpose, so the dismissals never read a bed's resolved history. Created by the DDL-only migration `20261208130000-create-reminders-bed-index.js` (`up` reconciles it by name, comparing key and partial filter; `down` drops it).

### 3.7 Final shape: origin, anomaly, cause, deferral and system resolution

Delivered as an amendment of [Iteration 79](../../roadmap.md#iteration-79-implement-stateful-reminder-aggregate-and-crud), decided on 2026-12-02 so that the front end builds the reminder views once, before any automatic behaviour (§5–§7) exists. This is only shape and validation. The aggregate has the system operations (plan with a cause, defer, resolve with a code), stamped with the actor `system`, and the reactions of §5 and §6 call them. Only the deferral waits for Iteration 85.

**Fields**

| Field            | Presence                                                 | Written by                | Values                                                                                                                    |
| :--------------- | :------------------------------------------------------- | :------------------------ | :------------------------------------------------------------------------------------------------------------------------ |
| `origin`         | always, always stored                                    | server                    | `'user'` (every `POST`) \| `'system'`                                                                                     |
| `anomalySlug`    | optional; only with `type: 'treatment'`                  | user on `POST`, or system | kebab-case slug of an anomaly                                                                                             |
| `cause`          | exactly when `origin` is `'system'`                      | system                    | `{ kind: 'anomalyRisk', outlookEntry: 'emergenceWindow' \| 'weatherRisk' }` \| `{ kind: 'followUp', previousReminderId }` |
| `deferral`       | only when the system moved `scheduledDate`               | system                    | `{ originalDate: 'YYYY-MM-DD', reason: 'rain' }`                                                                          |
| `resolutionCode` | only when the system completed or dismissed the reminder | system                    | completed: `actionLogged`; dismissed: `anomalyRecovered`, `instanceRemoved`, `bedRemoved`, `bedEmptied`, `riskSubsided`   |

Who writes each code: `actionLogged` (also by the transplant that completes its reminder, §6 rule 3), `anomalyRecovered` and `cause.followUp` (Iteration 80, delivered, §5); `instanceRemoved` (81); `bedRemoved` and `bedEmptied` (82); `cause.anomalyRisk` and `riskSubsided` (84r); `deferral` with `rain` (85).

**Rules**

- **Anomaly link**: `anomalySlug` names the anomaly a treatment addresses, whoever planned it. On `POST` it is accepted only with `type: 'treatment'` (otherwise `400`) and must name an **active** anomaly (otherwise `400`, as for a plant's anomaly list, [plant.md §7.5](plant.md#75-plant--anomalies-susceptibility)). It never changes afterwards, like the scope, bed and set. Retiring an anomaly is not refused because reminders name it: a reminder keeps the slug.
- **Origin and cause**: `origin` is `'user'` for every reminder created through the API. A system reminder always carries a `cause`; a user reminder never does.
- **No recurrence rule**: each repetition is its own reminder, completed or dismissed on its own. Only a watering has a next one made by the system, with `cause: { kind: 'followUp', previousReminderId }` (§5.3). The gardener plans each repetition of any other work. A "recurring treatment" is the group of `treatment` reminders of one `anomalySlug`. A user-defined repetition rule is not planned; it would be a new optional field.
- **Deferral**: `originalDate` is the due day the reminder had before the first system deferral and is kept across later ones. A user change of `scheduledDate` to another day removes `deferral`, since the user's day takes over. Resolving or reopening keeps it.
- **System resolution**: the system never writes `dismissedReason`, which stays the user's free text. Any status change made by the user (complete, dismiss, reopen) removes `resolutionCode`; asking for the current status again changes nothing. A user may add a `dismissedReason` to a reminder the system dismissed; both are then shown.
- **Editing**: on a system reminder the user can resolve, reopen, reschedule, edit the notes and delete, as on their own. `type` cannot change (`409`) on a reminder that is system-made or carries an `anomalySlug`, because its cause and anomaly depend on it.
- **Client writes**: `origin`, `cause`, `deferral` and `resolutionCode` in a `POST` → `400`; those and `anomalySlug` in a `PATCH` → `400` (strict validation, like the other immutable fields).
- **System scope**: automatic rules (§5–§7) act only on pending reminders.
- **List**: `filter[anomaly][eq|in]` (one slug, or 1 to 200 as every list filter) with every other list rule. The slug is matched as stored, without checking the catalog, as on `GET /api/v1/plants`. The outlook uses it with `filter[status][eq]=pending` to show "a treatment is already planned".
- **Forward compatibility**: clients treat an unknown `cause.kind`, `outlookEntry`, `deferral.reason` or `resolutionCode` as unavailable (show it as "made / moved / closed by the system" without detail), as in the outlook ([location.md §3.1](location.md#31-anomaly-outlook-iterations-84g-84h-84i-and-84y)). These lists may grow without a new version. `origin` is a closed pair.
- **Storage**: `origin` always stored; the other four only when they have a value, never `null`. `cause.previousReminderId` is a UUID binary, `deferral.originalDate` a `YYYY-MM-DD` string. A DDL-only migration adds the by-anomaly index `{ userId: 1, anomalySlug: 1, status: 1, scheduledDate: 1, _id: 1 }` restricted to documents that carry `anomalySlug` (§3.6); the Iteration 79 migration is left as it ran. The local `reminders` collection held 0 documents on 2026-12-02, so no backfill is needed.

### 3.8 Shared locations `[DELIVERED ([Iteration 94b](../../roadmap.md#iteration-94b-shared-work-log-reminders-and-alerts))]`

The owner and the editors of a location share the reminders of its beds.

- **Access follows the bed**: an editor opens a reminder while its bed is active and stands in a location they edit. When the bed leaves the location, its reminders leave with it. The reminders of a deleted bed are readable only by the owner.
- **Pending reminders follow their crops** ([Iteration 94e](../../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations)): a transplant takes them to the new bed (§6 rule 3). So an editor stops finding the work of a crop that leaves for an unshared location, also when they created it, and finds the work of one that arrives. When only some crops leave, the editor keeps the reminder with those that stay. No answer tells them that it was divided: it holds no id of another part, of its crops or of its bed. The exception is the export, below.
- **Finished reminders stay in the bed where the work was done**, as its history. Whoever opens the bed reads them. An editor edits, reopens or deletes one only when every crop of its set is, or last stood, in a place that they can open (`GardenAccess.cropsInOpenPlaces`). A removed crop counts by its last bed, a deleted bed by its location, and a crop that is no longer stored closes the reminder. Otherwise the answer is `403`, which names no crop or place, and nothing changes. The owner always changes them. No field of the reminder tells an editor in advance; a mark in the agenda is a proposal ([Iteration 94f](../../roadmap.md#iteration-94f-proposal-unscheduled-mark-the-finished-reminders-that-an-editor-cannot-change)). A finished reminder of an unshared bed answers `404` to the editor, also when its crop is now in the shared location.
- An editor creates, reads, edits, resolves and reopens as the owner does. Only the finished crop reminders above are different. With `DELETE /reminders/{id}` they delete only the reminders they created, never those of the system. The exception is an untouched next watering, which goes away when they undo or correct a completion or reopen with the deletion of an entry (§3.3.2, §5.5).
- **Undoing and correcting a completion** (§3.3.2): the owner can do it with every completion. An editor needs to be able to change the reminder and to delete each of its entries ([cultivation-logs.md §9.1](cultivation-logs.md)), so they undo only what they completed. Otherwise the answer is `403`, which does not say why. When every entry was already deleted, changing the reminder is enough.
- **Reopening by the deletion of an entry** (§5.5) reaches only the reminders that the person can change. The others are not offered and stay closed.
- `metadata.createdBy` and `metadata.updatedBy` name whoever acted. The reminder belongs to the owner.
- The reactions of §5 and §6 use the owner of the garden, so the work that an editor logs updates the agenda exactly as the work of the owner.
- **Export**: the reminders that a person created in the gardens of others are in their section `sharedReminders`, whether or not they still have access. Notes that someone else rewrote are left out, and so is a dismissal reason unless the person made the last change ([auth.md §3.7](auth.md)). The section includes the reminders that followed their crops and the parts separated from them, with the ids of their current bed and crops, also when the person can no longer open them. The owner of the application accepted that exception on 2026-12-27.
- **Erasure**: the name of an erased editor becomes `deleted-account-holder` in the audit data, with version + 1.

---

## 4. EXPLICIT TARGET SCOPE (NO MAGIC NULLS)

To maintain clear domain interfaces, every Reminder features an explicit `scope` field:

1. **Crops Scope (`scope === 'crops'`):**
   - Target: a set of 1 to 1000 physical crops, of one or several species, all living and growing in the reminder's bed when the reminder is planned (one plant, every carrot of the bed, or a selection on the plan).
   - `plantInstanceIds` is mandatory, never empty and holds no repeated id; its order is the order sent.
   - The set only shrinks, as its crops are removed or go to another bed (§6); it never grows and the client never edits it.
   - Replaces the single-crop scope `'instance'` (retired; stored reminders converted to sets of one, §3.6).

2. **Bed Scope (`scope === 'bed'`):**
   - Target: The physical Bed container as a whole.
   - `plantInstanceIds` is absent (never `null`); sending one → `400`.
   - Focuses on overall container care (e.g., general weeding, soil preparation, or bio-stimulant spraying).

System codes written by later iterations go to `resolutionCode`, never to `dismissedReason` (§3.7).

---

## 5. REACTIONS TO THE CULTIVATION LOG `[CURRENT STATE (Done in [Iteration 80](../../roadmap.md#iteration-80-reschedule-reminders-and-cancel-treatments-on-anomaly-recovery-via-kafka-events))]`

A gardener logs the work done ([cultivation-logs.md](cultivation-logs.md)), and the agenda follows. Recording an entry stages `cultivation-log-entry.recorded` ([event-bus.md §3.2](event-bus.md)). The consumer `work-logged-reminder-update` (consumer worker) reads the entry from the log and reacts. The answer of the `POST` does not wait for it and does not change.

The entries written by completing a reminder (§3.3.1) announce no event, so this consumer never reads them. The completion applies §5.3 itself, in its own transaction, and notes the work as this reaction does.

The reaction to one entry is one transaction with its `processed_events` claim. It only touches reminders that are pending, belong to the owner of the garden and were planned before the entry was recorded. Each change is stamped by `system`, and the gardener can correct it afterwards (§3.7). The same entry never acts again.

### 5.1 What an entry covers

An entry covers a reminder when its work reached **every crop that the reminder needs** ([Iteration 72d](../../roadmap.md#iteration-72d-log-entries-for-a-set-of-crops)). A part is not enough, and entries are never added up: one for tomato 1 and another for tomato 2 do not cover a reminder of both.

**The needed crops.** A crop reminder starts from its set, and a bed reminder from the crops that stood in the bed on the day of the work. A crop _lives_ when it counts as growing and was not removed before the entry was recorded. A crop that stands in the bed `harvested` or `dead`, or that was removed as `mistake` or `not_germinated`, does not count as growing.

| Does any of them live? | Needed crops                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------ |
| Yes                    | all that live                                                                        |
| No                     | one of two groups is enough: all that count as growing, or all that were not removed |

| Entry               | Covers a bed reminder when                                                                                | Covers a crop reminder when                         |
| ------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| bed, no species     | it is the same bed                                                                                        | every needed crop was in that bed on the day        |
| bed, with a species | the same, and every needed crop is of that species, or no crop there counts as growing                    | the same, and every needed crop is of that species  |
| crop, or a set      | it is the same bed, the type is not `transplant` nor `prickingOut`, and the entry names every needed crop | the entry names every needed crop, whatever its bed |

A `transplant` or `prickingOut` entry of several crops counts as one entry for each crop: it covers a crop reminder only when a single crop is needed. The move itself completes the reminders of several (§6 rule 3).

For example:

- 6 tomatoes and 4 basils grow in a bed. Watering the tomatoes leaves the watering of the bed pending. Watering the 10 plants completes it, and so does watering the only plant of a pot.
- One of 6 tomatoes is dead and still in the bed. Watering the other 5 is enough.
- One of 10 lettuces is removed in the application, and then a watering of the other 9 is recorded. The watering of the bed is completed.
- The 9 living lettuces are harvested and removed, and the tenth is dead in the bed. A harvest of the 9 completes the harvest of the bed.

A bed where no crop stood on that day is covered only by a bed entry.

The day is the day of the work, not the day it was written down. On the day of a move, a crop counts in the bed it moved to.

The type must be the same. A treatment reminder that names an anomaly needs an entry that names the same one. A reminder that names none is completed by any treatment that covers it.

### 5.2 Completing reminders

Among the covered reminders of one bed, or of one set of crops, the entry completes (`resolutionCode: 'actionLogged'`):

1. every one due on or before the day of the work;
2. if there is none, the first one due 1 to 7 days later (`EARLY_COMPLETION_DAYS`).

The second rule does not apply when other work already serves that future reminder. That other work has the same type, covers the reminder and names its anomaly if it has one. It is one of these:

- work of a later day in the log;
- work of the same day that the system already reacted to, also when its entry was deleted. Work recorded by completing a reminder counts too. So only the first work of a type on a day completes a future reminder, and correcting an entry never closes the next one. One entry must have reached all the crops that the reminder needs: an entry of A and another of B are not earlier work on A and B, but one of A, B and C is.

### 5.3 Planning the next watering

Only a `watering` that completes a reminder plans the next one. Completing a watering reminder with its work (§3.3.1) plans it in the same way. Every other type completes its reminders and plans none. The next one is a new reminder with `origin: 'system'` and `cause: { kind: 'followUp', previousReminderId }`, without notes, for the same bed or crops. The previous reminder is the completed one with the latest due day.

- **Due day**: the day of the work plus the shortest interval of the crops that still grow there. The interval comes from the plant catalog ([plant.md](plant.md): `watering.frequency`). Without an interval, nothing is planned. The day can be already past.
- **Later work, for an entry written by hand**: if the log already holds a later watering of the same bed or crops, the day is counted from the latest one when the system has not reacted to any of them, and nothing is planned when it has reacted to one. So the order of the reactions does not matter, and an entry written out of order never moves the agenda back.
- **Later work, for a completion**: the day is always counted from the latest watering of the same bed or crops, also when the system already reacted to it. The reminder that is closed can be the one planned by that later watering, and the bed would be left without a next one. For example, a bed that needs water every week was watered on Monday 7, and its reminder of Monday 14 is completed with the day Sunday 6: the log holds Sunday, and the next watering is on Monday 14.
- **Nothing is planned** when a pending watering for the same bed or crops is due after the day of the work, whoever made it, or when the bed is deleted or no crop of the set grows.
- **Bed without crops**: its pending watering stays in the agenda (§6) and a logged watering completes it, but plans no other, because no crop gives an interval. If the last crop leaves while the system reacts, the next watering is planned only if the reaction read the crop before it left, and then it stays pending. Planning waterings for empty beds is a proposal ([Iteration 82c](../../roadmap.md#iteration-82c-proposal-unscheduled-keep-watering-beds-without-crops)).
- **Sets**: the next reminder holds only the crops that still grow, with one reminder per bed when they now live in several.

### 5.4 Recoveries

A `recovery` dismisses the pending `treatment` reminders that name its anomaly and that the entry covers, whatever their due day and whoever made them (`resolutionCode: 'anomalyRecovered'`, no `dismissedReason`). It reaches **only the bed or the crops that the entry names**, by the rule of §5.1: the recovery of A and B leaves the treatment of A and C, and one that names every living plant of a bed dismisses the treatment of the bed. An anomaly gone from several beds needs one entry per bed. It plans nothing. A treatment that the gardener reopens stays pending until a new recovery is logged. Deleting the recovery can bring back the treatments that it dismissed (§5.5).

### 5.5 Deleted entries

By default, deleting an entry undoes nothing: the reminders that it completed, dismissed or planned stay as they are. Since [Iteration 80c](../../roadmap.md#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together), whoever deletes it can choose that the reminders that it closed go back to pending.

- **Asking first**: `GET /api/v1/cultivation-log-entries/{id}/deletion-preview` answers `{ reopenableReminders }`: the reminders still closed by that entry that the person can change, by `scheduledDate` and `id`. An empty list means that there is nothing to choose. It is open to whoever can delete the entry.
- **Choosing**: `DELETE /api/v1/cultivation-log-entries/{id}?reopenReminders=true` deletes the entry, reopens all of those reminders with the rules of §3.3 and deletes their untouched next waterings (§3.3.2), in one transaction. The choice is for all of them together. Without the parameter, or with `false`, no reminder changes.
- **Closed** is completed or, by a recovery, dismissed. It counts for an entry written by hand and for one that a completion recorded. Of a harvest with several species, the entries of the others stay in the log.
- **Still closed by it**: a reminder that was reopened and closed in another way since is not reopened.
- What was closed before the system kept this link, or by a worker of version 2.4.0, is never offered.

An entry deleted before the system reacts to it does nothing. An id recorded again after a deletion is another entry.

### 5.6 Known limits

- The entry of a transplant or a pricking out completes only a reminder that needs one crop: that of one crop, or of a set whose others are dead, harvested or removed. The move itself completes that of several crops that moved together, also when they are of several species and the log has one entry for each (§6 rule 3). That of a whole bed is always completed by its status.
- A person can still record by hand, as a transplant, a move to a seedbed. The log then has two lines for it, and the transplant completes its reminders as today.
- A crop pricked out and transplanted on the same day counts as moved twice. A reminder to transplant several plants, due up to 7 days later, then stays pending. The same happens to one to prick out several plants when they went first to another garden bed that day. The gardener completes it by its status.
- A kept reminder to thin names plants that are already removed. The front end shows it without a link to them.
- A set of two crops has two transplant reminders, one due and one due within 7 days. If one crop is removed before the entries of the move are processed, each reminder is left with one crop and the second one can be completed too. The gardener reopens it.
- A harvest entry is of one species, for a bed and for a set, so entries written by hand never complete the harvest reminder of a bed or a set where several species grow. The gardener closes it by its status. If the harvest is not in the log yet, completing the reminder with its species records it (§3.3.1).
- What counts is the order in the application. If the watering of 9 lettuces is recorded first and the tenth is removed afterwards, the watering of the bed stays pending. If the removal comes first it is completed, even if the tenth was never watered.
- A crop that moved to another bed after the day of the work is still needed for the reminder of the bed that it left, because a move keeps its day and not its instant. An entry for the whole bed completes it.
- If the same crops were already recorded on that day, before another one was removed, a second entry does not complete a reminder due up to 7 days later. The gardener completes it by its status.
- The system does not know since when a crop is dead or harvested. If one that the entry does not name is removed after the recording and before the system reacts, it counts as needed and the reminder stays pending. The gardener completes the reminder by its status.
- If crops are watered in one bed, moved to another on the same day and recorded again there, the first work also counts for the reminder of the new bed. A reminder due up to 7 days later then stays pending.
- An entry corrected with another day, or more than 35 days after the first one, counts as the first work of its day. It can complete a reminder due up to 7 days later. The gardener reopens it.
- The memory of the logged work grew from 14 to 35 days with [Iteration 51f](../../roadmap.md#iteration-51f-never-lose-a-domain-event-in-silence), but what was already forgotten does not come back (accepted on 2026-12-24). During the 21 days after that deployment, logging an old watering, older than another one logged 14 to 35 days before, can plan one watering too many. The gardener dismisses it.
- Two waterings of different days sent within milliseconds (accepted on 2026-12-20): the next one can be counted from the earlier day, so it can be due some days early. The next logged watering corrects it.
- Two copies of the worker that handle at the same instant a watering of a bed and one of some crops of it, both of one day, with a reminder for those crops planned between the two (accepted on 2026-12-20): neither plans the next watering of those crops until the gardener plans one.
- Two waterings of the same bed or crops, both overdue and completed with their work at the same instant: neither sees the other, so each can plan the next one. The client sends several completions one after another, and the gardener dismisses the extra one.
- Undoing a completion (§3.3.2) does not erase the memory of its day. If the same work is then written by hand for that day, it completes a reminder due on or before it, but not one due up to 7 days later. Completing the reminder itself always works.
- The move of several plants closes their `transplant` or `prickingOut` reminder by itself, not through its entry. Deleting the entry of the move offers nothing to reopen.
- An entry deleted at the same instant that the system reacts to it can leave its reminder completed. The gardener reopens it.
- While the APIs 2.4.0 and 2.5.0 run together, during the minutes of a deployment, the old one can reopen a reminder that the new worker closed, and it leaves the link to the entry behind. If a move of its crops completes that reminder later, the old link counts again: deleting the old entry with the choice to reopen would also reopen the reminder. It can only begin in those minutes, and the gardener completes the reminder by its status.
- Entries recorded before this reaction existed announced nothing, so they change no reminder.

---

## 6. CASCADING INVALIDATION RULES

To protect data consistency and avoid ghost alerts, the system enforces automatic, database-level cascades:

1. **PlantInstance Soft-Deletion `[CURRENT STATE (Done in [Iteration 81](../../roadmap.md#iteration-81-dismiss-reminders-on-plantinstance-deletion), sets in [Iteration 82b](../../roadmap.md#iteration-82b-reminders-for-a-set-of-crops-in-one-bed))]`:**
   - When a gardener removes a crop, alone (`DELETE /api/v1/plant-instances/{id}`) or in a batch (`DELETE /api/v1/plant-instances/batch`), for any reason, the removal stages one `plant-instance.removed` event per crop in its own transaction ([event-bus.md](event-bus.md)). A refused removal stages nothing, and the removal answer is unchanged.
   - The consumer `crop-removed-reminder-dismissal` (consumer worker) loads the owner's pending reminders whose set holds that crop through `reminders_userId_plantInstanceIds_status_scheduledDate` and applies `Reminder.releaseCrops([crop], 'instanceRemoved')` to each. A set left with other crops **shrinks**: the crop leaves it, the order of the rest is kept, the reminder stays pending, `metadata.updatedAt` at the consumer's clock, `metadata.updatedBy: 'system'`, version + 1. A set whose last crop leaves is **dismissed**: `status: 'dismissed'`, `resolvedAt` and `metadata.updatedAt` at the consumer's clock, `metadata.updatedBy: 'system'`, version + 1, no `dismissedReason`, and the set keeps that last crop. A `thinning` is the exception ([Iteration 72f](../../roadmap.md#iteration-72f-more-kinds-of-work), `Reminder.settleCrops`): when no crop of its set is left and one of those removed last was removed as `thinned`, it stays pending with the crops of that last removal. Every change goes through the aggregate and the version-guarded diff write (no `$pull`). Completed and dismissed reminders are never loaded, so they stay as they are. The reminder is found by crop and owner, never by bed, so one that a simultaneous transplant left in another bed (rule 3) is dismissed too.
   - The effect is applied once per event (`processed_events` claim in the same transaction). A batch removal of N crops of one set delivers N events about the same reminder: each one that finds the reminder changed since it read it (another removal, or the gardener) makes the transaction conflict: the unit of work retries it and, if the conflict persists, the event goes back to the retry flow (`DomainConcurrentModificationException` is retryable), which re-reads it and skips it once it is no longer pending. After the dismissal the gardener keeps full control (§3.7): adding a `dismissedReason` keeps the code, reopening or completing removes it, and nothing dismisses it again.
   - Not covered here: crops retired by the bed deletion cascade do not announce `plant-instance.removed`; they leave their sets with the bed (rule 2, `bedRemoved`). Marking a crop `harvested` or `dead` without removing it changes no set. No backfill for crops removed before this iteration.

2. **Bed Deletion or Empty Bed `[CURRENT STATE (Done in [Iteration 82](../../roadmap.md#iteration-82-dismiss-reminders-on-bed-deletion), sets in [Iteration 82b](../../roadmap.md#iteration-82b-reminders-for-a-set-of-crops-in-one-bed))]`:**
   - **Deletion.** `DELETE /api/v1/beds/{id}` stages `bed.deleted` in its own transaction ([event-bus.md](event-bus.md)); a refused deletion stages nothing and the answer is unchanged. The consumer `bed-deleted-reminder-dismissal` (consumer worker) applies `dismissBySystem('bedRemoved')` to the owner's pending bed reminders of that bed (`scope: 'bed'`, through `reminders_userId_bedId_status_scheduledDate`) and releases the crops that went away with the bed from every pending crop reminder holding any of them, whatever its bed (by crop, through `reminders_userId_plantInstanceIds_status_scheduledDate`), with `Reminder.releaseCrops(retired, 'bedRemoved')`: a set whose remaining crops all went away is dismissed with `bedRemoved`, keeping its set as it was; a set still holding a crop that is elsewhere (moved out before the deletion) shrinks to it, as in rule 1. A crop went away with the bed when its current bed is the deleted one and it is still active or was removed at or after the deletion instant (the crop cascade and the reconciliation sweep stamp it with the deletion instant). So the dismissal does not depend on whether the crop cascade has run, and crops the cascade misses and the sweep retires later are covered. A crop moved out before the deletion stays in its sets; a crop moved in leaves the sets planned in its earlier bed. Last, it dismisses with `bedRemoved` every pending crop reminder of that bed whose crops had all been removed before the deletion, at least one of them as `thinned`, whatever its type: a `thinning` kept by rule 1. With no thinned crop, the event of the removal is only late, and rule 1 dismisses the reminder when it arrives.
   - **Emptying.** A bed is emptied when a crop leaves it, removed (`plant-instance.removed`, whose payload names the crop's `bedId` and removal `reason`) or moved out (`plant-instance.transplanted`, `fromBedId`), and no active crop remains. The consumer `bed-emptied-reminder-dismissal` judges the bed when it processes the event: if the bed is no longer active it does nothing (a deleted bed is not emptied: its reminders belong to the deletion, whatever the order of events); if an active crop remains, including one only marked `harvested` or `dead` without being removed, it does nothing. Otherwise it applies `dismissBySystem('bedEmptied')` to the bed's pending bed reminders that were created before the bed was emptied (`Reminder.wasPlannedBefore(occurredAt)`, so an event that arrives late never dismisses a reminder created after it) and whose type needs a crop: `pruning`, `treatment`, `harvest`, `staking` and `thinning` (`CROP_DEPENDENT_REMINDER_TYPES`, `Reminder.dependsOnCrops()`). If a thinning emptied the bed (the event has `reason: 'thinned'`, or a crop of the bed was removed as `thinned` at that instant or later), its pending `thinning` reminders are kept. `watering` stays pending because the soil needs care also without crops (decision of the owner, 2026-12-25; until then it was dismissed too). `fertilization`, `rotation`, `transplant`, `prickingOut`, `weeding`, `mulching`, `soilPreparation` and `sowing` do not need the crops that left and stay pending; a type added later is not crop-dependent unless it is added to the list. A crop's own reminders are never touched by the emptying (rule 1 applies to a removed crop; a moved crop takes them with it, rule 3). A batch removing or moving every crop of a bed delivers one event per crop: the first that finds the bed empty dismisses, the rest find nothing pending of those types. **Accepted exception (2026-12-24):** if the event arrives late and the bed already holds crops again, no reminder is dismissed, so a pruning, treatment or harvest planned for the old crops can stay. The gardener dismisses it.
   - Both write as rule 1 does: `status: 'dismissed'`, `resolvedAt` and `metadata.updatedAt` at the consumer's clock, `metadata.updatedBy: 'system'`, version + 1, no `dismissedReason`; completed and dismissed reminders are never loaded. Each effect is applied once per event, a concurrent change goes back to the retry flow, and the gardener keeps full control after the dismissal (§3.7): adding a reason keeps the code, reopening or completing removes it, and the same event never dismisses it again.
   - Not covered: no backfill for beds deleted or emptied before this iteration, waterings dismissed with `bedEmptied` before 2026-12-25 stay dismissed until the gardener reopens them, and a reopened reminder is only dismissed again by a later deletion or emptying.

3. **Transplanted Crops `[CURRENT STATE ([Iteration 94e](../../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations))]`:**
   - **Placement rule** (`Reminder.followCrops`). The crops of the set are grouped by the bed where each one is now, or last stood if it was removed. If any crop grows, the groups without a growing crop leave the reminder. The original stays in its bed if a group remains there; if not, it goes with the first growing crop of the set. Each other group becomes a new reminder, a **part**. If neither the bed nor the set changes, nothing is written. A bed reminder never moves.
   - **Parts.** A part has a new id and copies the day, type, notes, `notesByOther`, anomaly, origin, cause, deferral and the creation data. Its version is the next one of the original, not `0`, so it looks like a reminder that moved whole. Parts that meet again in one bed are not joined.
   - **When.** `POST /api/v1/plant-instances/transplant` applies the rule in its own transaction, through the port `CropMoveFollower` of `PlantInstances`, which `RemindersFollowCrops` implements. Reminders and crops move together or not at all. A reminder that someone changes at the same time makes the transaction repeat with the new data, and answers `409` if it never stops changing. Finished reminders are not read. A reopening applies the same rule (§3.3).
   - **The move is the planned work.** Among the pending reminders of the crops that moved, for sets of several crops, a move to a seedbed looks at those of type `prickingOut` and any other move at those of type `transplant`. It completes every one due on or before its day. If there is none, it completes the first one due 1 to 7 days later, unless every crop had already moved on that day. This is the rule of §5.2, with `resolutionCode: 'actionLogged'`. A move to a seedbed completes no `transplant` reminder, and any other move no `prickingOut` one. The crops that did not move keep theirs pending. A reminder of one crop, also a part of one, is left to the log entry of the move (§5), and so is that of a set where some crop did not move, which the entry completes when the others are not needed. So each reminder has one reaction.
   - **Repair.** The consumer `crop-transplanted-reminder-alignment` reacts to `plant-instance.transplanted`. It places the pending reminders of the crop that are in another bed, and completes none. It normally finds nothing to do.
   - **Accepted window (2026-12-27):** a reminder that is created, reopened or planned by the system in the same instant as the transplant of its crop can be left in the old bed, where an editor could see it, or not see it, by mistake. The consumer corrects it when it processes the move. If it was saved even later than that, the next move of the crop corrects it.
   - **Who signs.** `metadata.updatedBy` is `system` in a move, a division, a completion by the move and a repair. In a reopening it is the person who reopened, also in the parts.
   - Reminders of crops that moved before this iteration: the count in production of 2026-12-28 found none in another bed, so no migration corrects them. The count is repeated just before and just after the release.

4. **Handovers `[CURRENT STATE ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden))]`:**
   - No reminder passes to the new owner. In the account of the giver, the rules above do the work, because a handover announces what a removal and a deletion announce: `plant-instance.removed` per crop, and `bed.deleted` for a container.
   - Loose crops leave their pending sets, and a set without crops is dismissed with `instanceRemoved` (rule 1). A bed left without crops is an emptied bed (rule 2).
   - The reminders of a container are dismissed with `bedRemoved` (rule 2), and those of its crops with `instanceRemoved` or `bedRemoved`, whichever event arrives first.
   - Completed and dismissed reminders stay as they were.

---

## 7. METEOROLOGICAL ADAPTABILITY & REDIS CACHING

Reminders dynamically adapt to local weather forecasts and geographic contexts without compromising performance:

### 7.1 Geographic & Temporal Inheritance

Beds immutably inherit and store their `postalCode`, `country`, `hemisphere`, and `timezone` from the User's profile at the exact moment of creation (as defined in `bed.md`).

**Local Time Anchoring `[TARGET STATE]`:** Reminders use an absolute `ISODate` for backend storage. However, agricultural tasks are strictly diurnal. To prevent alerting a user in the middle of the night, the Reminders Engine retrieves the `timezone` (e.g., `'America/Argentina/Buenos_Aires'`) directly from the target `Bed` aggregate. It uses this historically-anchored timezone to shift the generated `scheduledDate` to the correct local morning hour (e.g., 08:00 AM local time) before converting it back to UTC for storage and execution. This guarantees that if a user relocates to another country and updates their profile, their older established gardens remain completely unaffected.

### 7.2 Redis Cache Policies

All technical specifications of these caching mechanisms (such as TTLs, serialization, and memory fallback behaviors) are defined centrally in **Module: Persistence (persistence.md)** to prevent spec duplication.

### 7.3 Climatic Rain Silencing & Promise Deduplication

- **Check `[TARGET STATE (Pending [Iteration 83](../../roadmap.md#iteration-83-integrate-open-meteo-forecasts-with-redis-geohash))]`:** Before displaying active watering reminders, the system checks cached weather reports. To prevent external API rate-limit exhaustion of Open-Meteo while preserving accurate local climate profiles, weather forecasts MUST be cached in Redis using a GeoHash key of exactly **length 5** (representing a spatial bounding box of approximately **4.8 km x 4.8 km**). This GeoHash length guarantees a high cache hit-rate across neighboring urban gardens while keeping the climatic resolution agronomically accurate.
- **Thundering Herd Protection (Promise Deduplication) `[TARGET STATE (Pending [Iteration 84](../../roadmap.md#iteration-84-implement-promise-deduplication-for-weather-fetching))]`:** To prevent thousands of simultaneous reminders scheduled at the exact same hour from triggering a mass concurrent fetch to Open-Meteo (if the Redis cache has expired), the system employs **Promise Deduplication (Lazy Fetching)**. If Redis is empty, the first Node.js thread initiates the API call and stores the pending `Promise` in a local memory Map. All subsequent concurrent requests for the same GeoHash will `await` this identical Promise, resulting in only 1 actual HTTP request to Open-Meteo, shielding the external API from rate limits.
- **Rule `[TARGET STATE (Pending [Iteration 85](../../roadmap.md#iteration-85-delay-irrigation-reminders-based-on-precipitation))]`:** If local precipitation exceeds a configurable threshold (e.g., 5mm of rain in the last 24h or forecasted for the next 12h), the system automatically delays the pending reminder: it moves `scheduledDate` and records `deferral: { originalDate, reason: 'rain' }` (§3.7). It never dismisses it, so a watering is never lost silently.
- **Protected Environment Bypass `[TARGET STATE (Pending [Iteration 86](../../roadmap.md#iteration-86-bypass-rain-delays-for-indoorgreenhouse-beds))]`:** This meteorological check is strictly **bypassed** under the centralized **Protected Environment Bypass Rule (spatial.md Sec. 5.4.1)** for `'indoor'` or `'greenhouse'` Bed environments. These protected crops are isolated from external precipitation and must never have their watering schedules silenced.
- **Resilient Fallback:** If Open-Meteo or Redis is unreachable, the system silently falls back to the standard static calendar schedule, ensuring continuous operation.

### 7.4 Phytosanitary Meteorological Risk Integration `[TARGET STATE (Pending [Iteration 84r](../../roadmap.md#iteration-84r-proposal-weather-driven-treatment-reminders))]`

The Reminders Engine turns the crop risks of the location's anomaly outlook ([location.md §3.1](location.md), Iteration 84i) into preventive crop-care tasks. It reads the outlook's per-entry `attention`, `affectedCrops` and `remedies`; it computes no risk of its own.

- **Trigger Conditions**: when an entry's `attention` reaches the top level settled in specify for a living crop:
  - Generates a preventive `Reminder` of type `'treatment'` with `origin: 'system'`, the entry's `anomalySlug` and `cause: { kind: 'anomalyRisk', outlookEntry }` (`emergenceWindow` or `weatherRisk`, §3.7; `weatherRisk` was `favourableConditions` until Iteration 84aa, renamed in stored reminders by a migration that also raises their version, so cached representations revalidate).
  - Sets `scope` to `'crops'` with the affected crops of the bed (one or more) as `plantInstanceIds`, or `'bed'`; which one is settled in specify.
  - Its notes name the anomaly and its `remedies`, preventive first. Never from `GardenInput.targets`, which holds display names, not anomaly slugs.
  - Creates none while a pending `treatment` reminder for the same anomaly and crop or bed exists, whoever made it.
- **Protected Environment Boundary**: crops in `indoor` beds never appear in `affectedCrops`, so they get no treatment reminder.
- **Lifecycle & Dismissal**:
  - If the attention drops before the scheduled day, the pending reminder is dismissed with `resolutionCode: 'riskSubsided'`.
  - Logging a `recovery` from the anomaly dismisses the pending treatment reminders that the entry covers, with `resolutionCode: 'anomalyRecovered'` (§5.4). Other beds keep theirs.

---

## 8. SYSTEM BOUNDARIES

- Reminders depend on: `Auth`, `Bed`, `PlantInstance` (its reads, and the port `CropMoveFollower` that a transplant calls), `Events`, the cultivation log (the entry that was announced and the later ones, §5, and the entries that a completion writes, replaces or deletes, §3.3.1 and §3.3.2, and the port `EntryDeletionFollower` that the deletion of an entry calls, §5.5) and the plant catalog (the watering interval, §5.3). The log, the catalog and the crops do not depend on the reminders.
- The domain layer is pure; scheduling intervals and weather logic are computed via pure domain services.
- Integration with Redis, Open-Meteo, and database transactions is isolated within the infrastructure layer.
