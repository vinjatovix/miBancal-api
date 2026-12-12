# MODULE: SPATIAL SYSTEM

version: 1.4.0
source-spec: v1.4.0
status: stable

---

# 1. PURPOSE

This module defines spatial and ecological computation rules for MiBancal.

It is responsible for:

- Two-tier spatial reference system (local Bed coordinate space vs. global Location canvas space).
- Plant placement validation.
- Spatial collision detection (geometric bed-level and volumetric container-level).
- Bed-level collision detection in site layouts (`BedFootprint` and the shared `figuresOverlap`, for rectangles and circles).
- Dynamic companionship proximity checks (`ecologicalReport`).
- Microclimatic solar suitability checks.
- Coordinate system consistency.

It MUST NOT depend on persistence or API layers.

---

# 2. SCOPE

Includes:

- `SpatialService` / `CropSpatialService` (pure computations, validation, and report generation).
- `BedFootprint` (Beds domain: a bed's outline and canvas footprint by shape) with the shared geometry in `Agro/shared/domain/spatial` (`Figure`, `figureContainsPoint`, `figuresOverlap`).
- `Vector2D` (shared 2D vector mathematics and transformation primitives).
- `SpatialContext` (environment state encapsulation).
- Distance and overlap validation logic.
- Crop rotation historical heuristics.

---

# 3. CORE PRINCIPLE

Spatial logic is pure computation.

Rules:

- Deterministic.
- Stateless.
- No direct I/O.
- No database or repository access inside computation methods.

---

# 4. SPATIAL MODEL

## 4.1 SpatialContext

Represents the environment state required for spatial and ecological calculations.

Includes:

- Bed geometry (all dimensional values use `PositiveNumber` value objects) and environmental protection properties.
- Existing plant positions and biological species IDs.
- Active companion planting rules (retrieved from `PlantRelation`).
- Historical plant instances (for crop rotation).

---

## 4.2 SpatialService

Responsible for:

- Validating placement against boundaries and overlaps.
- Detecting volumetric soil constraints.
- Generating the dynamic `ecologicalReport`.

---

## 4.3 Two-Tier Coordinate System & Global Projection (Feature 052)

To model real-world garden topologies where beds are placed in "U", "L", or parallel batteries close to each other, the spatial architecture operates on two distinct coordinate layers:

1. **Local Coordinate Space (Bed-Level):**
   - Each `PlantInstance` maintains its position `(x, y)` in centimeters relative to the top-left origin $(0, 0)$ of its containing `Bed`.
   - **Invariance & Portability:** Moving or rotating a bed in the garden layout does not modify the plant's local coordinates, preventing massive cascading write operations.

2. **Global Coordinate Space (Location Canvas-Level):**
   - The `Location` defines an optional site canvas of physical dimensions (`width`, `height` in cm) and geographic orientation (`northAngle` in $[0, 359]^\circ$).
   - Each placed `Bed` has an offset `position: { x, y }` (top-left anchor in canvas coordinates) and a clockwise rotation angle `rotation: [0, 359]^\circ`.
   - Clients transform each local plant position $\vec{P}_{\text{local}} = (x_l, y_l)$ to global canvas coordinates $\vec{P}_{\text{global}}$:
     $$\vec{P}_{\text{global}} = \vec{B}_{\text{pos}} + R(\theta) \cdot \vec{P}_{\text{local}}$$
     where $\vec{B}_{\text{pos}}$ is the bed's canvas offset, and $R(\theta)$ is the standard 2D rotation matrix:
     $$R(\theta) = \begin{pmatrix} \cos\theta & -\sin\theta \\ \sin\theta & \cos\theta \end{pmatrix}$$

---

## 4.4 Cross-Bed Companion Proximity Analysis (Feature 052) — removed 2026-12-06

> **Removed** in [Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out). `CrossBedCompanionService`,
> `SpatialProjectionService` and `CompanionGraphEdge` no longer exist and the
> layout no longer returns a companion graph: its only client evaluates links on
> its own unsaved planting draft, and the server-side graph (two catalogue reads
> plus pairwise work over every crop) dominated the layout's latency. The text
> below records what the service did.

Plants located near the perimeter of a bed can exert beneficial or harmful effects on plants in adjacent beds.

`CrossBedCompanionService`:

- Operates on the set of projected plants across all placed beds in a given `Location`, except seedbeds: crops in a bed of type `seedbed` are never loaded or projected, so no edge ever involves them ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)).
- Excludes intra-bed plant pairs (intra-bed synergies are evaluated within `Bed` scope).
- For each cross-bed pair $(P_1, P_2)$, calculates Euclidean distance in global canvas space:
  $$d = \|\vec{P}_{1,\text{global}} - \vec{P}_{2,\text{global}}\|$$
- Checks against the interaction's `maxDistanceCm` defined in `PlantRelation` (falling back to species mature spacing when unspecified).
- Emits directed `CompanionGraphEdge` records representing active cross-bed ecological links, returning them in the site layout representation (`GET /api/v1/locations/:id/layout`).

---

## 4.5 Bed-Level Collision Detection (shared figures) (Feature 052, Iteration 58a)

When planning bed placement on a location canvas (`PATCH /api/v1/locations/:id/beds-layout`):

- `BedFootprint` models each bed as a `Figure` from the shared spatial domain: a convex polygon (a rectangle rotated around its top-left corner) or a circle (centred at `position + (width/2, height/2)`). The same figures serve crops (`figureContainsPoint` against the bed's outline) and, later, greenhouses.
- Validates confinement within `Location.canvasDimensions` (all 4 corners of each bed must remain within $[0, \text{canvasWidth}] \times [0, \text{canvasHeight}]$).
- Validates pairwise separation with `figuresOverlap`: the **Separating Axis Theorem** for two polygons, centre distance for two circles, and centre-inside or nearest-edge distance for a circle and a polygon. Touching is never overlapping.
- Any intersection or boundary violation halts execution with a domain validation error.

---

# 5. RULES

## 5.1 Collision & Boundary Rules (Advisory/Non-blocking)

Neither plant-to-plant overlap nor bed boundary validation is blocking. Spacing and dimensions are advisory: rather than blocking placement (e.g., throwing a 400 Bad Request error or aborting the transaction), the spatial system generates proximity and boundary warnings/alerts that are returned to the user, allowing them to proceed with the planting if desired.

**Critical Exception (Geometric Hard Collision) `[TARGET STATE (Pending [Iteration 59](../../roadmap.md#iteration-59-block-exact-0cm-geometric-overlaps))]`:** To prevent impossible physical overlays, an exact geometric collision (where the distance between any two active plant instances is exactly $0\text{cm}$ or they occupy the exact same physical coordinates) remains strictly **blocking** and MUST throw a domain exception (halting execution and returning a 400 Bad Request error).

_Migration Note: In the current codebase, `CropSpatialService` answers a collision or an out-of-bounds crop with a `409` (`conflictType: bounds` for the bounds, now checked against the bed's real shape). Transitioning these validations to a non-blocking advisory model (where alerts are recorded and returned without interrupting mutations, except for the exact $0\text{cm}$ geometric collision) is a target state slated for the Phase 4 Spatial Bed Design iterations._

All dimensional comparisons rely on `PositiveNumber` value objects.

### 5.1.0 Crop Placement Rule per Bed Type — Implemented ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates))

`CropSpatialService` takes a required `CropPlacementRule`, derived from the crop's bed by `placementRuleFor(bed.bedType)`. It applies on every crop write path: single and batch placement, single and batch update, and batch transplant ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)). A transplant checks each target bed with that bed's rule, against its crops and the other items going there, and excludes every crop of the request (a crop leaving a bed does not occupy it, so two crops can swap beds).

| Check                                  | `spacing` (every bed that is not a seedbed) | `onePerPosition` (`bedType: 'seedbed'`)  |
| -------------------------------------- | ------------------------------------------- | ---------------------------------------- |
| Position inside `0..width × 0..height` | `409` (bounds)                              | `409` (bounds), identical                |
| Against active positioned crops        | `distance < r1 + r2` (radius 0 → skipped)   | `x1 === x2 && y1 === y2`, radius ignored |
| Against other items of the same batch  | same as above                               | same as above                            |
| A moved crop against its own position  | excluded                                    | excluded                                 |
| Crop without position                  | no spatial check                            | no spatial check                         |

"Active positioned crops" are the crops that are not removed and hold a position, harvested and dead ones included: a cell is freed when its crop is removed (the time-aware liberation of §5.5 is still pending).

**Batch conflict details** (`SpatialConflictError` in the OpenAPI contract). A batch `409` reports only the first conflict found. `errors` is a flat map of strings, and clients read the cause from `errors.conflictType`, never from `message`:

| `conflictType`           | Cause                                                       | Other keys                                                                                                                 |
| ------------------------ | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `bounds`                 | The item lies outside the bed                               | `itemIndex`, `coordinates`, `bedBounds` (`width x height`), `cropId`                                                       |
| `internal`               | The item collides with another item of the request          | `itemIndex`, `collidingWithIndex`, `cropId`, then the rule keys                                                            |
| `existing`               | The item collides with a crop already in the bed            | `itemIndex`, `collidingWithCropId`, `cropId`, then the rule keys                                                           |
| `concurrentModification` | The bed or a crop was changed by another request in between | `bedId` when the bed version moved; none when the transaction hit a write conflict (any endpoint, Mongo retries exhausted) |

The rule keys tell the two collisions apart: `rule: 'onePerPosition'` and `coordinates` for two crops at the same position (seedbed), `distance` and `minRequired` for a spacing breach. An outdated item `version` is a `412`, never a `409`. `conflictType` is absent only on conflicts that are not about space: an item id already in use (batch placement) or a harvested or dead crop sent to transplant.

### 5.1.1 Geometric 2D Collision (Ground/Raised Beds) `[TARGET STATE (Pending [Iteration 56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator))]`

- Used for `raised_bed` and `in_ground` bed types.
- Evaluated as 2D proximity models using the **vital radius** of each plant:
  - **Current & Definitive State (Vital-Radius Overlap)** `[IMPLEMENTED — [Feature 054](../../specs/054-vital-radius-collision/spec.md)]`**:** Each plant occupies a vital circle whose radius is half of its minimum planting spacing, $r_i = \text{spacingCm}_i.\text{min} / 2$ (the same circle the frontend renders). Two plants $P_1$ and $P_2$ collide only when the Euclidean distance between their centers is **strictly less** than the sum of their vital radii:
    $$\text{distance}(P_1, P_2) < r_1 + r_2 \quad\text{where}\quad r_i = \frac{\text{spacingCm}_i.\text{min}}{2}$$
    Touching at exactly $r_1 + r_2$ does **not** collide. This matches the vital circles drawn on the canvas and the agronomic notion of each plant's minimum own space, so it rejects only a genuine overlap of vital space. Agronomically valid close placements that the previous `\max(\text{spacingCm}.\text{max})` frame wrongly rejected (e.g. a Tomato of radius 25cm and a Basil of radius 15cm at 40.32cm between centers) are now accepted. A neighbor with no vital space (radius 0, e.g. its catalog plant is missing) never triggers a collision.
    > _Historical note: earlier revisions required $\text{distance} \ge \max(\text{spacingCm}_1.\text{max}, \text{spacingCm}_2.\text{max})$ (the full optimal planting frame). Feature 054 replaced that frame-based rule with the vital-radius overlap above, because the frame rejected agronomically valid plantings and did not match the circles shown to the user._
- Boundary checks verify that the center coordinate $(x, y)$ of each plant lies within the $(0, 0)$ to $(\text{width}, \text{height})$ coordinate plane.

### 5.1.2 Volumetric Collision & Soil Constraint (Containers) `[TARGET STATE (Pending [Iteration 58b](../../roadmap.md#iteration-58b-implement-container-volumetric-capacity-validation))]`

- Used for the `container` bed type.
- **Root Depth Constraint:** Compares the plant's mature root depth requirements (e.g., 40cm for tomatoes) against the container's physical `depthCm`. Emits alerts if the container is too shallow.
- **Soil Volume Capacity:** Tracks total soil capacity. Each plant species requires a minimum volume in liters. The service aggregates the total volume of all active plant instances and compares it against the container's `volumeLiters`. Emits a soil exhaustion warning if the capacity is exceeded.
- **Coordinates still apply:** a container is drawn and placed like any bed (decided 2026-12-10), with its footprint from [Iteration 58a](../../roadmap.md#iteration-58a-round-beds-and-an-extensible-bed-shape) (a round pot is a `circle`), so crop bounds and spacing are checked on it as on any bed. `depthCm` is optional: without it the depth is estimated from `volumeLiters` and the footprint area, and the root-depth check is orientative ([bed.md §5.2](bed.md)).

### 5.1.3 Square Foot Gardening (SFG) Grid Conversion & Snapping `[TARGET STATE (Pending [Iteration 57](../../roadmap.md#iteration-57-implement-sfg-30cm-virtual-grid-snapping))]`

To support both physical spacing tools (spacing tools) and urban grid-based layout systems, the continuous 2D coordinate system (`(x, y)` in centimeters) is compatible with a **virtual Square Foot Gardening (SFG) projection**:

- **Unified Data Model:** The database always stores crop positions in continuous centimeters `(x, y)`, keeping the core `SpatialService` pure, unified, and free of separate grid-based storage structures.
- **Virtual Grid Projection:** If a Bed has `isSfg === true`, the system projects a grid over the physical space using a standardized cell size of **exactly 30 cm x 30 cm** (rounding the 1-foot cell for clean integer arithmetic and easy physical measurement).
- **Coordinate Snapping (Quantization):** When planting in a grid cell `(col, row)` (0-indexed columns and rows), the system maps the placement to continuous centimeters:
  - **Single Crop per Cell (Density = 1, e.g., Tomatoes):** The position is mapped directly to the geometric center of the cell:
    $$x = (\text{col} + 0.5) \times 30$$
    $$y = (\text{row} + 0.5) \times 30$$
  - **High Density Crops (Density = 4, 9, or 16, e.g., Carrots, Spinach):** The system divides the 30 cm x 30 cm cell into a nested regular sub-grid and generates individual continuous coordinates `(x, y)` for each seed station. This returns a discrete spatial representation for each sub-plant (e.g., creating 9 or 16 individual `PlantInstance` coordinates) allowing high granularity and coordinate-by-coordinate life-cycle management.
- **Architectural Boundary (No Side-Effects):** The `SpatialService` acts purely as a geometric and biological compatibility calculator. It **DOES NOT** access or mutate the `SeedBatch` inventory. The creation of discrete `PlantInstance` documents and subsequent inventory deduction are orchestrated entirely outside the spatial engine (via Application use cases and asynchronous Event Bus handlers).
- **Seamless Proximity Analysis:** Because grid placements map to continuous physical centimeters, companions and spacing warnings automatically work using standard Euclidean distance calculations, meaning adjacent cells ($\approx 30\text{--}42\text{ cm}$ apart) are evaluated naturally by the existing companion engine.

---

## 5.2 Distance & Companionship Analysis (ecologicalReport) `[TARGET STATE (Pending [Iteration 60](../../roadmap.md#iteration-60-generate-advisory-warnings-for-spatial-overlaps))]`

When querying or rendering a Bed layout, the service evaluates active plants against the global directed `PlantRelation` graph:

- **Euclidean Proximity:** Calculates Euclidean distances between all active plant instances in coordinate-based beds.
- **Mutual Influence Distance:** For any two plants $P_1$ and $P_2$, the mutual influence distance limit is determined as:
  - First, the system attempts to use the explicit `maxDistanceCm` defined in their direct relationship edge inside the `PlantRelation` graph (if it exists).
  - If no relationship is defined or if `maxDistanceCm` is omitted, it falls back to the maximum of their mature advisory spacing values:
    $$\text{fallbackLimit} = \max(\text{spacingCm}_1, \text{spacingCm}_2)$$
    where `spacingCm` corresponds to the mature advisory spacing value of the species.
- **Companion Evaluation:** For any two plants $P_1$ and $P_2$ within mutual influence distance:
  - Identifies beneficial synergies (e.g., Basil repelling pests from Tomatoes) and flags them as active companions.
  - Raises warnings for biological "enemies" (harmful interactions) placed too close together.
- **Directional Sensitivity:** Honors the directed nature of the relationship (e.g., plant A helps plant B, but plant B might not help plant A) as defined in `plant-relation.md`.

---

## 5.3 Crop Rotation Advisory Heuristic `[TARGET STATE (Pending Iterations [77](../../roadmap.md#iteration-77-compute-36-month-family-occupancy-via-db-aggregation) & [78](../../roadmap.md#iteration-78-generate-advisory-warnings-for-soil-depletion))]`

To maintain soil health, prevent nitrogen depletion, and minimize pathogen accumulation, the `ecologicalReport` includes crop rotation recommendations:

- **Pure Computational Flow (No Repository Access):** In compliance with architectural boundaries, the `SpatialService` **MUST NOT** directly query databases or access repositories. The Application layer use case (e.g., compiling the report or saving the layout) is responsible for retrieving the historical dataset and injecting it into the `SpatialContext` before running validations.
- **RAM Optimization via Flat Projections (Opportunity 2.6):** To prevent severe memory overhead and Event Loop blocking under high concurrency (Risk 1.7), use cases do not load or hydrate full `PlantInstance` domain aggregates. Instead, they query an optimized, lightweight flat projection from MongoDB:
  ```typescript
  type HistoricalCropSummary = {
    familyId: string;
    occupiedFrom: string; // transplantedAt ?? sownAt
    deletedAt: Date | null;
  };
  ```
- **Heuristic: Cumulative Occupancy:** Instead of a complex, error-prone sequential analysis of consecutive plantings in code, rotation suitability is evaluated using a **cumulative temporal occupancy** metric:
  - The database layer executes an optimized **MongoDB Aggregation Pipeline** that groups historical crops in the target `Bed` over the past 36 months by botanical `familyId`, summing up their active growing days:
    $$\text{activeDays} = \sum (\min(T, \text{deletedAt}) - \text{occupiedFrom})$$
    where $T$ represents the evaluation time (now) and `deletedAt` defaults to $T$ for crops that are still active/alive.
  - **Source of the history** ([Iteration 84w](../../roadmap.md#iteration-84w-crop-removal-with-a-reason-and-ended-crop-history), delivered): every ended stay of a crop in a bed, with its family, entry day and end day, is available from `PlantInstance.endedStays()` and `GET /api/v1/plant-instances/history` ([plant-instance.md §5.4.2](./plant-instance.md)). An ended cycle (`endReason` `harvested` or `dead`) counts until its end day (`endedAt`); a stay left by a transplant counts until the transplant day; a crop removed by mistake (`endReason: mistake`) never counts; a crop removed before end reasons existed counts until the UTC day of its removal.
  - A crop occupies its bed from `transplantedAt ?? sownAt`: a crop sown in a seedbed and transplanted later counts in its final bed only from the transplant day. `transplantedAt` is the latest move; earlier beds and days can be derived from the crop's `transplants` history (or `PlantInstance.residences()`) if a rotation rule ever needs them ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)). Crops in a seedbed are excluded from family occupancy and rotation altogether ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)).
  - The `SpatialService` receives this aggregated temporal summary `[{ familyId: string, activeDays: number }]` via the context.
  - **Invariant Warning:** If any botanical family (such as Solanaceae) has occupied the bed for more than a critical threshold (e.g., more than **365 cumulative days** out of the past 36 months), the engine generates a non-blocking advisory warning suggesting restorative, nitrogen-fixing crops (like Leguminosae).

---

## 5.4 Microclimate & Sun Exposure Validation `[TARGET STATE (Pending Iterations [61](../../roadmap.md#iteration-61-add-shadezones-to-bed-aggregate) & [62](../../roadmap.md#iteration-62-validate-localized-sun-exposure-against-plant-preferences))]`

The service performs solar compatibility checks:

- **Local Exposure Resolution:** For coordinate-based beds, the system resolves the localized sun exposure at the plant's exact placement coordinate $(x, y)$:
  - If the coordinate $(x, y)$ falls within any of the Bed's defined `shadeZones` (bounding box checks: $startX \le x \le endX$ and $startY \le y \le endY$), the localized exposure level is overridden by that zone's exposure.
  - Otherwise, it defaults to `'full_sun'`.
- **Sun Exposure Matching:** Compares this localized resolved exposure against the biological light requirements and preferences defined in the `Plant` aggregate catalog.
- **Environment Bypass:** Under the centralized **Protected Environment Bypass Rules (Section 5.4.1)**, the solar check is strictly bypassed for `'indoor'` environments, or any bed where `hasArtificialLight === true`.
- **Advisory Alarm:** Emits a warning if a mismatch occurs (e.g., placing shade-loving lettuce in a `'full_sun'` area, or placing solar-loving tomatoes in a `'full_shade'` zone).

### 5.4.1 Centralized Protected Environment Bypass Rules

To ensure realistic climate and biological modeling, environmental protection bypasses are decoupled based on physical structure:

1. **Solar Exposure (Spatial System):**
   - **Bypassed strictly ONLY for `'indoor'` environments, or any Bed with the explicit `hasArtificialLight === true` flag**, assuming complete or supplementary reliance on artificial lighting.
   - **Active for `'greenhouse'` and `'outdoor'` environments** unless overridden by `hasArtificialLight === true`. Greenhouses are transparent structures that rely entirely on natural sunlight; therefore, plants inside a greenhouse still undergo standard solar checks and shade zone validations by default.
2. **Precipitation / Rain Silencing (Reminders System):**
   - **Bypassed for both `'indoor'` and `'greenhouse'` environments.** Both structures feature physical roofs that block external rainfall. Thus, watering reminders for these protected environments must never be delayed or silenced by outdoor precipitation forecasts (detailed in `reminders.md`).

---

## 5.5 Exclusion of Terminated Instances & Temporal Space Liberation (Time-Travel) `[TARGET STATE (Pending Iterations [22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance) & [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator))]`

- The spatial system processes space-time coordinates. All spatial calculations (collision detection, boundary checks, and companion distance calculations) are evaluated relative to a target datetime parameter `T` (defaulting to the current execution time).
- A plant instance is considered physically occupying space in the bed at time `T` if and only if:
  1. It occupies the bed (`(transplantedAt ?? sownAt) <= T`)
  2. It has NOT been removed (`status !== 'removed'`, or it was removed after `T`). Whatever the removal's reason ([Iteration 84w](../../roadmap.md#iteration-84w-crop-removal-with-a-reason-and-ended-crop-history)), a removed crop frees its space; the reason only decides whether its stay counts for rotation (§5.3: `harvested`/`dead` until the end day, `mistake` never).
  3. It has NOT reached a terminal biological state (`growthStatus !== 'harvested'` AND `growthStatus !== 'dead'`).
- Any plant instance that has been removed or has reached a terminal biological state immediately liberates the physical space it occupied in the bed. Today the removal is what ends a cycle (with the reason `harvested` or `dead` and its end day); time-aware liberation of terminal crops that are not removed is still pending.
- This temporal coordinate calculation allows new plant instances to be placed in that same location without collision warnings.
- **Contract change, front end first:** today harvested and dead crops keep their space until removed, and the OpenAPI contract says so (`CropGrowthStatus` and the crop batch endpoints). Delivering this rule changes those descriptions, and the front end, which mirrors the spacing check on the client, is told before it ships.
- **Undelete / Restore Validation (Collision Prevention):** If a user attempts to "undo" a deletion (e.g., restoring a soft-deleted plant instance back to `status: 'active'`), this mutation MUST NOT be treated as a simple database flag toggle. The backend MUST feed the restoring plant back through the `SpatialService` synchronous checks. If the liberated physical space has been occupied by another active plant instance in the meantime resulting in a hard geometric collision ($0\text{cm}$ overlay), the restoration transaction MUST be aborted and return a `409 Conflict`.

---

## 5.6 Determinism

Same input MUST produce same output always.

---

## 5.7 Dry-Run Layout Simulation and Batch Save Patterns (KonvaJS Optimization)

To support real-time visual drag-and-drop on a spatial canvas (using rendering engines like KonvaJS) without flooding the database with hundreds of writing requests or throwing frequent concurrency errors, the system enforces a strict distinction between **Draft Layout Simulation** and **Consolidated Layout Saving**:

### 5.7.1 Dry-Run Layout Simulation (Stateless Verification) `[TARGET STATE (Pending [Iteration 66](../../roadmap.md#iteration-66-implement-stateless-layout-simulation-endpoint))]`

- **Concept:** When a user is interacting with the spatial canvas (dragging crops, arranging spacing), the client-side app sends debounce requests (e.g. on dragging finish) to simulate the layout in-memory.
- **Backend Execution:** The backend usecase retrieves the corresponding `Bed` and its static background (like 36-month rotation history summary) and feeds the proposed layout array (sent entirely by the client in the request body) into `SpatialService` inside memory.
- **Inventory Bypass Rule (Dry-Run):** To guarantee sub-millisecond responsiveness and complete isolation of concerns, **the simulation engine strictly ignores all SeedBank stock availability limits**. It does not perform any seed-level queries or stock evaluations during the dry-run, focusing exclusively on geometric boundaries, overlaps, solar microclimates, and rotation histories.
- **Database Impact:** **0 writes, 0 updates, zero state mutation.** The database is read-only, preventing write locks or OCC version bumps while the user is playing with ideas.
- **Response:** Instantly returns the calculated `ecologicalReport` (including companion indices, boundary alerts, and spacing warnings) so the Canvas can immediately paint interactive color rings (green/yellow/red) for real-time user feedback.

### 5.7.2 Consolidated Layout Saving (Batch Persistence & Planning Modes) `[TARGET STATE (Pending Iterations [67](../../roadmap.md#iteration-67-implement-transactional-batch-save-layout-endpoint) & [68](../../roadmap.md#iteration-68-persist-pre-computed-ecological-reports-on-bed))]`

- **Concept:** Once the user is satisfied with their canvas configuration, they press "Save Layout". Because the tool serves both as a future planner and a current execution log, the API accepts a `linkToSeedBank: boolean` flag in the payload.
- **Mode: Planning (`linkToSeedBank: false`):** The layout is saved to the database. No inventory checks are made, and no stock deduction events are dispatched to Kafka. The user is freely planning a future season (e.g., planning in June for September) without needing the physical seeds on hand.
- **Mode: Execution (`linkToSeedBank: true`):** The backend performs a **synchronous, read-only validation** against the SeedBank inventory. If the required quantities exceed the user's active stock, the system does not fail-fast or abort the entire transaction. Instead, it automatically switches those specific out-of-stock placements to Planning Mode (by setting `linkToSeedBank` to `false` for those items), allows other valid placements with sufficient stock to deduct stock asynchronously, and includes a warning (specifying the affected placement IDs and details in a structured `warnings` array inside the standard JSON response body).
- **Backend Execution:** The backend clears previous active instances inside the Bed, runs a final synchronous validation of the whole layout (including the non-blocking stock check and auto-conversion if in Execution Mode), and persists the new crop coordinates in a single database transaction (`ClientSession`).
- **Version precondition:** the save changes the Bed, so it requires `If-Match: "<bed version>"` like every other bed write (missing → `428`, outdated → `412`, see api-layer.md §7.1). Two users saving layouts of the same bed from the same version: one wins, the other gets `412` and must reload. The dry-run simulation writes nothing and needs no `If-Match`.
- **Pre-computed Read Model Optimization:** During this write step, the final synchronous `ecologicalReport` and calculated crop `warnings` are computed once and stored **directly as persisted fields** inside the `Bed` (and `PlantInstance` documents).
- **Fast GET Pathways (O(1) Reads):** Subsequent GET requests requesting the Bed or its list of plant instances do **NOT** execute the `SpatialService` or run Euclidean distance checks on-the-fly. They simply return the pre-computed and stored warnings/report directly from the database document, securing absolute sub-millisecond retrieval speeds under high load.
- **Eventual Consistency Pattern `[TARGET STATE]`:** To prevent these pre-computed snapshots from becoming stale when the global botanical catalog (`Plant`) or the companion graph (`PlantRelation`) is modified by administrators, the system uses Kafka. Updates to the catalog emit domain events that trigger asynchronous background workers. These workers recalculate the snapshots for any beds containing the affected species, maintaining data consistency without impacting standard API read times.
- **Algorithm Upgrade Mass Recalculation `[TARGET STATE]`:** If the backend codebase is deployed with improved spatial algorithms (e.g., transitioning from 2D collision rules to 3D root volume intersections or trigonometric shadow mapping), existing pre-computed snapshots will become mathematically dissonant with the new rules, causing UX confusion. To resolve this, deployments carrying spatial engine upgrades MUST manually trigger a global system event (e.g., `SystemSpatialEngineUpgraded`) to Kafka. Throttled asynchronous workers will consume this event and progressively recalculate all bed snapshots worldwide over several hours, ensuring the entire database eventually speaks the exact same mathematical language without saturating production.
- **Unified Event Dispatching:** If `linkToSeedBank` is true, saving the layout generates a single consolidated `BedLayoutSaved` domain event, which is pushed to Kafka post-commit for asynchronous side-effects (like recalculating care schedules and executing the actual inventory decrement in the background).

---

# 6. CURRENT STATUS

## Implemented

- SpatialService pure implementation (basic math spacing).
- SpatialContext model.
- spacingCm validation rule.
- Math-based distance calculations.
- Vector2D domain spatial value object and mathematical operations ([Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md)).
- ~~SpatialProjectionService and CrossBedCompanionService~~ ([Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md)): removed with the layout's companion graph in [Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out).
- `CropPlacementRule` (`spacing` | `onePerPosition`): plant spacing in garden beds, one crop per position in seedbeds (§5.1.0, [Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)).
- BedFootprint and the shared figure geometry (rectangle and circle bed-to-bed collision detection) ([Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md)).

## Pending `[TARGET STATE (Pending Phase 9, 10 & 13 Iterations)]`

- Container volumetric & capacity collision rules `[TARGET STATE (Pending [Iteration 58b](../../roadmap.md#iteration-58b-implement-container-volumetric-capacity-validation))]`
- Sun exposure microclimate matching `[TARGET STATE (Pending [Iteration 62](../../roadmap.md#iteration-62-validate-localized-sun-exposure-against-plant-preferences))]`
- PlantRelation companions graph proximity queries (`ecologicalReport`) `[TARGET STATE (Pending Iterations [37](../../roadmap.md#iteration-37-implement-plantrelation-aggregate-and-repository), [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator) & [64](../../roadmap.md#iteration-64-scale-down-advisory-spacing-for-beneficial-companions))]`
- 36-month Crop rotation event analytics `[TARGET STATE (Pending [Iteration 77](../../roadmap.md#iteration-77-compute-36-month-family-occupancy-via-db-aggregation))]`
- Temporal time-travel space liberation logic `[TARGET STATE (Pending Iterations [22](../../roadmap.md#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance) & [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator))]`
- **`[TARGET STATE (Pending [Iteration 63](../../roadmap.md#iteration-63-bypass-2d-collisions-for-complementary-vertical-strata))]` Vertical Canopy Strata & Guild Layering:**
  - **Concept:** Permaculture systems utilize up to 7 distinct vertical canopy layers (root, ground cover, herbaceous, shrub, low tree/sub-canopy, overstory canopy, and climber/vine). A single physical 2D location can hold multiple plants growing at different heights/root zones.
  - **Collision Override:** The 2D geometric collision engine is upgraded to incorporate the biological `stratum` attribute. Two plants occupying overlapping physical positions do NOT generate space invasion or proximity warnings if they occupy complementary strata (e.g., growing carrots in the `'root'` layer under trellised tomatoes in the `'climber'` layer).
- **`[TARGET STATE (Pending [Iteration 64](../../roadmap.md#iteration-64-scale-down-advisory-spacing-for-beneficial-companions))]` Dynamic Companion Proximity Scaling:**
  - **Concept:** Monoculture spacing guidelines: $\text{distance}(P_1, P_2) \ge \max(\text{spacingCm}_1, \text{spacingCm}_2)$ are agronomically conservative. High-density polyculture guilds achieve synergistic density increases through root and canopy complementation.
  - **Dynamic Scaling:** If a strong `'beneficial'` companion relationship is active between two plants in the directed graph, the advisory spacing limit is dynamically reduced (e.g., scaled down by a factor of `0.75` or `0.80`), allowing closer planting of mutualistic partners without triggering visual alerts.

---

# 7. ANTI-PATTERNS

- No repository or direct database access inside computation methods (data must be fetched and mapped in application layer first).
- No API or transport layer logic.
- No mutation of domain objects.
- No reliance on global temporal state.
