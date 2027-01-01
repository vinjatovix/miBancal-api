# MODULE: BED

version: 1.4.0
source-spec: v1.4.0
status: evolving

---

## 1. PURPOSE

Represents a physical or logical growing space where PlantInstances are placed.

It acts as the spatial and organizational boundary for cultivation.

---

## 2. CORE RESPONSIBILITY

The Bed aggregate is responsible for:

- defining spatial boundaries for planting
- acting as anchor for spatial computations
- grouping PlantInstances logically
- providing spatial context for placement validation
- enforcing ownership boundaries for access control

---

## 3. DOMAIN ROLE

Bed is:

- a spatial aggregate root
- a structural container
- a boundary for spatial rules
- an ownership-scoped resource

Bed is NOT:

- a plant manager
- a lifecycle orchestrator
- an event owner

---

## 4. RELATIONSHIPS

### 4.1 Bed → PlantInstances

- A Bed is logically associated with multiple PlantInstances via `bedId`.
- **Standalone collection (since [Iteration 20](../../roadmap.md#iteration-20-extract-plantinstance-into-standalone-collection)):** PlantInstances are fully detached from the Bed aggregate and persisted in their own `plant_instances` collection. Bed reads load them through the `PlantInstanceRepository` in one extra query for all the beds of the response: by default only their ids (a projection, the crops are not loaded), and the full crops only with `include=plantInstances`. Crops are listed oldest planted first.
- Spatial rules are evaluated by loading the active PlantInstances of that Bed on-the-fly and passing them to `CropSpatialService` during placement and moves.

### 4.2 Bed → Spatial System

- Bed provides spatial context
- Bed defines coordinate space assumptions
- Bed is input for SpatialService validation

### 4.3 Bed → User & Location

- Bed is scoped to a single User, the owner of its location when it has one.
- The owner opens it, and so do the editors of its location ([location-sharing.md](location-sharing.md)). A bed without a location is private. What an editor creates belongs to the owner of the location.
- For anyone else, another user's bed is reported as not found (`404`), not `403`, so bed ids cannot be probed; this also applies before any `If-Match` version check.
- **Immutable Geographic Snapshot** _(CURRENTLY IMPLEMENTED, [Iteration 29](../../roadmap.md#iteration-29-user-locations-aggregate-and-bed-climate-snapshot))_: `POST /beds` accepts an optional `locationId`. When present, the use case resolves an owned active `Location` (see **Module: Location**, location.md) and copies its provided `postalCode`/`country`/`timezone`/`hemisphere` into the `Bed` document as static properties; fields the location does not carry stay absent (no synthetic defaults). An unknown or non-owned `locationId` is rejected `404` before any bed is persisted. Without a `locationId`, the bed has no geographic context. `PATCH /beds/{id}` accepts the same `locationId` (a uuid re-snapshots/replaces, `null` clears it via `$unset`, omitted leaves it unchanged); raw geographic fields are never writable on a bed (rejected `400` at the transport boundary). Because the snapshot is a copy, not a live reference, editing the source `Location` afterwards never rewrites the bed's geographic snapshot — climatic and seasonal history (crop rotations, planting calendars, seasonal shifts, local task schedules) stays historically accurate (deleting a location soft-deletes its beds asynchronously via ADR 0007, but leaves the snapshot fields intact on the deleted document). The `User` profile is never consulted for this.
- **Spatial Positioning within Location Canvas** _(CURRENTLY IMPLEMENTED, [Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md))_:
  - When associated with a `locationId`, a Bed can have a spatial placement on the site canvas defined by `position` (`{ x: number, y: number }` in cm, nullable) and `rotation` (0–359 degrees, nullable, defaults to 0).
  - Creation is decoupled from placement: `POST /beds` creates beds with physical dimensions without forcing spatial placement (`position: null`).
  - Placement and layout orchestration are updated either through `PATCH /beds/{id}` or batch-managed via `PATCH /locations/{id}/layout`.
  - **Net Solar Orientation**: The bed's absolute orientation relative to geographic North is derived as:
    $$\text{netOrientation} = (\text{location.northAngle} + \text{bed.rotation}) \pmod{360}$$

### 4.4 Bed Names and Uniqueness

- A bed's name is trimmed and never blank, up to 200 characters (`BED_NAME_MAX_LENGTH`).
- **Names are not unique**: A user may have multiple beds with identical names, whether in the same location or across different locations. A bed name is never the cause of a `409 Conflict` response.

### 4.5 Bed Duplication (`POST /api/v1/beds/{id}/copies`)

- Creates 1 to 20 placed copies of an existing bed in a single atomic operation.
- **Naming**: Automatically names copies as `<original name> N`, using the lowest integer $N \ge 2$ not currently occupied by an active bed of the user or an earlier copy in the same request. Names are compared case- and accent-insensitively (`es` collation, strength 1).
- **Inheritance**: Each copy inherits `shape`, `width`, `height`, `depth`, `bedType`, `environment`, `rotation` (0 for circles or unplaced beds), and `locationId`. Its `netOrientation` is derived from the location's `northAngle`, and its geographic snapshot is computed from the target location.
- **Crops**: With `includeCrops: true`, every living crop of the original (active and `seeded`, `planted` or `growing`) is replicated in each copy with the same `plantId` and relative `position`; `harvested` and `dead` crops still in the bed are left out, and an original with no living crop yields copies without crops. Cloned crops are sown on the current UTC date, set to `seeded` if the bed is a `seedbed` or `planted` otherwise, start at version 0 with fresh metadata, and omit notes, variety, bought seedling, germination, transplants and reminders. `copyBedRequest` supports `sownHere: true` (optional boolean, default `false`). When `true`, only the clones of crops whose sowing is confirmed (`sownHere`) receive `sownHere: true`. Each copy with such crops gets one sowing entry in the cultivation log for all of them, whatever their species (a second one past 1000 crops), and its `sowingsRevision` rises. Without a confirmed original, or without `includeCrops`, it has no effect. When `false` or omitted, cloned crops omit `sownHere`.
- **Seed lot and sowing hole**: a cloned crop keeps the `seedLotId` of its original, unless that lot is deleted, in which case it has none (the copy does not fail). Crops sharing a `holeId` in the original share a new `holeId` in each copy, distinct between copies and from the original; a crop without a hole gets none.
- **Validation and Atomicity**: Validates that copy IDs are not already in use (`409` with `bedId`), and that no copy overlaps another placed bed in the location or another copy in the request (`409` with `conflictType: bedOverlap`, `bedId`, `copyIndex`). Any failure rolls back the entire operation.
- **Concurrency & Layout ETag**: Confirms the original bed's version and advances the location's concurrency version once. The response returns HTTP `201 Created` with an `ETag` matching the location's layout tag (`"<location.version>-<digest>"`).

---

## 5. SPATIAL MODEL `[TARGET STATE (Pending Iterations [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator) & [58b](../../roadmap.md#iteration-58b-implement-container-volumetric-capacity-validation))]`

### 5.0 Bed-Level Layout & Collision Detection (real footprints) _(Implemented in [Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md); real shapes in [Iteration 58a](../../roadmap.md#iteration-58a-round-beds-and-an-extensible-bed-shape))_

Within a `Location` canvas, placed beds must not collide or overlap with each other, and must stay within the physical bounds of `Location.canvasDimensions` (when configured):

- Evaluated through `BedFootprint`, which turns each bed into its real canvas figure (a rectangle rotated clockwise around its top-left corner, or a circle centred at `position + (width/2, height/2)`), and `figuresOverlap` from the shared spatial domain (**Separating Axis Theorem** for two rectangles; distance tests when a circle is involved). Touching is never overlapping.
- Accounts for each bed's physical `width`, `height`, `shape`, canvas offset `position: { x, y }`, and `rotation` angle (always `0` for a circle).
- The same footprints are compared in single placement (`PATCH /beds/{id}`, `409`) and when a placed bed changes shape or size. The refusal carries `errors.conflictType: bedOverlap` and the other bed in `errors.bedId`; a location changed concurrently during the placement answers `409` with `conflictType: concurrentModification` and `errors.locationId`.
- Overlapping beds in a layout update reject the whole request with `409` and `errors.conflictType: bedOverlap` (`bedId`, `otherBedId`).
- Greenhouses add their own wall rule: see [location.md §3.3](./location.md#33-greenhouses-iteration-58c).

### 5.1 Hybrid Bed Types

#### 5.1.1 Environment and Bed Type — Implemented ([Iteration 74a](../../roadmap.md#iteration-74a-bed-environment-and-bed-type))

A bed holds two optional attributes. Every combination is valid (a container can stand in a greenhouse, a seedbed can sit indoors or outdoors), and no rule links them to crops or dimensions. Since Iteration 58c placement links one of them: a bed placed wholly inside a greenhouse is stored with `environment: greenhouse` and refuses any other value while it stays there.

- `environment` (`BedEnvironment`):
  - `outdoor`: fully exposed to outdoor weather.
  - `greenhouse`: under a transparent roof; outdoor rain does not reach it, sunlight does.
  - `indoor`: inside a building, shielded from outdoor weather.
- `bedType` (`BedType`):
  - `in_ground`: a plot in the soil.
  - `raised_bed`: an elevated bed with physical edges.
  - `container`: a pot, planter or grow bag.
  - `seedbed`: a tray or nursery bed where crops start before being transplanted.

Rules:

- Values are matched exactly (case-sensitive, no trimming, text only). The allowed sets are `BED_ENVIRONMENTS` and `BED_TYPES` in the Beds domain; the Zod request schemas and the `Bed` constructor share them, so every construction path (create, load from Mongo, domain mapper) refuses an unknown value.
- Absence is never filled in. No environment means the bed is outdoors without that being stated, and stays distinct from an explicit `outdoor`; no type means no stated type. No default is stored or returned, and neither attribute is ever `null` or an empty string in storage or responses.
- `POST /beds` accepts either, both or neither (`null` → 400). `PATCH /beds/{id}` sets or replaces a value, clears it with `null` (the stored key is removed with `$unset`), and leaves an omitted one as it is. `Bed.reclassify` refreshes the audit data only on a real change; sending the held value or clearing an absent one changes nothing (same version). Setting `outdoor` on a bed with no environment, or clearing an explicit `outdoor`, is a real change.
- Every bed read (create, update, single read with or without `include`, listing) carries exactly the attributes the bed holds. The location layout's bed summaries carry `bedType` and `environment` only when the bed holds them; the bed summaries embedded in a location (`GET /locations/{id}?include=beds`) carry neither, and `GET /beds` has no filter on them.
- What each value does to weather and reminders is decided by the consuming iterations (84f, 84i, 86), not here. The effect of `seedbed` is §5.1.3.

#### 5.1.3 Seedbeds — Implemented ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates))

A seedbed is an ordinary bed of type `seedbed`, in any location, with its own canvas position and the same bed-to-bed collision rules on the location canvas. `Bed.isSeedbed()` is the semantic getter the other contexts use. It changes three things for its crops, and nothing for the bed itself:

- **Placement:** placing or moving a crop (single or batch placement, single or batch update) checks only the bed's edges and one crop per position (exactly equal coordinates conflict, `409`). Plant spacing does not apply, so a tray can be filled with cells a few centimetres apart. Every other bed, with another type or none, keeps the spacing rule exactly as before. The rule follows the bed's type at the moment of the write; reclassifying a bed never touches its crops.
- **Default growth status:** a crop placed in a seedbed without `growthStatus` starts as `seeded` (elsewhere `planted`).
- **Companion advice:** family occupancy and rotation (Iterations 77–78) will skip seedbed crops. A placed seedbed lists its crops in the location layout like any placed bed, and the layout no longer computes companion links ([Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out)).

#### 5.1.2 Lighting and Weather Bypasses `[TARGET STATE (Pending Iterations [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator) & [58b](../../roadmap.md#iteration-58b-implement-container-volumetric-capacity-validation))]`

- `environment` effects (not implemented yet):
  - `indoor`: completely bypasses weather checking (Open-Meteo).
  - `greenhouse`: bypasses precipitation checking (rain silencing for reminders), but NOT solar microclimate checks by default.
- `hasArtificialLight`: (boolean, optional)
  - If set to `true`, the Bed is equipped with artificial crop lighting. This explicitly bypasses all solar microclimate checks and sun exposure matching in the Spatial System, regardless of the `environment` setting (e.g., allowing an outdoor bed with supplementary lights or a tecnified greenhouse to bypass natural sunlight constraints).
- Volumetric and container rules (§5.2) are pending as well. The relaxed spatial rule for seedbeds is implemented (§5.1.3).

_(Note: For the exact definition of environmental protection level and its behavior in reminders or spatial system, see **Module: Spatial System (spatial.md) Sec. 5.4.1**)_

---

### 5.2 Volumetric & Geometric Properties `[Shape: implemented ([Iteration 58a](../../roadmap.md#iteration-58a-round-beds-and-an-extensible-bed-shape)); volume: TARGET STATE (Pending Iterations [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator) & [58b](../../roadmap.md#iteration-58b-implement-container-volumetric-capacity-validation))]`

Every bed, whatever its `bedType` or `environment`, is a 2D footprint on the location canvas with `width` and `height` (cm), a `position` and a `rotation`. Containers are no exception: a pot is drawn and placed like any other bed (decided 2026-12-10; the earlier model of containers with `volumeLiters`/`depthCm` instead of width/height and no position is dropped).

1. **Shape (all beds, implemented in [Iteration 58a](../../roadmap.md#iteration-58a-round-beds-and-an-extensible-bed-shape), contract decided 2026-12-11):**
   - `shape` is an object discriminated by `kind`: `{ kind: 'rectangle' }` or `{ kind: 'circle' }`. Optional on create; omitted means `rectangle`. Any `bedType` can have any shape.
   - `width`/`height` are always the bounding rectangle of the bed. A `circle` has `width == height` (its diameter).
   - Clients treat an unknown `kind` as its bounding rectangle, so new shapes (a future `polygon` with `vertices` in the bed's local coordinates) do not break them. The contract keeps this honest for generated clients: the response schema `BedShape` is open (`kind` is any string, extra properties allowed), while requests use the strict `BedShapeInput` (only the known kinds, no extra properties).
   - Crops keep coordinates from 0 to `width` and 0 to `height`, bounded by the real shape (a circle centred at `width/2, height/2`) with the crop radius rule. Bed-to-bed overlaps on the canvas use the real geometry. A circle's rotation is always `0`: a valid rotation sent for it is replaced by `0`, so its centre is `position + (width/2, height/2)`.
   - **Square Foot Gardening (SFG) Grid Option** ([Iteration 57](../../roadmap.md#iteration-57-implement-sfg-30cm-virtual-grid-snapping)): if the bed flag `isSfg` (boolean, optional, defaults to `false`) is enabled, the physical coordinate space is virtually projected as a grid of standardized **30 cm x 30 cm** cells (rounding down the standard 1-foot definition to exactly 30 cm for physical ease of measurement and clean division logic). Crop placements snap to the center of these cells.

2. **Containers (`container`, [Iteration 58b](../../roadmap.md#iteration-58b-implement-container-volumetric-capacity-validation)):**
   - Footprint: the shape and size above (a round pot is a `circle` whose diameter is `width`).
   - Requires `volumeLiters` (the litres on the label); accepts a measured `depthCm`. Without it, the depth is estimated from the litres and the footprint area with a fixed taper factor and reported as estimated.
   - Spatial checks: compares the plant's mature root depth with the container depth (orientative when estimated) and tracks total soil capacity against `volumeLiters`.

---

### 5.3 Soil, Mulch, & Microclimate Properties `[TARGET STATE (Pending [Iteration 61](../../roadmap.md#iteration-61-add-shadezones-to-bed-aggregate))]`

To enable advanced permaculture and microclimatic moisture calculations, the Bed aggregate stores environmental attributes:

- `soilType`: (e.g., "universal", "clay", "sandy", "compost") to determine nutrient suitability and density.
- `mulchType`: (e.g., "none", "straw", "bark_chips", "compost") representing ground cover, which dynamically decreases moisture evaporation rates.
- `shadeZones`: `ShadeZone[]` representing localized sun exposure across the bed area.
  - A `ShadeZone` is a submodel defining a geometric bounding box with custom lighting:
    ```ts
    type ShadeZone = {
      startX: number; // in cm
      startY: number; // in cm
      endX: number; // in cm
      endY: number; // in cm
      exposure: 'full_sun' | 'partial_shade' | 'full_shade';
    };
    ```
  - The bed defaults to a base sun exposure (e.g., `'full_sun'`). If a plant's coordinate `(x, y)` falls within any `shadeZone` boundaries, its localized exposure is overridden by the zone's exposure level, allowing gardeners to map varied shadows within a single Bed.

---

### 5.4 Constraints

- spacing and boundary rules apply inside Bed boundaries for geometric beds
- volumetric capacity limits the amount of plants inside containers
- collision detection is Bed-scoped
- no global spatial state exists

---

## 6. QUERY INTEGRATION

- Bed collection retrieval operations support the global Query System.
- Bed query validation is handled at the validation/API layer and translated in the persistence layer.
- Invalid filters must be rejected by the validation layer. The Bed domain remains entirely unaware of query parsing internals.

_Note: For the exact HTTP verbs, status codes, and routing parameters exposing these rules, see **api-layer.md**._

---

## 7. RULES

### 7.1 Deletion Lifecycle (Soft Deletion) `[TARGET STATE (Pending [Iteration 22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance))]`

- To maintain consistency and align with the standard defined in `plant-instance.md` and `plant.md`, the `Bed` aggregate root MUST support soft deletion using an anti-anemic, model-driven business method in the domain (e.g., `markAsDeleted(user)`).
- Calling this method sets the `status` property to `'removed'` and records the `deletedAt` timestamp (ISODate) within the aggregate root.
- Access control and status invariants (e.g., preventing operations on deleted beds) are enforced inside the domain.
- _Migration Note: Currently, the codebase implements Bed soft deletion using a boolean flag `deleted: boolean` and timestamp `deletedAt`. Standardizing Bed to utilize `status: 'active' | 'removed'` is a target state slated to be refactored in [Iteration 22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance)._

### 7.2 Optimistic Concurrency Control (OCC) & Transactions

#### 7.2.1 Versioning (OCC) — Implemented ([Iteration 23](../../roadmap.md#iteration-23-add-optimistic-concurrency-control-version-to-bed))

- To prevent race conditions during concurrent plant placements, the `Bed` aggregate root implements Optimistic Concurrency Control (OCC) using an integer `version` property (starts at `0`).
- Every write through `updateWithDiff` only matches the document at the `version` it was read with, and atomically increments it (`$inc: { version: 1 }`). See **persistence.md Sec. 4.3**.
- Placing, moving or removing a crop raises the bed version through `BedRepository.conditionalIncrementVersion(id, version read)`. The client sends no bed version for these crop writes, so a concurrent bed change answers `409` (`DomainConflictException`), not `412`: there is no precondition of the client that failed. The raise happens after every rule has passed (spatial checks, crop invariants), so a rejected crop never invalidates the bed `ETag`. Editing only a crop's growth status, variety or notes leaves the bed version unchanged.
- Over HTTP, `PATCH` and `DELETE` require `If-Match` with the version tag returned in `ETag` by `GET`/`POST`/`PATCH` (an entity-tag list such as `"2", "3"` is accepted; validation.md §3.1). The use case checks that the stored version is among the versions named, right after the existence check; otherwise (outdated, weak or never-emitted tag) → `DomainStaleVersionException` (HTTP `412`); a missing header → `428`.
- A write based on a stale read is rejected with `DomainStaleVersionException` (HTTP `412`), forcing the caller to re-read and re-evaluate spatial collision rules. This covers, for example:
  - `UpdateBed` or `DeleteBed` acting on a bed that received, lost or moved a crop after it was read.
- Two concurrent placements in the same bed validate spacing against the same layout, but only one wins the conditional raise of the bed version; the other answers `409` and must be retried. The bed raise and the crop write commit together: see Sec. 7.2.2.
- **`[TARGET STATE (Pending [Iteration 67](../../roadmap.md#iteration-67-implement-transactional-batch-save-layout-endpoint))]`** `PUT /api/v1/beds/:id/layout` also requires `If-Match` with the bed version and bumps it on save.

#### 7.2.2 Cross-Collection Transactions — Implemented ([Iteration 24](../../roadmap.md#iteration-24-wrap-cross-aggregate-mutations-in-acid-transactions))

- Every write that touches a bed and its crops runs as one unit of work inside a **MongoDB multi-document transaction** (persistence.md Sec. 5.9.1): all its writes are applied together or none is.
  - Placing a crop: bed version raise + crop insert. A crop id already taken (`409`) rolls the raise back, so the bed `ETag` read before the request stays valid.
  - Moving a crop: bed version raise + crop write. An edit of growth status, variety or notes only touches the crop and opens no transaction. An edit that changes the confirmed sowing of a crop (`sownHere`, or `sownAt` or `boughtSeedling` on a confirmed crop) changes the sowing entries of the log and raises `sowingsRevision` of the bed where the crop was sown, not the bed version. It opens a multi-document transaction across collections (`beds`, `plant_instances`, `cultivation_log_entries`). An edit that names `boughtSeedling` does the same with the plantings of bought seedlings, also when it repeats the stored values, unless the planting day has not started before nor after the edit.
  - Removing a crop: bed version raise + crop marked removed.
  - Deleting a bed: bed soft delete + every active crop of the bed marked removed with the same timestamp. A failure leaves the bed active at its previous version and every crop active, so no active crop ever points to a deleted bed.
- Every read and rule check (existence, ownership, `If-Match`, bounds, spacing, crop invariants) runs before the transaction opens, so a rejected request never opens one.
- Transactions are supported in production (managed replica set) and in development and CI (the single-node replica set `rs0` in `docker/docker-compose.yml`).
- Two concurrent requests on the same bed: only one commits. The other answers `409`, whether the conflict is seen by the conditional version write or by MongoDB's own write-conflict detection after the retry budget (3 attempts) runs out.
- **Known edge**: a `DELETE /beds/{id}` that loses three write conflicts against a crop placement still in flight answers `409`, not `412`. The client's tag is not stale yet when the conflict happens (the other change has not committed), so `412` would be wrong too; `409` is already part of the delete contract.

### 7.3 Bed Resizing Boundary Constraint _(Implemented in [Iteration 58a](../../roadmap.md#iteration-58a-round-beds-and-an-extensible-bed-shape), which folds in [Iteration 65](../../roadmap.md#iteration-65-block-bed-resizing-if-active-crops-overflow-boundaries))_

- To prioritize simplicity, maintainability, and allow easy correction of user setup erratas, **the Bed aggregate holds flat, static dimensions (`width`) and (`height`)** rather than a complex versioned dimensions history array.
- Modifying these physical dimensions via the use case `UpdateBed` MUST be validated against active plant instances inside the bed.
- **Resizing is strictly blocked and MUST throw `DomainConflictException`** if the exact center coordinate `(x, y)` of any **active** (not removed) `PlantInstance` currently placed in the bed would fall outside the shape and size that result from the change (`shape`, `width` or `height`); the refusal is `409` with `conflictType: bounds`. A crop marked dead but not yet removed still counts.
- **Radial overflow** (where a plant's mature spacing radius extends past the bed boundaries) does NOT block the resizing operation. No warning is generated yet.
- **Any inactive or soft-deleted plant instances (`status = 'removed'`) are completely ignored during this check**, allowing the user to resize a bed with erratas once they relocate or soft-delete any active plants physically violating the new borders.
- **Decoupled Validation Responsibility (Orchestration Pattern):** The `Bed` aggregate itself does not query or load its own plant instances, maintaining the strict rule _'Bed MUST NOT contain plant business logic'_. Instead, the Application Layer use case (`UpdateBed`) orchestrates this validation: it fetches the Bed aggregate, retrieves active `PlantInstances` for that `bedId` from the standalone `PlantInstanceRepository`, and executes the boundary checking logic prior to executing the state mutation.

### Relocation Semantics Across Locations

- Relocating a bed (`PATCH /api/v1/beds/{id}` with a new `locationId`) is strictly restricted to mobile beds (`bedType: container` or `bedType: seedbed`).
- Attempting to relocate an immovable bed (`in_ground`, `raised_bed`, or unclassified/fixed) is rejected with HTTP 409 Conflict (`conflictType: immovableBedType`).
- Canvas placement (`position`, `rotation`) is preserved in the destination canvas unless explicitly unplaced (`position: null`). A collision with an existing placed bed in the destination is rejected with HTTP 409 (`conflictType: bedOverlap`).
- Crossing greenhouse walls in destination triggers HTTP 409 (`conflictType: structureBoundary`). A bed leaving a greenhouse canvas resets its environment to `outdoor`.
- A bed never changes owner. To give a container or a seedbed to the garden of another person, use the handover below. A destination of another person that the user can open is rejected with HTTP 409 (`conflictType: differentOwner`) before the version is checked; one that the user cannot open is a `404`.
- Contained crops (`PlantInstance`) remain unchanged inside the bed, keeping their relative coordinates.
- The layout version / ETag of both the origin and destination locations advance atomically upon relocation.
- A relocation leaves no trace of its own: it updates the date and the author of the last change of the bed, the previous location is not kept, and it creates no entry in the cultivation log.
- Greenhouses are location-scoped structures and cannot be relocated between locations.

### Handover to Another Owner ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden))

`POST /api/v1/beds/{id}/handover` gives a `container` or a `seedbed` to a garden of another person that its owner can edit ([location-sharing.md §3.1](location-sharing.md)). It requires `If-Match`.

- **New bed**: `Bed.handOverTo` creates it with a new id, for the owner of the garden, with the same name, shape, size, depth and type. It arrives **without a place** in the plan, and the request accepts no position. `greenhouse` becomes `outdoor`.
- **Old bed**: it is deleted as `DELETE /api/v1/beds/{id}` does, and announces `bed.deleted`. Its log stays with the giver. As with any deleted bed, the crop history does not list its stays: they stay stored and in the personal data export.
- **Crops**: the growing ones pass, each as a new crop, and the harvested and dead ones are closed ([plant-instance.md §5.3.1](plant-instance.md)). They are closed in the same transaction, so the cascade of `bed.deleted` finds none left.
- **Refusals of its own**: `sameOwner` for a garden of the giver, and `immovableBedType` for any other type of bed (both `409`).
- The versions of both locations are raised once.

### 7.4 Pre-computed Ecological Report Persistence & Eventual Consistency

- To avoid $O(N^2)$ Euclidean computations and heavy MongoDB history scans during standard `GET` requests (such as rendering the Bed in KonvaJS), **the Bed aggregate root (or Bed read-model) holds a persisted snapshot of its own calculated `ecologicalReport`**.
- This snapshot is updated synchronously during layout saving write transactions (`PUT /api/v1/beds/:id/layout`).
- Read pathways (`GET /api/v1/beds/:id`) bypass any dynamic coordinate analysis and return this pre-computed report directly, guaranteeing fast performance.
- **Eventual Consistency Trigger `[TARGET STATE]`:** Because the botanical catalog and the companion graph are mutable, a snapshot can become stale. To maintain absolute data consistency without slowing down reads, the system uses an eventual consistency pattern. Mutations to `Plant` or `PlantRelation` aggregates dispatch events (e.g., `PlantRelationUpdated`) to the Kafka Event Bus. An asynchronous background worker consumes these events, identifies all `Beds` containing the affected species, recalculates their spatial snapshots in memory, and updates them silently.

### 7.5 Core Rules

- Bed MUST NOT contain plant business logic
- Bed MUST NOT handle events
- Bed MUST NOT depend on persistence layer
- Bed MUST remain independent of API layer
- Bed MUST NOT allow ownership (userId) modification once created

---

## 8. CURRENT IMPLEMENTATION STATUS

### Implemented

- Bed aggregate structure
- basic spatial anchoring concept
- integration with `CropSpatialService` (boundaries and neighbor spacing; one crop per position in a `seedbed`, §5.1.3)
- full REST lifecycle coverage (create, read, update, delete)
- ownership enforcement in API layer
- validation contract enforcement (OpenAPI-driven tests)
- optimistic concurrency control via `version` and `If-Match` (stale version → `412`, missing `If-Match` → `428`)
- `BedName` value object (since [Iteration 14](../../roadmap.md#iteration-14-migrate-beds-and-query-dsl-to-zod)): the name is trimmed and never blank (`InvalidArgumentException`), the same rule on create (`bedInputMapper`), rename and load (`bedDomainMapper`, `bedPersistenceMapper`)
- `UpdateBed` accepts `name`, `shape`, `width`, `height` and `depth` (validated by `updateBedRequest`, none nullable) plus the clearable `environment` and `bedType` (§5.1.1); it calls `rename`/`reshape`/`reclassify` only for the fields sent, so `{}` changes nothing (no audit refresh, version kept) but still checks the version and confirms against storage. Plant instances are never changed by patching the bed
- aggregate mutation methods: `Bed.rename(name, user)`, `Bed.reshape(changes, user)` and `Bed.reclassify(changes, user)` — all throw `DomainConflictException` on a soft-deleted bed; `reshape` takes shape and size together, asserts that a circle has equal width and height once, and validates each dimension with `PositiveNumber.create` before mutating (atomic: if any dimension is invalid, nothing changes)
- in-memory audit metadata (domain-core.md Sec. 5.2): `rename`/`reshape`/`reclassify` refresh `updatedAt`/`updatedBy` only on a real change; `markAsDeleted(user, at)` uses one timestamp for `deletedAt` and `updatedAt`. All of them accept an optional `at` timestamp; `UpdateBed` passes one `at` to `rename`, `reshape` and `reclassify`. `UpdateBed` returns the in-memory bed after `syncVersion` (1 read + 1 write, no read-back)
- soft deletion cascades: `DeleteBed` soft-deletes the bed first (so an outdated version answers `412` before any crop is touched) and then marks every active crop of the bed as removed with the same timestamp; deleting an already deleted bed returns `404`. Both writes run in one transaction (Sec. 7.2.2)
- reminders of a deleted bed ([Iteration 82](../../roadmap.md#iteration-82-dismiss-reminders-on-bed-deletion)): the deletion stages `bed.deleted`, and the consumer `bed-deleted-reminder-dismissal` dismisses asynchronously, with `resolutionCode: 'bedRemoved'`, the bed's pending reminders and those of the crops that went away with it, wherever they were planned, including crops the crop cascade misses and the reconciliation sweep retires later. The deletion answer is unchanged. A bed left without active crops by a removal or a move out drops its crop-dependent reminders (`bedEmptied`, [plant-instance.md](plant-instance.md)). Rules in [reminders.md §6](reminders.md#6-cascading-invalidation-rules)
- cross-collection transactions ([Iteration 24](../../roadmap.md#iteration-24-wrap-cross-aggregate-mutations-in-acid-transactions)): placing, moving and removing a crop, and deleting a bed, change the bed and its crops together or not at all
- spatial positioning and rotation inside locations ([Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md)): `position: { x, y }` and `rotation` in `[0, 359]` degrees, `updatePosition`/`updateRotation` aggregate methods, layout orchestration and collision detection of the real shapes via `BedFootprint`

### Partial

- spatial indexing not implemented
- grid abstraction not formalized in domain
- PATCH semantics validation rules still evolving

### Pending

- formal grid model (cellSize, coordinate system)
- integration with PlantInstance lifecycle
- spatial optimization layer (SpatialIndex)

---

## 9. FUTURE EVOLUTION

### 9.1 Grid system (planned)

- cellSize becomes domain concept
- snapping rules defined at Bed level
- alignment constraints formalized

---

### 9.2 Spatial scaling

- SpatialIndex integration
- performance optimization for large beds
- O(n²) → O(k) resolution

---

### 9.3 PlantInstance integration

- Bed becomes primary container for PlantInstances
- lifecycle queries scoped per Bed
- event aggregation per Bed (future extension)

---

### 9.4 `[TARGET STATE (Pending [Iteration 73](../../roadmap.md#iteration-73-implement-nested-soil-analysis-log-on-bed))]` Soil Analysis & Amendments History

- **Purpose:** Record qualitative and quantitative soil readings per Bed to enrich the recommendations of the care task reminders engine.
- **Historical Log & Readings:** Stores a historical chronological log of soil samples and diagnostic readings associated with the `bedId`:
  - `soilPh`: number (measured pH value, e.g., `6.5`).
  - `texture`: enum (`clay` | `sandy` | `loam` | `silt` representing physical soil structure).
  - `organicMatter`: enum (`low` | `medium` | `high` | `very_high` representing organic composition).
  - `appliedAmendments`: list of `GardenInput` IDs specifically applied to adjust pH, replenish micro-elements, or correct nutrient deficiencies.
- **Reminders Engine Integration:** The care engine can dynamically recommend tailored soil amendments (e.g., adding sulfur/acid organic matter for alkaline soils, agricultural limestone for acidic soils, or specific green manures/compost based on the latest readings).

---

---

## 10. BOUNDARY RULES

Bed MUST remain:

- domain-only
- persistence-agnostic
- API-agnostic
- deterministic
- ownership-immutable after creation

---

## 11. RELATION TO SPATIAL SYSTEM

Bed is the primary input to:

- SpatialContext
- SpatialService validation
- collision detection
- spacing validation

---

## 12. FINAL NOTE

Bed is a structural aggregate, not a behavioral system.

Its complexity increases only through spatial modeling, not business logic.
