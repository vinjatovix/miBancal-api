# MODULE: PLANT RELATIONS

version: 1.4.0
source-spec: v1.4.0
status: evolving

---

## 1. PURPOSE

This module defines the companion planting relationship system of MiBancal.

It models botanical interactions between different plant species to support ecological garden planning, companion suggestion, and warning systems.

---

## 2. CORE RESPONSIBILITY

The Plant Relations module is responsible for:

- Defining ecological relationships between plant definitions.
- Modeling directional companionship rules (helps, helped by, avoids).
- Enforcing access boundaries for managing relationship definitions.
- Serving as the mathematical edge catalog for the Spatial System's companion proximity calculations.

---

## 3. DOMAIN ROLE

PlantRelation is:

- A Domain Aggregate Root (`PlantRelation` acts as its own aggregate root, persisted in the `plant_relations` collection).
- An edge in a directed botanical graph.
- Globally consistent across the system.

PlantRelation is NOT:

- A spatial instance property (it does not know about Beds or coordinates).
- An active lifecycle manager (it represents static botanical intelligence).

---

## 4. DATA MODEL

### 4.1 PlantRelation (Aggregate Root)

Each record represents a directional biological interaction from a source plant species to a target plant species.

- `id`: UUID (value object)
- `sourcePlantId`: UUID (foreign key pointing to source `plants` catalog)
- `targetPlantId`: UUID (foreign key pointing to target `plants` catalog)
- `type`: enum (`beneficial` | `harmful` | `neutral`)
- `strength`: integer (1 to 5, representing interaction intensity)
- `constraints`: (optional object representing proximity rules)
  - `minDistanceCm`: PositiveNumber
  - `maxDistanceCm`: PositiveNumber
- `reason`: string (human-readable explanation of the ecological interaction, e.g., "Alliums repel carrot flies; carrots confuse onion flies")
- `metadata`: Audit metadata

---

## 5. DIRECTIONAL MODEL (WIKIPEDIA LIST OF COMPANION PLANTS ALIGNMENT)

To support the varying nature of botanical synergies, plant interactions are modeled as **directional relationships**:

1. **Directional (One-Way):**
   - A plant can provide a localized ecosystem service without receiving direct benefits.
   - _Example:_ Borage helps Strawberries by repelling pests (`Borage` -> `Strawberries` beneficial relation exists), but Strawberries do not provide any direct active benefit to Borage (no inverse relation is required).
2. **Bidirectional (Mutual):**
   - Mutualistic pairings where both plants actively benefit each other are modeled as **two separate directed relationships**.
   - _Example:_ Tomatoes and Basil. Tomatoes provide shade, and Basil repels thrips. This is represented by two independent directed edges: `Basil` -> `Tomatoes` (beneficial) and `Tomatoes` -> `Basil` (beneficial).
3. **Avoid / Harmful (Functionally Bidirectional):**
   - While the underlying biological mechanism of incompatibility may be directional (e.g., Walnut tree roots excrete juglone which is toxic to Tomatoes), the practical agricultural application is bidirectional.
   - For safety and simplicity, if a harmful relation is defined from `A` -> `B`, the Spatial System treats proximity warnings as bidirectional during Bed layout analysis.

---

## 6. RELATIONSHIPS

- `PlantRelation` depends on `Plant` (source & target IDs must be valid active plant catalog species).
- The `SpatialSystem` depends on `PlantRelation` to:
  - calculate the dynamic `ecologicalReport` of individual Beds (`CropSpatialService`).
  - cross-bed synergies are no longer computed server-side: the location layout's companion graph (`CrossBedCompanionService`, [Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md)) was removed in [Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out). The catalogue (`GET /api/v1/plant-relations`) serves the ecological graph, and clients evaluate links on their own planting draft.

---

## 7. ACCESS CONTROL & ROLE SECURITY `[TARGET STATE (Pending Iterations [31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware) & [38](../../roadmap.md#iteration-38-expose-plantrelation-crud-endpoints))]`

- **Read Operations:** Publicly available without authentication (public catalog access).
- **Write/Mutation Operations:** Restricted strictly to **Administrator** and **Collaborator** roles. Standard Users cannot modify the global companion graph.

_Note: For the exact HTTP verbs, status codes, and routing parameters exposing these rules, see **api-layer.md**._

---

## 8. BOUNDARY RULES

- **No Embedded Relationships:** Plants do not embed relationship arrays. The graph is stored entirely externally in its own collection (`plant_relations`) to prevent document size bloat and write lock contention.
- **Reference Integrity:** Deleting a `Plant` definition from the catalog MUST trigger validation to prevent orphaning active `PlantRelation` edges.
- **Eventual Consistency Side-Effects `[TARGET STATE]`:** The creation, updating (`PATCH`), or deletion of a `PlantRelation` record MUST dispatch a domain event (e.g., `PlantRelationUpdated`) to the Event Bus. This triggers asynchronous workers to seamlessly recalculate and update the stale spatial `ecologicalReport` snapshots stored in active Beds worldwide, without blocking the administrator's API response.

---

## 8bis. "APPLIES TO A PLANT" READ RESOLUTION

Listing relations for one plant, or for every plant of a location layout, must
cover every tier at once, so the listing accepts
`filter[appliesToPlantId][eq]=<plantId>` (one plant) or
`filter[appliesToPlantId][in]=<id>,<id>,…` (1–100 plants, counted as sent;
more than 100 → `400` naming `filter.appliesToPlantId.in`; `eq` and `in`
together → `400`) `[CURRENT STATE (Done in [Iteration 84u](../../roadmap.md#iteration-84u-batch-catalogue-reads-for-the-location-layout))]`:

- The application layer resolves the requested plants, with **one catalogue
  read** whatever their number, to a set of taxonomic coordinates: every
  requested id (lower-cased, distinct), the **genera derived from their
  scientific names** (first word, capitalized — scientific names are stored
  lower-case while a relation's genus value is stored capitalized, so the
  derivation normalizes before matching; a name with no derivable genus, such
  as a leading hybrid "×", simply skips the genus tier) and their family ids.
  Only active plants contribute genus and family; unknown or deleted ids keep
  their plant tier. Persistence does no I/O, so this resolution happens before
  the query is built.
- The query matches, in a **single OR clause** (so pagination, order and totals
  cover the whole union), relations where any requested plant participates as
  source OR target through the plant, genus or family tier (`$in` on each
  tier), plus broadcast relations (`target.scope = all`; `source` is never
  broadcast). A relation that applies to several requested plants is listed
  once, and `pagination.totalItems` counts the union.
- With `eq`, each returned item carries two computed fields: `appliesVia`
  (`plant | genus | family | all`, the most specific tier that matched —
  `plant > genus > family > all`) and `role` (`source | target`, the side the
  queried plant sits on; a specificity tie between sides resolves to `target`).
  With `in` they are absent, even for a single id: on a union they would be
  ambiguous, so the client works out which plants a relation concerns.
- The listing orders by `createdAt desc, id asc` by default, and every explicit
  sort ends with `id asc`, so pages fetched in parallel never repeat or skip a
  relation.

This is the read-side counterpart of the hierarchical companion resolution;
the spatial **evaluation** engine (proximity-based tier shadowing) remains
future work.

---

## 9. CURRENT IMPLEMENTATION STATUS

### Implemented

- Core conceptual model defined.
- Aggregate, repository and CRUD endpoints.
- Taxonomic scopes (plant/genus/family) and broadcast (`all`) on source/target.
- "Applies to a plant" read resolution (`appliesToPlantId`) with derived genus,
  single-query tier matching and `appliesVia`/`role` annotation (see §8bis).
- Relation embedding via `include`: `sourcePlant`/`targetPlant` (companion plant
  summary for plant-scope sides) and `sourceFamily`/`targetFamily` (family
  summary `{ id, name, slug }` for family-scope sides). Genus sides need no
  reader: the label is the `value` itself.

### Pending `[TARGET STATE (Pending [Iteration 37](../../roadmap.md#iteration-37-implement-plantrelation-aggregate-and-repository))]`

- Domain Aggregate Root (`PlantRelation.ts`) and value objects.
- MongoDB document schema (`PlantRelationDocument`) and repository mapping.
- CRUD API controllers (for exposed HTTP endpoints, routing, and REST semantics, refer strictly to **Module: OpenAPI Contract (openapi.md)**).
- Integration with the Spatial System proximity calculators.

---

## 10. FINAL NOTE

The Plant Relations module turns the isolated botanical catalog into a connected ecological network, mirroring real-world biodiversity synergies and permaculture guidelines.
