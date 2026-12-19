# MODULE: REMINDERS SYSTEM

version: 1.7.0
source-spec: v1.5.0
status: evolving

---

## 1. PURPOSE

This module defines the explicit, stateful and persisted care tasks of MiBancal.

A gardener plans care tasks (watering, fertilization, pruning, crop rotations…) for a bed or for one living crop, marks them as done or dismissed, and reads them back as an agenda. The aggregate and its CRUD are delivered ([Iteration 79](../../roadmap.md#iteration-79-implement-stateful-reminder-aggregate-and-crud)). Its final shape, which lets the system say that it made, moved or closed a reminder and why, and links a treatment to the anomaly it fights (§3.7), is delivered as an amendment of the same iteration. Generating, rescheduling and cancelling reminders automatically from events, weather and risks is still target state (§5–§7).

---

## 2. CORE CONCEPT

Unlike on-the-fly calculated warnings, a **Reminder** is a concrete, stateful, and persisted domain entity.

### 2.1 Performance Rationale

Persisting explicit reminder records (with statuses: `pending`, `completed`, `dismissed`) guarantees O(1) performance when rendering user dashboards and agenda views, completely avoiding heavy, real-time recalculation of agronomic schedules over hundreds of crop instances. The agenda is read from stored documents through indexed queries (§3.6); nothing is recomputed on read.

---

## 3. DATA MODEL

### 3.1 Reminder (Aggregate Root)

Each Reminder is owned by one user and anchored to one of their beds, or to a set of crops in that bed.

- `id`: UUID, sent by the client on creation; a reused id → `409`.
- `userId`: UUID, the owner. Set from the authenticated user, never from the body.
- `scope`: `'bed'` | `'crops'` (§4).
- `bedId`: UUID of the anchoring bed.
- `plantInstanceIds`: the crops the reminder covers, 1 to 1000 distinct UUIDs, in the order sent at creation less the crops released since (§6). Present exactly when `scope` is `'crops'`; a bed reminder has no such field at all. A single plant is a set of one. Never empty: a reminder dismissed because its crops left keeps the last ones.
- `type`: `'watering'` | `'fertilization'` | `'pruning'` | `'treatment'` | `'rotation'` | `'harvest'` | `'transplant'`.
- `scheduledDate`: the calendar day the task is due (`YYYY-MM-DD`), with no time of day. A day already past is accepted.
- `status`: `'pending'` | `'completed'` | `'dismissed'`.
- `resolvedAt`: instant the reminder was completed or dismissed, stamped by the server. Present exactly when `status` is not `'pending'`.
- `dismissedReason`: free text, trimmed, 1–200 characters. Present only when `status` is `'dismissed'`, and optional then.
- `notes`: free text, trimmed, 1–1000 characters, optional.
- `origin`: `'user'` | `'system'`, who made the reminder. Always present (§3.7).
- `anomalySlug`: slug of the anomaly a `treatment` fights. Optional; never changes (§3.7).
- `cause`: why the system made the reminder. Present exactly when `origin` is `'system'` (§3.7).
- `deferral`: `{ originalDate, reason }`, present only when the system moved `scheduledDate` (§3.7).
- `resolutionCode`: present only when the system completed or dismissed the reminder (§3.7).
- `metadata`: audit metadata (`createdAt`, `createdBy`, `updatedAt`, `updatedBy`).
- `version`: optimistic-concurrency version, exposed as a strong `ETag`. A matching `If-None-Match` on `GET /api/v1/reminders/{id}` answers `304`.

No field is ever stored or answered as `null`: an optional field without a value is left out. The scope, bed and set never change after creation, except that the system takes removed crops out of the set (§6); no operation adds a crop.

### 3.2 Creation rules

- The bed must be one of the owner's active beds; otherwise `404` (missing, foreign or soft-deleted). Seedbeds and indoor beds are accepted.
- For a crop reminder, `plantInstanceIds` holds 1 to 1000 distinct UUIDs (`400` otherwise: key `plantInstanceIds` for an empty or too long list, `plantInstanceIds.<index>: is repeated` for each repeat after its first occurrence). The bed is checked first; then the set is read in one query and every crop must be one of the owner's active crops (`404` when missing, foreign or removed, `not found`), live in the named bed (`400`, `must live in the reminder bed`) and still grow (`409` when harvested or dead, `no longer grows: it is harvested or dead`). The kinds are checked in that order and the first kind found is the answer, naming every crop of that kind as `plantInstanceIds.<index>` (its position in the sent set) and no crop of the other kinds. Crops of several species may share a set.
- These checks run at creation only. A reminder whose crops are later removed or harvested, or whose bed is later soft-deleted, can still be read, resolved, reopened and deleted.
- A new reminder is `pending`, at version `0`, with `origin: 'user'`.
- `anomalySlug` is accepted only with `type: 'treatment'` and must name an active anomaly (`400` otherwise). The bed and crop checks run first, so a foreign bed still answers `404`.

### 3.3 State changes and edits

One `PATCH /api/v1/reminders/{id}` (JSON Merge Patch, `If-Match` required) carries both state changes (`status`, `dismissedReason`) and edits (`scheduledDate`, `type`, `notes`). It is applied in a fixed order: reopen, details, resolve, reason.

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
- **System traces**: moving `scheduledDate` to another day removes `deferral`; the same day keeps it. A real status change (complete, dismiss, reopen) removes `resolutionCode`; the current status again keeps it. Changing only the reason keeps it.
- **Immutable fields**: `scope`, `bedId`, `plantInstanceIds`, `userId`, `resolvedAt`, `version`, `origin`, `anomalySlug`, `cause`, `deferral` and `resolutionCode` in the body → `400`.
- A request that changes nothing keeps the version.

### 3.4 Deletion

`DELETE /api/v1/reminders/{id}` with `If-Match` removes the reminder for good, whatever its state (`204`). It is a hard delete, guarded by the version: a stale version → `412` and the reminder stays.

### 3.5 Agenda

`GET /api/v1/reminders` lists the owner's reminders, paginated, with no `ETag`:

- filters `status`, `type` (`eq`/`in`), `bedId`, `anomaly` (`eq`/`in`), the crop filter `filter[plantInstanceIds][has]` (reminders whose set holds the crop) or `filter[plantInstanceIds][hasAny]` (holds any of the crops, each reminder once; the list operators of [query-dsl-contract.md](query-dsl-contract.md)), the retired `filter[plantInstanceId]` being refused as an unknown field, and the due-day range `filter[scheduledDate][gte|lte]`, both bounds included, one bound or both ([query-dsl-contract.md §4.4](query-dsl-contract.md)); a start after the end gives an empty page;
- sorted by `scheduledDate` (ascending when no `sort` is given, `desc` on request), with `_id` breaking ties in the same direction, so reminders due on the same day keep a stable order across pages.

A reminder of another user answers `404` everywhere and never says whether it exists.

### 3.6 Collection `reminders`

Created by the DDL-only migration `20261202120000-create-reminders-collection.js` (no seed data; `up` safe to rerun, `down` drops the indexes and keeps the collection).

- **Document**: `_id`, `userId`, `bedId` and, for a crop reminder, `plantInstanceIds` (an array) as UUID binaries; `scope`, `type`, `status`, `origin` and `scheduledDate` (`YYYY-MM-DD`) as strings; `resolvedAt` as a BSON date; optional `dismissedReason`, `notes`, `anomalySlug`, `cause` (its `previousReminderId` as a UUID binary), `deferral` (`originalDate` as `YYYY-MM-DD`) and `resolutionCode`; `metadata`; `version`. Absent values are left out, never stored as `null`.
- **`reminders_userId_status_scheduledDate`** `{ userId: 1, status: 1, scheduledDate: 1, _id: 1 }`: serves the agenda filtered by state ("pending this week"), with its sort.
- **`reminders_userId_scheduledDate`** `{ userId: 1, scheduledDate: 1, _id: 1 }`: serves the agenda with no state filter, with its sort.
- **`reminders_userId_anomalySlug_status_scheduledDate`** `{ userId: 1, anomalySlug: 1, status: 1, scheduledDate: 1, _id: 1 }`, partial on `{ anomalySlug: { $exists: true } }`: serves `filter[anomaly]`, with or without a state filter. Created by the DDL-only migration `20261202130000-create-reminders-anomaly-index.js` (`up` reconciles it by name, comparing key and partial filter; `down` drops it). The `scheduledDate, _id` suffix, added to the decided `{ userId, anomalySlug, status }`, lets the outlook's query (several anomalies, pending, by due day) take its sort from the index; only linked reminders enter it.
- **`reminders_userId_plantInstanceIds_status_scheduledDate`** `{ userId: 1, plantInstanceIds: 1, status: 1, scheduledDate: 1, _id: 1 }`, multikey, partial on `{ plantInstanceIds: { $exists: true } }`: serves the crop reactions (the owner's pending reminders whose set holds any of some crops, §6 rules 1 and 2) and the agenda's `filter[plantInstanceIds][has|hasAny]` with or without a state filter. Created by the migration `20261209121000-replace-reminders-crop-index.js` (`up` reconciles it by name, comparing key and partial filter, and drops the single-crop index `reminders_userId_plantInstanceId_status_scheduledDate` of `20261208120000-create-reminders-crop-index.js`; `down` restores it). Only crop reminders enter it.
- **Conversion**: the schema migration `20261209120000-reminders-crop-sets.js` turned every stored `scope: 'instance'` reminder into `scope: 'crops'` with `plantInstanceIds: [<its crop>]`, version + 1, `metadata.updatedBy: 'system'` (so cached representations revalidate). Its `down` refuses, changing nothing, while any set holds more than one crop.
- **`reminders_userId_bedId_status_scheduledDate`** `{ userId: 1, bedId: 1, status: 1, scheduledDate: 1, _id: 1 }`, not partial (every reminder has a bed): serves the bed dismissals (the owner's pending reminders of one bed, §6 rule 2) and the agenda's `filter[bedId]`. With a state filter the agenda takes its sort from the index; without one `status` stays unbounded, so the bed's reminders are read from the index and sorted in memory, a sort over one bed's reminders only. `status` stays before `scheduledDate` on purpose, so the dismissals never read a bed's resolved history. Created by the DDL-only migration `20261208130000-create-reminders-bed-index.js` (`up` reconciles it by name, comparing key and partial filter; `down` drops it).

### 3.7 Final shape: origin, anomaly, cause, deferral and system resolution

Delivered as an amendment of [Iteration 79](../../roadmap.md#iteration-79-implement-stateful-reminder-aggregate-and-crud), decided on 2026-12-02 so that the front end builds the reminder views once, before any automatic behaviour (§5–§7) exists. This is only shape and validation. The aggregate has the system operations (plan with a cause, defer, resolve with a code), stamped with the actor `system`, but only tests and seeders call them until Iterations 80–85.

**Fields**

| Field            | Presence                                                 | Written by                | Values                                                                                                                    |
| :--------------- | :------------------------------------------------------- | :------------------------ | :------------------------------------------------------------------------------------------------------------------------ |
| `origin`         | always, always stored                                    | server                    | `'user'` (every `POST`) \| `'system'`                                                                                     |
| `anomalySlug`    | optional; only with `type: 'treatment'`                  | user on `POST`, or system | kebab-case slug of an anomaly                                                                                             |
| `cause`          | exactly when `origin` is `'system'`                      | system                    | `{ kind: 'anomalyRisk', outlookEntry: 'emergenceWindow' \| 'weatherRisk' }` \| `{ kind: 'followUp', previousReminderId }` |
| `deferral`       | only when the system moved `scheduledDate`               | system                    | `{ originalDate: 'YYYY-MM-DD', reason: 'rain' }`                                                                          |
| `resolutionCode` | only when the system completed or dismissed the reminder | system                    | completed: `actionLogged`; dismissed: `anomalyRecovered`, `instanceRemoved`, `bedRemoved`, `bedEmptied`, `riskSubsided`   |

Who writes each code: `actionLogged`, `anomalyRecovered` and `cause.followUp` (Iteration 80); `instanceRemoved` (81); `bedRemoved` and `bedEmptied` (82); `cause.anomalyRisk` and `riskSubsided` (84r); `deferral` with `rain` (85).

**Rules**

- **Anomaly link**: `anomalySlug` names the anomaly a treatment addresses, whoever planned it. On `POST` it is accepted only with `type: 'treatment'` (otherwise `400`) and must name an **active** anomaly (otherwise `400`, as for a plant's anomaly list, [plant.md §7.5](plant.md#75-plant--anomalies-susceptibility)). It never changes afterwards, like the scope, bed and set. Retiring an anomaly is not refused because reminders name it: a reminder keeps the slug.
- **Origin and cause**: `origin` is `'user'` for every reminder created through the API. A system reminder always carries a `cause`; a user reminder never does.
- **No recurrence rule**: each repetition is its own reminder, completed or dismissed on its own. The system creates the next one with `cause: { kind: 'followUp', previousReminderId }`. A "recurring treatment" is the chain of `treatment` reminders of one `anomalySlug`. A user-defined repetition rule is not planned; it would be a new optional field.
- **Deferral**: `originalDate` is the due day the reminder had before the first system deferral and is kept across later ones. A user change of `scheduledDate` to another day removes `deferral`, since the user's day takes over. Resolving or reopening keeps it.
- **System resolution**: the system never writes `dismissedReason`, which stays the user's free text. Any status change made by the user (complete, dismiss, reopen) removes `resolutionCode`; asking for the current status again changes nothing. A user may add a `dismissedReason` to a reminder the system dismissed; both are then shown.
- **Editing**: on a system reminder the user can resolve, reopen, reschedule, edit the notes and delete, as on their own. `type` cannot change (`409`) on a reminder that is system-made or carries an `anomalySlug`, because its cause and anomaly depend on it.
- **Client writes**: `origin`, `cause`, `deferral` and `resolutionCode` in a `POST` → `400`; those and `anomalySlug` in a `PATCH` → `400` (strict validation, like the other immutable fields).
- **System scope**: automatic rules (§5–§7) act only on pending reminders.
- **List**: `filter[anomaly][eq|in]` (one slug, or 1 to 200 as every list filter) with every other list rule. The slug is matched as stored, without checking the catalog, as on `GET /api/v1/plants`. The outlook uses it with `filter[status][eq]=pending` to show "a treatment is already planned".
- **Forward compatibility**: clients treat an unknown `cause.kind`, `outlookEntry`, `deferral.reason` or `resolutionCode` as unavailable (show it as "made / moved / closed by the system" without detail), as in the outlook ([location.md §3.1](location.md#31-anomaly-outlook-iterations-84g-84h-84i-and-84y)). These lists may grow without a new version. `origin` is a closed pair.
- **Storage**: `origin` always stored; the other four only when they have a value, never `null`. `cause.previousReminderId` is a UUID binary, `deferral.originalDate` a `YYYY-MM-DD` string. A DDL-only migration adds the by-anomaly index `{ userId: 1, anomalySlug: 1, status: 1, scheduledDate: 1, _id: 1 }` restricted to documents that carry `anomalySlug` (§3.6); the Iteration 79 migration is left as it ran. The local `reminders` collection held 0 documents on 2026-12-02, so no backfill is needed.

---

## 4. EXPLICIT TARGET SCOPE (NO MAGIC NULLS)

To maintain clear domain interfaces, every Reminder features an explicit `scope` field:

1. **Crops Scope (`scope === 'crops'`):**
   - Target: a set of 1 to 1000 physical crops, of one or several species, all living and growing in the reminder's bed when the reminder is planned (one plant, every carrot of the bed, or a selection on the plan).
   - `plantInstanceIds` is mandatory, never empty and holds no repeated id; its order is the order sent.
   - The set only shrinks, as its crops are removed (§6); it never grows and is never edited.
   - Replaces the single-crop scope `'instance'` (retired; stored reminders converted to sets of one, §3.6).

2. **Bed Scope (`scope === 'bed'`):**
   - Target: The physical Bed container as a whole.
   - `plantInstanceIds` is absent (never `null`); sending one → `400`.
   - Focuses on overall container care (e.g., general weeding, soil preparation, or bio-stimulant spraying).

System codes written by later iterations go to `resolutionCode`, never to `dismissedReason` (§3.7).

---

## 5. PASSIVE EVENT-DRIVEN TRIGGERS `[TARGET STATE (Pending [Iteration 80](../../roadmap.md#iteration-80-reschedule-reminders-and-cancel-treatments-on-anomaly-recovery-via-kafka-events))]`

Reminders are never generated in isolation. They are passively managed through an event-driven architecture triggered by the chronological logging journal:

- **Creation:** Logging a cultivation `Event` (e.g., watering or fertilizing) completes any matching pending `Reminder` (`resolutionCode: 'actionLogged'`) and automatically schedules the next chronological task based on the plant's advisory intervals, as a new reminder with `origin: 'system'` and `cause: { kind: 'followUp', previousReminderId }` (§3.7; there is no recurrence rule).
- **Deletion:** An entry of the cultivation log never changes, but its owner can delete it ([cultivation-logs.md](cultivation-logs.md) §2). What that does to the reminders it completed or scheduled is settled in Iteration 80; today it does nothing to them.
- **Anomaly Resolution (Recovery):** Logging a `recovery` (anomaly resolved) event explicitly signals the end of a disease or pest cycle. This triggers the Reminders Engine to automatically dismiss every pending `treatment` reminder with that `anomalySlug`, user-made or system-made, with `resolutionCode: 'anomalyRecovered'`, preventing indefinite task loops.

---

## 6. CASCADING INVALIDATION RULES

To protect data consistency and avoid ghost alerts, the system enforces automatic, database-level cascades:

1. **PlantInstance Soft-Deletion `[CURRENT STATE (Done in [Iteration 81](../../roadmap.md#iteration-81-dismiss-reminders-on-plantinstance-deletion), sets in [Iteration 82b](../../roadmap.md#iteration-82b-reminders-for-a-set-of-crops-in-one-bed))]`:**
   - When a gardener removes a crop, alone (`DELETE /api/v1/plant-instances/{id}`) or in a batch (`DELETE /api/v1/plant-instances/batch`), for any reason, the removal stages one `plant-instance.removed` event per crop in its own transaction ([event-bus.md](event-bus.md)). A refused removal stages nothing, and the removal answer is unchanged.
   - The consumer `crop-removed-reminder-dismissal` (consumer worker) loads the owner's pending reminders whose set holds that crop through `reminders_userId_plantInstanceIds_status_scheduledDate` and applies `Reminder.releaseCrops([crop], 'instanceRemoved')` to each. A set left with other crops **shrinks**: the crop leaves it, the order of the rest is kept, the reminder stays pending, `metadata.updatedAt` at the consumer's clock, `metadata.updatedBy: 'system'`, version + 1. A set whose last crop leaves is **dismissed**: `status: 'dismissed'`, `resolvedAt` and `metadata.updatedAt` at the consumer's clock, `metadata.updatedBy: 'system'`, version + 1, no `dismissedReason`, and the set keeps that last crop. Every change goes through the aggregate and the version-guarded diff write (no `$pull`). Completed and dismissed reminders are never loaded, so they stay as they are. The reminder is found by crop and owner, never by bed, so a reminder planned in a bed the crop has since left is dismissed too.
   - The effect is applied once per event (`processed_events` claim in the same transaction). A batch removal of N crops of one set delivers N events about the same reminder: each one that finds the reminder changed since it read it (another removal, or the gardener) makes the transaction conflict: the unit of work retries it and, if the conflict persists, the event goes back to the retry flow (`DomainConcurrentModificationException` is retryable), which re-reads it and skips it once it is no longer pending. After the dismissal the gardener keeps full control (§3.7): adding a `dismissedReason` keeps the code, reopening or completing removes it, and nothing dismisses it again.
   - Not covered here: crops retired by the bed deletion cascade do not announce `plant-instance.removed`; they leave their sets with the bed (rule 2, `bedRemoved`). Marking a crop `harvested` or `dead` without removing it changes no set. No backfill for crops removed before this iteration.

2. **Bed Deletion or Empty Bed `[CURRENT STATE (Done in [Iteration 82](../../roadmap.md#iteration-82-dismiss-reminders-on-bed-deletion), sets in [Iteration 82b](../../roadmap.md#iteration-82b-reminders-for-a-set-of-crops-in-one-bed))]`:**
   - **Deletion.** `DELETE /api/v1/beds/{id}` stages `bed.deleted` in its own transaction ([event-bus.md](event-bus.md)); a refused deletion stages nothing and the answer is unchanged. The consumer `bed-deleted-reminder-dismissal` (consumer worker) applies `dismissBySystem('bedRemoved')` to the owner's pending bed reminders of that bed (`scope: 'bed'`, through `reminders_userId_bedId_status_scheduledDate`) and releases the crops that went away with the bed from every pending crop reminder holding any of them, wherever it was planned (by crop, through `reminders_userId_plantInstanceIds_status_scheduledDate`), with `Reminder.releaseCrops(retired, 'bedRemoved')`: a set whose remaining crops all went away is dismissed with `bedRemoved`, keeping its set as it was; a set still holding a crop that is elsewhere (moved out before the deletion) shrinks to it, as in rule 1. A crop went away with the bed when its current bed is the deleted one and it is still active or was removed at or after the deletion instant (the crop cascade and the reconciliation sweep stamp it with the deletion instant). So the dismissal does not depend on whether the crop cascade has run, and crops the cascade misses and the sweep retires later are covered. A crop moved out before the deletion stays in its sets; a crop moved in leaves the sets planned in its earlier bed.
   - **Emptying.** A bed is emptied when a crop leaves it, removed (`plant-instance.removed`, whose payload names the crop's `bedId`) or moved out (`plant-instance.transplanted`, `fromBedId`), and no active crop remains. The consumer `bed-emptied-reminder-dismissal` judges the bed when it processes the event: if the bed is no longer active it does nothing (a deleted bed is not emptied: its reminders belong to the deletion, whatever the order of events); if an active crop remains, including one only marked `harvested` or `dead` without being removed, it does nothing. Otherwise it applies `dismissBySystem('bedEmptied')` to the bed's pending bed reminders whose type needs a crop: `watering`, `pruning`, `treatment` and `harvest` (`CROP_DEPENDENT_REMINDER_TYPES`, `Reminder.dependsOnCrops()`). `fertilization`, `rotation` and `transplant` prepare the bed for the next crop and stay pending; a type added later is not crop-dependent unless it is added to the list. A crop's own reminders are never touched by the emptying (rule 1 applies to a removed crop; a moved crop keeps them). A batch removing or moving every crop of a bed delivers one event per crop: the first that finds the bed empty dismisses, the rest find nothing pending of those types.
   - Both write as rule 1 does: `status: 'dismissed'`, `resolvedAt` and `metadata.updatedAt` at the consumer's clock, `metadata.updatedBy: 'system'`, version + 1, no `dismissedReason`; completed and dismissed reminders are never loaded. Each effect is applied once per event, a concurrent change goes back to the retry flow, and the gardener keeps full control after the dismissal (§3.7): adding a reason keeps the code, reopening or completing removes it, and the same event never dismisses it again.
   - Not covered: no backfill for beds deleted or emptied before this iteration, and a reopened reminder is only dismissed again by a later deletion or emptying.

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
  - Logging an anomaly `recovery` event dismisses pending treatment reminders in cascade with `resolutionCode: 'anomalyRecovered'` (Iteration 80).

---

## 8. SYSTEM BOUNDARIES

- Reminders depend on: `Auth`, `Bed`, `PlantInstance`, `Events`.
- The domain layer is pure; scheduling intervals and weather logic are computed via pure domain services.
- Integration with Redis, Open-Meteo, and database transactions is isolated within the infrastructure layer.
