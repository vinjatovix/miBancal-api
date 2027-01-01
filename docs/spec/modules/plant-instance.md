# MODULE: PLANT INSTANCE

version: 1.4.0
source-spec: v1.4.0
status: evolving

---

# 1. PURPOSE

Represents a real instance of a Plant placed inside a Bed.

A PlantInstance is the operational entity that evolves over time within the system.

It is the bridge between:

- Plant (definition / biology template)
- Bed (spatial container)
- Events (lifecycle history)

---

# 2. CORE CONCEPT

- Plant = species definition
- PlantInstance = living occurrence of that species in a specific Bed and position

A PlantInstance is:

- spatial
- temporal
- stateful

---

# 3. RESPONSIBILITIES

A PlantInstance is responsible for:

- representing a planted Plant in a Bed
- maintaining spatial position
- tracking lifecycle state
- linking to events history
- storing instance-specific overrides

---

# 4. DOMAIN ROLE

PlantInstance is:

- a domain entity
- stateful over time
- spatially constrained

PlantInstance is NOT:

- a Plant definition
- a Bed manager
- an event processor

### 4.1 Persistence Architecture & Aggregate Integration

- **Architecture:** `PlantInstance` is a standalone aggregate root (`PlantInstance` extending `AggregateRoot<PlantInstanceId>`) with its own dedicated MongoDB collection (`plant_instances`), separate repository interface (`PlantInstanceRepository`), and decoupled use cases (`PlacePlantInstance`, `GetPlantInstanceById`, `ListPlantInstances`, `UpdatePlantInstance`, `RemovePlantInstance`). Position coordinates are optional to seamlessly support positionless crop representations.
- **Transactional guarantee** ([Iteration 24](../../roadmap.md#iteration-24-wrap-cross-aggregate-mutations-in-acid-transactions)): placing, moving and removing a crop also raise the version of its bed. The bed raise and the crop write run in one MongoDB transaction through the `UnitOfWork` port (persistence.md Sec. 5.9.1), so they change together or not at all: a crop id already taken, or any failure of the crop write, leaves the bed version (and its `ETag`) as it was. Every rule is checked before the transaction opens. Editing only `growthStatus`, `variety`, `notes` or `sownAt` writes the crop alone, outside any transaction, and leaves the bed version unchanged. See bed.md Sec. 7.2.2.

---

# 5. STATE MODEL

## 5.1 Core state

A PlantInstance includes:

- `id`: UUID (value object)
- `plantId`: UUID (reference to Plant)
- `bedId`: UUID (reference to Bed)
- `seedLotId`, `holeId` ([Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio)): optional, accepted on placement (single and batch item) and never with `boughtSeedling` (`400`). `seedLotId` is a live `SeedLot` of the user and of the crop's plant (otherwise `400`, one lookup per request); a `PATCH` (single or batch item) corrects it or clears it with `null`, and resending the current lot changes nothing. `holeId` is a UUID made by the client and shared by the seeds of one hole; it carries no geometry, so the seeds of one hole still take different positions; it never changes after sowing (`400` on `PATCH`). Both come back in the crop response, the history, the location layout and the data export, survive a transplant, and are absent on every crop sown before them.
- `germinatedAt` ([Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio)): optional calendar day the seed sprouted, set, corrected or cleared (`null`) by `PATCH` (single or batch item). Never before `sownAt` and never a day that has not started anywhere on Earth (`400`). A sowing-day correction later than it is refused on `sownAt`.
- `position`: Coordinates object `(x, y)`
- `growthStatus`: `seeded` | `planted` | `growing` | `harvested` | `dead` (the values accepted and returned today). `harvested` and `dead` are **terminal**: the crop is no longer living. `dead` is set only by the user (placement or update, single or batch), never by the server; any status can be set to any other, so a crop marked `dead` by mistake becomes living again when set back. A crop can be placed in a terminal status, and a terminal crop is never locked: it can still be moved within its bed (single or batch update) and keeps occupying its space in spacing checks until it is removed ([spatial.md §5.1](./spatial.md)); only a transplant refuses it (Sec. 5.3). A **living crop** is an active crop in a status that is not terminal: one aggregate method, `PlantInstance.isLiving()`, shared by the layout's companion graph and the location's anomaly outlook ([location.md §3.1](./location.md#31-anomaly-outlook-iterations-84g-84h-84i-and-84y)). No migration: the stored crops are untouched.
- `status`: `'active'` | `'removed'` _(Migration Note: Currently implemented in code as `instanceStatus` with enum `PlantInstanceLifecycleStatus`. Must be migrated to `status` in [Iteration 22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance))._
- `warnings`: (array of pre-computed and persisted spatial/biological alerts). To secure high-performance reads on the Canvas map, these alerts are evaluated and stored during save/placement write mutations. When calculating seasonality checks (verifying if sowing, transplanting, flowering, or harvesting is occurring in appropriate calendar months), the system inherits the `hemisphere` from the owning User's profile. **`[TARGET STATE (Pending [Iteration 36](../../roadmap.md#iteration-36-apply-southern-hemisphere-sowing-calendar-shift))]`** If the hemisphere is `south`, the sowing, flowering, and harvest calendars of the `Plant` aggregate (if present) are shifted by 6 months dynamically in-memory during validation using the 1-indexed circular arithmetic shift formula: `shiftedMonth = ((month - 1 + 6) % 12) + 1`. This guarantees correct circular month rotation and prevents month 6 (June) from being incorrectly evaluated as month 0, which would violate Zod calendar schema boundaries. If a plant definition lacks a `sowing` block, the sowing seasonality warning is automatically bypassed.
- `sownAt`: calendar day `YYYY-MM-DD` ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)). Required on every placement (single and batch); the server never fills it in. Future days are accepted (a planned sowing). It can be corrected through `PATCH` (single or batch item) but never cleared (`null` is refused). No date is compared with "today". It is always the sowing day, also for a bought seedling (the day it was sown at the nursery).
- `boughtSeedling`: optional `{ plantedAt, sownAtEstimated?, nursery? }` ([Iteration 84l](../../roadmap.md#iteration-84l-record-the-planting-day-of-bought-seedlings), [Iteration 72j](../../roadmap.md#iteration-72j-record-the-planting-of-bought-seedlings)). Its presence means the crop started as a seedling bought from a nursery; the key is absent on every other crop. `plantedAt` is the calendar day the seedling went into its first bed (future days accepted). `sownAtEstimated: true` marks `sownAt` as the grower's guess; it is stored and returned only when true, never as `false`. `nursery` is the name of the nursery as the gardener writes it: free text, trimmed, 1 to 100 characters, with no relation to the `supplier` of a seed lot. In a `PATCH`, an omitted name stays and `null` clears it; clearing the record clears it too. Whoever can open the crop sees it. Placement (single and batch item) accepts it with `plantedAt` required. `PATCH` (single and batch item) merges field by field: an object turns a crop into a bought seedling (then `plantedAt` is required in the same update, `400` on `boughtSeedling.plantedAt` otherwise, and it is never taken from `sownAt`) or corrects the record; `null` clears it and keeps `sownAt` unless the same update corrects it. Invariants, checked on every path including loading: `sownAt` is not after `plantedAt` (`400` on `sownAt`) and `plantedAt` is not after the first transplant (`400` on `boughtSeedling.plantedAt`), the same day allowed in both cases. A change raises the crop version and refreshes its audit metadata like a `sownAt` correction. Stored only when present (`$unset` on clearing), with no migration and no index. Saving it writes the `seedlingPlanting` entry of the log in the same transaction, once `plantedAt` has started somewhere on Earth. Saving it again with the same values, or as `{}`, writes the entry that is missing and raises no version; this is how the gardener confirms a planned planting ([cultivation-logs.md](cultivation-logs.md) §4.1).
- `arrival` ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)): optional, read-only `{ arrivedAt, sownAtEstimated? }`, only on a crop that another person handed over (Sec. 5.3.1). `arrivedAt` is the day of the handover, and no operation changes it. `sownAtEstimated: true` says that the sowing day was an estimate of the giver. It is stored only when true, and it disappears when `sownAt` is corrected. Placement and update refuse the field as an unknown one. Invariants, checked on every path including loading: `sownAt` is not after `arrivedAt` (`400` on `sownAt`), `arrivedAt` is not after the first transplant, and such a crop never has a seed lot or `boughtSeedling` (`400` on that field in a `PATCH`).
- `transplants`: read-only list of the crop's moves between beds ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)), oldest first; entries on the same day keep the order they were recorded in. Each entry is `{ transplantedAt, fromBedId, fromLocationId?, toBedId, toLocationId? }`: the day and both beds with their location on that day, so a later bed relocation never rewrites where the crop grew. Only the transplant operation appends to it; placement and update refuse it as an unknown field. Invariants, checked on every path including loading: days never decrease, `sownAt` is not after the first day, each entry starts in the bed the previous one ended in, the last one ends in `bedId`, and no entry stays in the same bed. Stored with every id as a Mongo UUID. The key is omitted while the crop has never been transplanted.
- `transplantedAt`: optional calendar day `YYYY-MM-DD`, read-only, **derived**: the day of the latest `transplants` entry. It is kept in the response and stored as a copy for the family occupancy pipelines (Iterations 77–78); loading a document whose copy differs from its latest entry fails. The key is omitted while the crop has never been transplanted.
- `deletedAt`: (optional ISODate / null) _(Migration Note: Currently implemented in code as `removedAt`. Must be migrated to `deletedAt` in [Iteration 22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance))._
- `sownHere`: optional, `true` or absent ([Iteration 72f](../../roadmap.md#iteration-72f-more-kinds-of-work)). The gardener confirms with it that they sowed the crop. The sowing belongs to the bed where the crop was first sown (`fromBedId` of its first transplant, or the current bed without transplants), on `sownAt`. Set on placement or update (single or batch), or in the copy of a bed for the copies of confirmed crops. Refused (`400`) with `boughtSeedling` or `arrival`, and while `sownAt` has not started anywhere on Earth. It is cleared by `sownHere: false`, by a `boughtSeedling` sent alone, by a removal as `mistake` and, on an active crop, by deleting its sowing entry. A transplant, the other removals and the deletion of the bed keep it. Never stored as `false` or `null`.
- `endReason`: optional, `harvested` | `dead` | `mistake` | `not_germinated` | `thinned`, written by a user removal ([Iteration 84w](../../roadmap.md#iteration-84w-crop-removal-with-a-reason-and-ended-crop-history), Sec. 5.4), or `handed_over`, written only by a handover (Sec. 5.3.1) and refused in a removal (`400`). `handed_over` leaves the growth status unchanged, and its stay counts for crop rotation until the day of the handover. `harvested` and `dead` end the crop's cycle and become its final `growthStatus` in the same write; `mistake` means the crop was placed by mistake, `not_germinated` that the seed never sprouted and `thinned` that the seedling was discarded when thinning or pricking out ([Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio)); these three end the crop's presence, not its cycle: they leave the growth status unchanged and never count for crop rotation. Absent on active crops, on crops removed before this field existed and on crops removed with their bed. Never stored as `null`.
- `endedAt`: optional calendar day `YYYY-MM-DD`, the day the cycle ended; present when `endReason` is `harvested`, `dead`, `handed_over` or `thinned`, and only then. It is absent in the crops thinned before Iteration 72f. Invariants, checked on every path including loading: `endReason` only on a removed crop; `harvested`/`dead` need `endedAt` and the same `growthStatus`; `handed_over` needs `endedAt`; `thinned` goes with any growth status, `harvested` and `dead` included; `mistake` and `not_germinated` have no `endedAt`; `not_germinated` is refused (`400`) on a crop with `germinatedAt` or with a transplant.
- `variety`: (optional string)
- `notes`: (optional string)
- `metadata`: Audit metadata

---

## 5.2 Seedbeds and Sowing Days ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates))

A seedbed is an ordinary `Bed` with `bedType: 'seedbed'`, in any location (for example a "Home" location for a windowsill tray). Its crops are ordinary crops: they hold a bed, coordinates and a sowing day. There is no virtual container, no `null` coordinates and no `establishment` flag.

- **Placement rule.** In a seedbed, placing or moving a crop (single or batch placement, single or batch update) checks only the bed's edges and one crop per position: two crops at exactly equal coordinates conflict (`409`), whatever their radius. Plant spacing does not apply. Every other bed keeps the spacing rule unchanged (see spatial.md).
- **Default growth status.** A crop placed in a seedbed without a `growthStatus` starts as `seeded`; a bought seedling, or a crop in any other bed, starts as `planted`. A value sent is always kept, and the status is never checked against the crop's origin (an update of `boughtSeedling` never changes it). Existing crops are never touched when a bed changes type.
- **Sowing day.** Every crop records `sownAt` (Sec. 5.1). Crops placed in one batch can carry different days.
- **Location layout.** A placed seedbed lists its crops in the location layout like any placed bed; the layout no longer computes companion links ([Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out)). Each listed crop carries `enteredAt`, the day it entered its current bed (Sec. 5.4.1, [Iteration 84x](../../roadmap.md#iteration-84x-the-day-each-crop-entered-its-bed-in-the-location-layout)).
- **Germination** ([Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio)): the user sets `germinatedAt` when a seed sprouts, or removes the crop as `not_germinated` or `thinned`; the server computes the germination ratio per lot and per batch on read (`GET /api/v1/seed-lots/{id}/germination-ratio`, seed-bank.md §5). Seeds are never counted at the packet.

---

## 5.3 Transplant Workflow ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations))

Seedlings sown in a seedbed are moved to a garden bed, possibly in another location, with `POST /api/v1/plant-instances/transplant` (api-layer.md §5.2.1). Only this operation changes a crop's bed: `PlantInstance.transplantTo({ from, to, position?, on }, user, at)`.

- **Crop rules** (in this order): the crop is active (`409`); the origin is its current bed (programming guard); the target is another bed (`400`, detail on `bedId`); the crop is not in a terminal status, `harvested` or `dead` (`409`, the message naming the status); the day is not before the crop's first day in a bed (`boughtSeedling.plantedAt` for a bought seedling, else `sownAt`) nor before the latest transplant (`400`, detail on `transplantedAt`; the same day is allowed in both cases, so a wrong move is fixed with a same-day transplant); the position is non-negative.
- **State transition**: the crop keeps its id, plant, `sownAt`, variety and notes; it takes the target `bedId` and the given position (or none), appends one `transplants` entry, refreshes its audit metadata and records `plant-instance.transplanted` (Sec. 7.3).
- **Growth status**: a `seeded` crop becomes `planted` unless the target is a `seedbed`; `planted` and `growing` are kept.
- **Owner**: every crop and bed of the request belongs to one owner. Otherwise the request is refused (`409`, `conflictType: differentOwner`) before the versions are checked; the batch update and removal follow the same rule.
- **Space**: each position is checked with the placement rule of the target bed (spatial.md), against its crops and the other items going there; crops of the request that leave a bed do not occupy it, so two crops can swap beds.
- **Sowing-day bound**: once transplanted, a sowing-day correction (`PATCH`, single or batch) may not be later than the **first** transplant (same day allowed); neither may a bought seedling's `plantedAt`.
- **Thinning/Discarding:** a seedling discarded when thinning or pricking out is removed with the reason `thinned`; it counts as germinated in its lot's ratio, as it sprouted in the seedbed.
- **Day of the move**: a day that has not started anywhere on Earth is refused (`400`, detail on `transplantedAt`), whatever the destination. A handover has the same rule (`startedDay`).
- **Cultivation log** ([Iteration 72i](../../roadmap.md#iteration-72i-one-log-entry-for-the-plants-transplanted-together)): `TransplantPlantInstances` reports every moved crop once through the port `CropMoveLog`, which `RecordCropMoves` of the cultivation log implements. The entries are written in the transaction of the move: one for each origin, destination and species, `prickingOut` when the target is a seedbed and `transplant` otherwise ([cultivation-logs.md §5](cultivation-logs.md)). Recording a move to a seedbed by hand as a `transplant` entry is still accepted. Hardening off remains out of scope.
- **Reminders** ([Iteration 94e](../../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations)): the pending reminders of the crops go with them in the same transaction, divided by bed when only some crops move, and the `transplant` or `prickingOut` reminders that the move fulfils are completed ([reminders.md §6](./reminders.md#6-cascading-invalidation-rules)). `TransplantPlantInstances` calls the port `CropMoveFollower`, so this module imports nothing of the reminders. A refused transplant changes no reminder.

### 5.3.1 Handover to another owner ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden))

A transplant never changes the owner of a crop. A handover to a shared garden ([location-sharing.md §3.1](./location-sharing.md)) closes the crop of the giver and creates another one, in one transaction:

- **The crop of the giver**: `PlantInstance.handOver(day, user, at)` removes it with `endReason: handed_over` and `endedAt` the day of the handover. It stays in the history and in the germination ratio of its lot, and it announces `plant-instance.removed`, so its pending reminders are dismissed.
- **The new crop**: `PlantInstance.arriveIn(…)` gives it a new id, the new owner and `arrival`. It keeps `plantId`, `sownAt`, `germinatedAt` and the variety. A variety that only the seed lot holds is copied to the crop. The notes, the seed lot, the hole, `transplants` and `boughtSeedling` do not pass: they are of the giver, or they name their places.
- **Loose crops** (`POST /api/v1/plant-instances/handover`): the request gives the bed and the optional position of each one, with the space rules of a transplant. A `seeded` crop becomes `planted` outside a seedbed. A crop in a terminal status refuses the request (`409`, without `conflictType`).
- **Crops of a container** (`POST /api/v1/beds/{id}/handover`): they keep their position and status. Those in a terminal status do not pass: they are closed in the account of the giver with that reason and the day of the handover.
- **Day**: `handedOverAt` may be in the past. It may not be a day that has not started anywhere on Earth, nor earlier than the day the crop entered its current bed (`400`). So a crop whose sowing is planned for a later day cannot be handed over.

---

## 5.4 Removal With a Reason, Ended-Crop History & Temporal Space Liberation

### 5.4.1 Removal with a reason ([Iteration 84w](../../roadmap.md#iteration-84w-crop-removal-with-a-reason-and-ended-crop-history))

Removing a crop is a soft delete that says why the crop leaves: `PlantInstance.markAsRemoved({ reason, on? }, user, at)`. `instanceStatus` becomes `'removed'`, `removedAt` records the removal instant, and `endReason` the reason (Sec. 5.1). Physical deletion is never done, and ended crops are kept for good (rotation looks back several years).

- **Reason required** on the single removal (`DELETE /api/v1/plant-instances/{id}?reason=…&endedAt=…`, query parameters because a single `DELETE` carries no body) and on each item of the batch removal (`reason`, `endedAt`). `400` without it.
- **`harvested` / `dead`**: the end day `endedAt` defaults to the current UTC day. It may not be earlier than the day the crop entered its current bed (latest transplant day, else the day of its `arrival`, else a bought seedling's `plantedAt`, else `sownAt`; one domain rule, `bedEntryDayOf`, which the location layout also uses to list it as each crop's `enteredAt`, so clients can bound the end day) nor a day that has not started anywhere on Earth (later than the UTC day of now + 14 h, so a client's local "today" is never refused); `400` on `endedAt` (`items.<i>.endedAt` in a batch, which then changes nothing). The reason becomes the crop's final `growthStatus` (a crop marked `harvested` may end as `dead`).
- **`mistake`, `not_germinated`**: no end day (`endedAt` with them is refused), growth status unchanged; they never count for rotation and the history leaves them out unless asked for with `filter[endReason]`. `not_germinated` needs a crop that never sprouted: no `germinatedAt` and no transplant.
- **`thinned`**: accepts an optional end day `endedAt` (the calendar day the crop was thinned), with the same bounds as `harvested` and `dead`. Without it, the day is the current UTC day, or the day the crop entered its bed if that is later; a crop whose entry day has not started anywhere on Earth is refused (`400` on `endedAt`). The growth status does not change, whatever it is. It never counts for rotation and the history leaves it out unless asked for with `filter[endReason]`. Removing crops as `thinned` automatically records a `thinning` entry in the cultivation log, one per request and day.
- A crop already removed is not found by the removal (`404`) and keeps its reason and day. The bed-deletion cascade stays a reasonless removal.
- **Announced** ([Iteration 81](../../roadmap.md#iteration-81-dismiss-reminders-on-plantinstance-deletion)): every accepted removal, single or batch, records `plant-instance.removed` (Sec. 7.3), staged in the outbox in the removal transaction, so the crop's pending reminders are dismissed ([reminders.md §6](./reminders.md#6-cascading-invalidation-rules)). A refused removal stages nothing; the answer (`204`, no body) is unchanged. The bed-deletion cascade and growth-status changes to `harvested` or `dead` announce nothing.
- **Emptying a bed** ([Iteration 82](../../roadmap.md#iteration-82-dismiss-reminders-on-bed-deletion)): removing or moving out the last active crop of a bed empties it, and the bed's pending crop-dependent reminders (`pruning`, `treatment`, `harvest`, `staking`, and `thinning` unless a thinning emptied the bed) are dismissed with `bedEmptied`; watering and preparation reminders stay ([reminders.md §6](./reminders.md#6-cascading-invalidation-rules)). A crop only marked `harvested` or `dead` without being removed still holds the bed, and a deleted bed is never emptied. Answers unchanged.
- **No undo in this round**: a crop removed with the wrong reason or day is placed again as a new crop. The restore workflow below stays a target.
- A crop marked `harvested` or `dead` by an update but not removed still takes its space (Sec. 5.1).

### 5.4.2 Ended-crop history ([Iteration 84w](../../roadmap.md#iteration-84w-crop-removal-with-a-reason-and-ended-crop-history))

`GET /api/v1/plant-instances/history` lists **ended stays**: one entry per stay of a crop in a bed that has ended, because the crop was removed from that bed or transplanted out of it (`PlantInstance.endedStays()`, derived from `residences()`; nothing is stored separately). The current stay of an active crop is never listed.

- [Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden): a crop that was handed over is listed with `endReason: handed_over` and its day, and the filter by reason accepts it. A loose crop is listed in the bed that it left. The stays in a container that was handed over are not listed, because that bed is deleted. Its earlier stays keep `transplanted`. The stays of a crop that arrived begin on the day of its arrival.
- Each entry: `plantInstanceId`, `bedId` (of the stay), `plantId`, `familyId`, `genus` and `spacingCm` (read from the catalogue at request time, soft-deleted plants included), `position` (last stay only), `sownAt`, `enteredAt`, `endedAt` (transplant day or end day), `removedAt` (last stay only), `endReason` (`harvested` | `dead` | `mistake` | `not_germinated` | `thinned` | `handed_over` | `transplanted`; absent for legacy removals), `seedLotId` and `holeId` when set and the crop's current `growthStatus`.
- Every stay of a crop removed by mistake or as `thinned` carries that reason, including the stays it left by a transplant.
- `filter[bedId]` (`eq`/`in`) is required and reduced to the caller's active beds; `filter[occupiedOn]` (`gte`/`lte`, days) keeps the stays that overlap the range, bounds included, and a first day after the last answers `400` at `filter.occupiedOn`; `filter[endReason]` (`eq`/`in`) selects reasons, and without it every stay except those of `mistake`, `not_germinated` and `thinned` crops is listed. Order `sort[endedAt]` (default `desc`): end day (or the UTC day of `removedAt` for legacy removals), then entry day, then crop id. Paginated (25 per page by default, up to **500**, the only listing above the canonical 100: every page reads all the candidate crops, so a client reading a whole rotation window asks for one large page rather than many small ones), no `ETag`.
- One indexed query reads the candidate crops (removed in the beds, or transplanted out of them through the partial index `plant_instances_user_transplant_source_idx`); stays are derived, filtered, sorted and paged in memory; one catalogue read per page.

### 5.4.3 Temporal space liberation & restore `[TARGET STATE (Pending Iterations [22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance) & [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator))]`

Additionally, a plant instance MUST be completely excluded from all spatial and distance calculations (liberating its physical space in the bed) if either of these conditions is met for the evaluation time `T`:

1. It has been soft-deleted (`status = 'removed'` and `deletedAt <= T`).
2. It has reached a terminal biological state (`growthStatus = 'harvested'` or `growthStatus = 'dead'`).

This immediately liberates the spatial occupancy of the instance, allowing new plant instances to be placed in that same location without triggering collision, proximity, or overlap warnings on the current layout, while preserving correct rendering of historical layouts (when `T < deletedAt`).

**Undelete / Restore Workflow:** Restoring a soft-deleted plant instance is permitted, but the backend MUST execute a synchronous validation through the `SpatialService` prior to executing the state mutation. If the space has been occupied by a new plant instance during the time it was deleted (causing a hard geometric collision), the system MUST reject the restoration with a `409 Conflict`.

_Note: For the exact HTTP verbs, status codes, and routing parameters exposing these rules, see **api-layer.md**._

---

## 5.5 Crop Thermal Progress & Milestone Projection ([Iteration 84f](../../roadmap.md#iteration-84f-crop-thermal-progress--adaptive-harvest-projection))

**Residence timeline (delivered in [Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)).** `PlantInstance.residences()` returns `{ bedId, locationId?, from }` segments in day order: the first starts on the crop's first day in a bed (`arrival.arrivedAt` for a crop that arrived with a handover, `boughtSeedling.plantedAt` for a bought seedling, else `sownAt`) in the first entry's origin bed (or the current bed, without `locationId`, when never transplanted), then one per entry starting on its day. On a day with several entries only the last is kept, and an entry on that first day replaces the initial segment. A bought seedling's days at the nursery are never a residence. Each segment ends the day before the next starts; the last is open. Known limitation: a crop never transplanted is placed in its bed's current location for every past day, so if that bed is later moved to another location the earlier days count there.

**Exposure.** `GET /api/v1/plant-instances/{id}?include=thermalProgress` and `GET /api/v1/plant-instances?include=thermalProgress` add a `thermalProgress` object to each crop, computed on every read and never stored. Any other `include` value is a `400`. Without `include` both reads answer exactly as before, `ETag` included; with it the response carries no `ETag` and never answers `304` (a tailored body, like every other `include`). The bed reads (`include=plantInstances`) and the location layout never carry progress. The listing takes the canonical listing query: `filter[bedId]` and `filter[plantId]` with `eq` or `in`, `sort[sownAt]`, `pagination[page|limit]` (page 1, 25 per page by default).

**Shape** (no `null` anywhere; the tags say which keys exist):

```ts
type CropThermalProgress =
  | {
      status: 'unavailable';
      reason:
        | 'harvested'
        | 'dead'
        | 'noThermalProfile'
        | 'indoor'
        | 'noSiteCoordinates';
    }
  | {
      status: 'tracked';
      asOf: string; // the site's current day
      milestones: MilestoneProgress[]; // in the plant profile's order
      warnings: ('greenhouse' | 'nursery')[]; // [] when none, in this order
      daysIndoors: number;
      daysWithoutWeather: number;
    };

type MilestoneProgress = {
  milestone;
  fromEvent;
  targetGdd;
  approximate: boolean;
} & (
  | { state: 'awaitingTransplant' }
  | {
      state: 'counting';
      countsFrom;
      countsFromEstimated?: true;
      accumulatedGdd;
      percent;
      projection;
    }
  | {
      state: 'reached';
      countsFrom;
      countsFromEstimated?: true;
      accumulatedGdd;
      percent: 100;
      reachedAt;
    }
);

type MilestoneProjection =
  | { kind: 'forecast'; expectedAt }
  | { kind: 'typicalRange'; earliestAt; latestAt } // or latestAfter instead of latestAt
  | {
      kind: 'unavailable';
      reason: 'typicalTemperaturesUnavailable' | 'notReachedWithinYear';
    };
```

`accumulatedGdd` and `targetGdd` are reported to one decimal and `percent` as `min(100, round(accumulated / target × 100))`, so a milestone at 99.5 % or more shows 100 while it is still `counting`. Comparisons use the unrounded sums.

### Calculation Rules & Environmental Boundaries

1. **Degree days of a day** (horizontal cut-off): $\text{min}' = \max(T_{base}, \min(T_{min}, T_{cutoff}))$, $\text{max}' = \max(T_{base}, \min(T_{max}, T_{cutoff}))$, $\text{GDD} = \max(0, (\text{min}' + \text{max}')/2 - T_{base})$; without cut-off the temperatures are only raised to the base. The weather module exposes no degree-day figure; this is the only source of crop degree days.
2. **Start of each milestone.** A `sowing` milestone counts from `sownAt`, also for a bought seedling, so its days at the nursery are included; when its `sownAtEstimated` is true the milestone carries `countsFromEstimated: true` (the key is absent otherwise). A `transplant` milestone counts from the start of the crop's first residence in a bed that is not a seedbed (each bed's current `bedType` decides) and never carries the label: a crop sown in a garden bed counts from `sownAt`, a bought seedling planted in one from `plantedAt`; seedbed → seedbed → garden starts on the move into the garden; a later move between garden beds does not reset it. While the crop has only been in seedbeds the milestone is `awaitingTransplant` and holds only its name, event, target and flag. A planned sowing (`sownAt` after today) is `counting` with `accumulatedGdd: 0` and a future `countsFrom`.
3. **Completed days only.** "Today" is the current day in the site's time zone, taken from its forecast (the UTC day when no forecast can be served). Each milestone sums its days from `countsFrom` to yesterday. A reached milestone keeps adding: `accumulatedGdd` still grows, `percent` is 100 and `reachedAt` is the first day the running sum reached the target.
4. **The site of each day** is the residence's recorded location, else its bed's current location; beds and locations deleted since still count. Each day uses its own site's weather: the stored day first, then the recent past days the forecast request returns (7 days, so the days after the last stored one are covered). A day found in neither, or at a site without location or coordinates, adds nothing and is counted in `daysWithoutWeather`. A day in an `indoor` bed adds nothing and is counted in `daysIndoors`. A bed without `environment` counts as outdoors. The counters cover the days from the earliest started milestone to yesterday.
5. **Projection** of a `counting` milestone, from the later of today and `countsFrom`, with the current site's weather: the forecast days first (`forecast` with the day the target is reached); beyond them the site's typical temperatures ([Iteration 84k](../../roadmap.md#iteration-84k-five-year-temperature-climatology-per-weather-cell)) raised and lowered by 1.5 °C give `earliestAt` and `latestAt`, with the forecast days counted the same in both runs. The runs stop one year (365 days) after the start day: a cool run that does not reach the target by then gives `latestAfter` on that day; a warm run that does not gives `notReachedWithinYear`; no typical table yet gives `typicalTemperaturesUnavailable`.
6. **Reasons, first match wins:** `harvested` → `dead` → `noThermalProfile` → `indoor` (current bed) → `noSiteCoordinates` (current bed not found, without location, or its location without coordinates). Missing data or an unavailable weather provider never change the status of the read: it is always `200`.
7. **Greenhouse.** A crop in a `greenhouse` bed is tracked with outdoor weather and `warnings: ['greenhouse']`, also when it now grows outdoors but spent counted days in a greenhouse: passive solar gain usually accelerates development beyond the outdoor model.
8. **Cost.** Per read (or listing page), plants, beds and locations are read once each and each distinct site's weather once, through the `SiteWeatherReader` port (Agro → Weather, see modules-map.md). A site's forecast is served from the shared cache like a forecast request, and the cell is registered for backfill the same way.
9. **Nursery days** ([Iteration 84l](../../roadmap.md#iteration-84l-record-the-planting-day-of-bought-seedlings)). The days of a bought seedling from `sownAt` to the day before `plantedAt` fall in no residence. They are counted as outdoor days at the site of its first residence (its recorded location, else its bed's current location), whatever that bed's `environment`, and never as greenhouse days; a missing day or a site without coordinates counts in `daysWithoutWeather`. That site's past weather is read from the earliest nursery day the window needs. When at least one counted day was a nursery day the progress warns `nursery` (after `greenhouse` when both apply): nurseries usually raise seedlings under cover, so these days are likely understated.
10. **Crops that arrived with a handover** ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)). They count as bought seedlings do: a `sowing` milestone counts from `sownAt`, a `transplant` one from the first day in a bed of the garden that is not a seedbed, and the days before `arrival.arrivedAt` are outdoor days at the site of the first residence. The places of the giver are not known, so the figure is an approximation. `countsFromEstimated` follows `arrival.sownAtEstimated`, and the warning `nursery` is not given, because the crop was not in a nursery.

---

# 6. SPATIAL BEHAVIOR

PlantInstance participates in spatial rules:

- must not collide with other PlantInstances
- must respect spacing constraints defined by Plant
- must fit within Bed boundaries

Spatial validation is delegated to SpatialService.

---

# 7. RELATIONSHIPS

## 7.1 PlantInstance → Plant

- defines biological rules
- spacing constraints
- growth expectations

## 7.2 PlantInstance → Bed

- defines spatial container
- defines coordinate system
- defines collision domain
- decides who can open the crop: the owner, or an editor of the location of the bed ([location-sharing.md](location-sharing.md)). A crop placed by an editor belongs to the owner of the bed

## 7.3 PlantInstance → Events

- `plant-instance.transplanted` ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)): recorded by `transplantTo`, one per moved crop, staged in the outbox in the same transaction as the move. Payload `{ plantInstanceId, ownerId, fromBedId, toBedId, transplantedAt, transplantedBy, toSeedbed }`; partition key `plantInstanceId`. Consumers: `bed-emptied-reminder-dismissal` ([Iteration 82](../../roadmap.md#iteration-82-dismiss-reminders-on-bed-deletion)) and `crop-transplanted-reminder-alignment` ([Iteration 94e](../../roadmap.md#iteration-94e-crop-reminders-between-shared-and-unshared-locations)), see event-bus.md.
- `plant-instance.removed` ([Iteration 81](../../roadmap.md#iteration-81-dismiss-reminders-on-plantinstance-deletion)): recorded by `markAsRemoved`, one per removed crop and only when the removal is accepted, staged in the outbox in the same transaction as the single or batch removal. Payload `{ plantInstanceId, ownerId, bedId, reason, removedAt, removedBy }`, where `bedId` (Iteration 82) is the bed the crop was in when removed; partition key `plantInstanceId`. Consumers: `crop-removed-reminder-dismissal` and `bed-emptied-reminder-dismissal` (see event-bus.md). Not recorded by the bed-deletion cascade, which writes outside the aggregate.
- other events modify or annotate state over time (future)
- PlantInstance does not own event logic

---

# 8. RULES

- MUST have valid Plant reference
- MUST belong to a Bed
- MUST have valid spatial position
- MUST be validated through SpatialService before placement
- MUST NOT contain plant definition logic
- MUST NOT contain persistence logic

---

# 9. CURRENT IMPLEMENTATION STATUS

## Implemented

- PlantInstance entity structure
- basic spatial representation
- integration with SpatialService validation
- linkage to Plant and Bed identifiers
- place, move and remove are atomic with the bed version raise (one transaction; Sec. 4.1)
- batch transplant between beds and locations with a read-only transplant history and `residences()` (Sec. 5.3, 5.5)
- batch placement, update and removal of up to 1000 crops of one bed, all or nothing; a batch `409` names its cause in `errors.conflictType` ([spatial.md §5.1](./spatial.md))
- replication of living crops when duplicating a bed ([bed.md §4.5](./bed.md#45-bed-duplication-post-apiv1beds-id-copies)): creates new active crops sown on the current UTC day with growth status determined by the copy's bed type (`seeded` for seedbed, `planted` otherwise), version 0, fresh metadata, the original's seed lot unless deleted, a new sowing hole shared as in the original, and every other optional field omitted.
- per-milestone thermal progress and harvest projection on the single read and the listing with `include=thermalProgress` (Sec. 5.5)

---

## Partial

- lifecycle state machine not formalized
- event integration: only `plant-instance.transplanted` and `plant-instance.removed` are published so far
- persistence contract incomplete
- validation rules still evolving
- the existing `addPlantToBed.ts` use case and tests are written for the embedded model and must be completely re-architected.

---

## Pending

- full lifecycle model (event-driven evolution)
- event history integration
- growth simulation rules
- temporal state transitions
- integration of MongoPlantInstanceRepository and its integration as a standalone aggregate repository.
- complete rewrite of the `addPlantToBed.ts` use case to support cross-collection validation and storage.

---

# 10. FUTURE EVOLUTION

## 10.1 Event-driven PlantInstance

PlantInstance will evolve based on Events:

- watering affects growth
- fertilization affects health
- pruning affects structure
- pest control affects survival

---

## 10.2 Simulation layer

Future capability:

- growth over time simulation
- health decay or improvement
- predictive yield estimation

---

## 10.3 Spatial + temporal fusion

PlantInstance becomes:

- spatial entity (position)
- temporal entity (state over time)
- event-driven entity (history-based evolution)

---

# 11. BOUNDARY RULES

PlantInstance MUST:

- remain domain-only
- not depend on API
- not depend on persistence
- not contain spatial logic implementation
- delegate spatial validation externally

---

# 12. RELATION TO OTHER MODULES

Depends on:

- Plant module
- Bed module
- Spatial module

Will depend on (future):

- Events module
- Growth simulation module

---

# 13. FINAL NOTE

PlantInstance is the core runtime entity of MiBancal.

If Plant is the “species”, PlantInstance is the “life”.
