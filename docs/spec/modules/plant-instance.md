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
- `seedBatchId`: **`[TARGET STATE (Pending [Iteration 52](../../roadmap.md#iteration-52-implement-seedbatch-aggregate-and-repository))]`** (optional UUID reference pointing to the user's private `SeedBatch`)
- `position`: Coordinates object `(x, y)`
- `growthStatus`: (germinating, seedling, vegetative, flowering, fruiting, harvesting, dormant, dead)
- `status`: `'active'` | `'removed'` _(Migration Note: Currently implemented in code as `instanceStatus` with enum `PlantInstanceLifecycleStatus`. Must be migrated to `status` in [Iteration 22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance))._
- `warnings`: (array of pre-computed and persisted spatial/biological alerts). To secure high-performance reads on the Canvas map, these alerts are evaluated and stored during save/placement write mutations. When calculating seasonality checks (verifying if sowing, transplanting, flowering, or harvesting is occurring in appropriate calendar months), the system inherits the `hemisphere` from the owning User's profile. **`[TARGET STATE (Pending [Iteration 36](../../roadmap.md#iteration-36-apply-southern-hemisphere-sowing-calendar-shift))]`** If the hemisphere is `south`, the sowing, flowering, and harvest calendars of the `Plant` aggregate (if present) are shifted by 6 months dynamically in-memory during validation using the 1-indexed circular arithmetic shift formula: `shiftedMonth = ((month - 1 + 6) % 12) + 1`. This guarantees correct circular month rotation and prevents month 6 (June) from being incorrectly evaluated as month 0, which would violate Zod calendar schema boundaries. If a plant definition lacks a `sowing` block, the sowing seasonality warning is automatically bypassed.
- `sownAt`: calendar day `YYYY-MM-DD` ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)). Required on every placement (single and batch); the server never fills it in. Future days are accepted (a planned sowing). It can be corrected through `PATCH` (single or batch item) but never cleared (`null` is refused). No date is compared with "today".
- `transplants`: read-only list of the crop's moves between beds ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)), oldest first; entries on the same day keep the order they were recorded in. Each entry is `{ transplantedAt, fromBedId, fromLocationId?, toBedId, toLocationId? }`: the day and both beds with their location on that day, so a later bed relocation never rewrites where the crop grew. Only the transplant operation appends to it; placement and update refuse it as an unknown field. Invariants, checked on every path including loading: days never decrease, `sownAt` is not after the first day, each entry starts in the bed the previous one ended in, the last one ends in `bedId`, and no entry stays in the same bed. Stored with every id as a Mongo UUID. The key is omitted while the crop has never been transplanted.
- `transplantedAt`: optional calendar day `YYYY-MM-DD`, read-only, **derived**: the day of the latest `transplants` entry. It is kept in the response and stored as a copy for the family occupancy pipelines (Iterations 77–78); loading a document whose copy differs from its latest entry fails. The key is omitted while the crop has never been transplanted.
- `deletedAt`: (optional ISODate / null) _(Migration Note: Currently implemented in code as `removedAt`. Must be migrated to `deletedAt` in [Iteration 22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance))._
- `variety`: (optional string)
- `notes`: (optional string)
- `metadata`: Audit metadata

---

## 5.2 Seedbeds and Sowing Days ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates))

A seedbed is an ordinary `Bed` with `bedType: 'seedbed'`, in any location (for example a "Home" location for a windowsill tray). Its crops are ordinary crops: they hold a bed, coordinates and a sowing day. There is no virtual container, no `null` coordinates and no `establishment` flag.

- **Placement rule.** In a seedbed, placing or moving a crop (single or batch placement, single or batch update) checks only the bed's edges and one crop per position: two crops at exactly equal coordinates conflict (`409`), whatever their radius. Plant spacing does not apply. Every other bed keeps the spacing rule unchanged (see spatial.md).
- **Default growth status.** A crop placed in a seedbed without a `growthStatus` starts as `seeded`; in any other bed it starts as `planted`. A value sent is always kept. Existing crops are never touched when a bed changes type.
- **Sowing day.** Every crop records `sownAt` (Sec. 5.1). Crops placed in one batch can carry different days.
- **Companion advice.** Crops in a seedbed never take part in the location layout's companion graph.
- **Germination** ([Iteration 54](../../roadmap.md#iteration-54-calculate-germination-rates-dynamically-in-domain), pending): when seeds sprout, the user records the result and the `germinationRate` of the linked `SeedBatch` is recalculated. Stock is decremented once, on placement; moving crops in a layout never decrements it again (the layout payload separates `addedInstances` from `movedInstances`, and the worker is idempotent per event id).

---

## 5.3 Transplant Workflow ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations))

Seedlings sown in a seedbed are moved to a garden bed, possibly in another location, with `POST /api/v1/plant-instances/transplant` (api-layer.md §5.2.1). Only this operation changes a crop's bed: `PlantInstance.transplantTo({ from, to, position?, on }, user, at)`.

- **Crop rules** (in this order): the crop is active (`409`); the origin is its current bed (programming guard); the target is another bed (`400`, detail on `bedId`); the crop is not `harvested` (`409`); the day is not before `sownAt` nor before the latest transplant (`400`, detail on `transplantedAt`; the same day is allowed in both cases, so a wrong move is fixed with a same-day transplant); the position is non-negative.
- **State transition**: the crop keeps its id, plant, `sownAt`, variety and notes; it takes the target `bedId` and the given position (or none), appends one `transplants` entry, refreshes its audit metadata and records `plant-instance.transplanted` (Sec. 7.3).
- **Growth status**: a `seeded` crop becomes `planted` unless the target is a `seedbed`; `planted` and `growing` are kept.
- **Space**: each position is checked with the placement rule of the target bed (spatial.md), against its crops and the other items going there; crops of the request that leave a bed do not occupy it, so two crops can swap beds.
- **Sowing-day bound**: once transplanted, a sowing-day correction (`PATCH`, single or batch) may not be later than the **first** transplant (same day allowed).
- **Thinning/Discarding:** seedlings not transplanted are removed with the existing flow; a seedling discarded during thinning does not penalize the seed batch germination rate, as it successfully sprouted in the seedbed.
- **Out of scope**: the cultivation-log `transplant` entry (left to a consumer of the event) and hardening off.

---

## 5.4 Soft Delete Rule & Temporal Space Liberation `[TARGET STATE (Pending Iterations [22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance) & [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator))]`

Deleting a plant instance (removal operation) MUST execute a soft delete. The instance's `status` changes to `'removed'` and the deletion timestamp is recorded in `deletedAt`. Physical deletion (removing the document completely) is strictly prohibited to prevent event history orphaning.

Additionally, a plant instance MUST be completely excluded from all spatial and distance calculations (liberating its physical space in the bed) if either of these conditions is met for the evaluation time `T`:

1. It has been soft-deleted (`status = 'removed'` and `deletedAt <= T`).
2. It has reached a terminal biological state (`growthStatus = 'harvested'` or `growthStatus = 'dead'`).

This immediately liberates the spatial occupancy of the instance, allowing new plant instances to be placed in that same location without triggering collision, proximity, or overlap warnings on the current layout, while preserving correct rendering of historical layouts (when `T < deletedAt`).

**Undelete / Restore Workflow:** Restoring a soft-deleted plant instance is permitted, but the backend MUST execute a synchronous validation through the `SpatialService` prior to executing the state mutation. If the space has been occupied by a new plant instance during the time it was deleted (causing a hard geometric collision), the system MUST reject the restoration with a `409 Conflict`.

_Note: For the exact HTTP verbs, status codes, and routing parameters exposing these rules, see **api-layer.md**._

---

## 5.5 Crop Thermal Progress & Milestone Projection `[TARGET STATE (Pending [Iteration 84f](../../roadmap.md#iteration-84f-proposal-crop-thermal-progress--adaptive-harvest-projection))]`

**Residence timeline (delivered in [Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)).** `PlantInstance.residences()` returns `{ bedId, locationId?, from }` segments in day order: the first starts on `sownAt` in the first entry's origin bed (or the current bed, without `locationId`, when never transplanted), then one per entry starting on its day. On a day with several entries only the last is kept, and an entry on `sownAt` replaces the initial segment. Each segment ends the day before the next starts; the last is open. Known limitation: a crop never transplanted is placed in its bed's current location for every past day, so if that bed is later moved to another location the earlier days count there.

On the read side (`GET /api/v1/plant-instances/{id}` and bed layout queries), each crop instance whose underlying `Plant` definition specifies `phenology.thermal` exposes its physiological heat accumulation and harvest projection under `thermalProgress`:

```ts
type CropThermalProgress = {
  accumulatedGdd: number; // accumulated °C·day from transplantedAt ?? sownAt to today
  targetGdd: number; // species milestone GDD target
  percentage: number; // min(100, round((accumulatedGdd / targetGdd) * 100))
  projectedHarvestDate?: string; // ISODate string
  environmentWarning?: 'greenhouse_ambient_untracked';
};
```

### Calculation Rules & Environmental Boundaries

1. **Specific GDD Calculation**: For each civil day from `transplantedAt ?? sownAt` (the day the crop reached its current bed) up to the current date, daily GDD is derived from the bed's location cell daily minimum and maximum temperatures stored in `weather_daily` using the horizontal cutoff method:
   $$\text{min}' = \max(T_{base}, \min(T_{min}, T_{cutoff}))$$
   $$\text{max}' = \max(T_{base}, \min(T_{max}, T_{cutoff}))$$
   $$\text{GDD}_{day} = \max\left(0, \frac{\text{min}' + \text{max}'}{2} - T_{base}\right)$$
   The weather module exposes no degree-day figure; this calculation is the only source of crop degree days.
2. **Adaptive Milestone Projection**:
   If $\text{accumulatedGdd} < \text{targetGdd}$, the remaining degree-days are projected day-by-day:
   - First, across the 16-day forecast from `/api/v1/weather/forecast`.
   - Then, if the target is still unmet, across historical daily 10-year ERA5 climatological means for that location cell until the target sum is satisfied, yielding `projectedHarvestDate`.
3. **Resilience & Missing Context**:
   - If the `Plant` lacks `phenology.thermal`, or the parent `Bed` lacks `locationId`, or the Location lacks geographic coordinates: `thermalProgress` is omitted (or `null`), and the request completes successfully (`200`).
4. **Protected Environment Bypass (Iteration 86 Coherence)**:
   - Beds with `environment: 'indoor'` completely bypass thermal tracking (`thermalProgress: null`), as indoor room temperatures do not track outdoor ERA5 reanalysis.
   - Beds with `environment: 'greenhouse'` calculate outdoor GDD but flag `environmentWarning: 'greenhouse_ambient_untracked'`, informing the user that passive solar gain in a greenhouse typically accelerates development beyond outdoor weather models.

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

## 7.3 PlantInstance → Events

- `plant-instance.transplanted` ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)): recorded by `transplantTo`, one per moved crop, staged in the outbox in the same transaction as the move. Payload `{ plantInstanceId, ownerId, fromBedId, toBedId, transplantedAt, transplantedBy }`; partition key `plantInstanceId`. No consumer yet (see event-bus.md).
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

---

## Partial

- lifecycle state machine not formalized
- event integration: only `plant-instance.transplanted` is published so far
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
