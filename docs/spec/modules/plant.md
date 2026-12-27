# MODULE: PLANT

version: 1.5.0
source-spec: v1.5.0
status: formalized (derived from codebase snapshot)

---

## 1. PURPOSE

The Plant module defines the --biological definition layer-- of MiBancal.

It represents a plant as a --species-level aggregate--, not a spatial or temporal instance.

Plant is the --source of agronomic truth-- used by:

- PlantInstance (runtime occurrence)
- Knowledge System (ecological context)
- Spatial System (indirect spacing rules)
- Events System (context enrichment)

---

## 2. DOMAIN ROLE

Plant is a --definition aggregate root--.

It is responsible for describing:

- identity (what it is)
- traits (how it behaves biologically)
- phenology (how it develops over time)
- knowledge references (ecological context)

---

## 3. CORE PRINCIPLE

> Plant defines _what a plant is_, not _what happens to it in space or time_

Rules:

- Plant is NOT spatial
- Plant is NOT temporal
- Plant is NOT lifecycle runtime
- Plant is NOT event-driven

---

## 4. INTERNAL STRUCTURE

Plant is composed of 4 core subdomains:

### 4.1 Identity

```ts
{
  name: {
    primary: string;
    aliases?: string[];
  };
  scientificName: string;
  family: string;
}
```

Rules:

- primary name is required semantic identifier
- `scientificName` is required on every plant (decided 2026-10-02): the contract publishes it, so the `normalize-plant-knowledge` migration stops on a stored plant without one instead of inventing it
- aliases are optional semantic enrichments
- enforced by the `PlantIdentity` value object (decided 2026-10-02): its constructor trims `name.primary`, `scientificName` and `family`, rejects them blank (`InvalidArgumentException`, `400`) and drops empty aliases, on create, load and update alike
- family links to taxonomy layer (external bounded context)

#### Slug `[CURRENT STATE (Done in [Iteration 90b](../../roadmap.md#iteration-90b-recompute-legacy-plant-slugs))]`

- `PlantIdentity` derives the `slug` from `scientificName` with the shared slug rule: lower-case, whitespace runs become `-`, every character outside `[A-Za-z0-9_-]` is dropped (dots of `var.`/`subsp.`/`spp.`, the hybrid sign `×`, apostrophes, accented letters), hyphen runs collapse and leading/trailing hyphens go. _Brassica oleracea_ var. _italica_ → `brassica-oleracea-var-italica`; _Citrus_ × _limonia_ → `citrus-limonia`.
- Output only: the API never reads a slug from input; it is recomputed whenever the scientific name changes.
- Unique across all plants (`plants_slug_unique`, [persistence.md](./persistence.md)), soft-deleted ones included, so a soft-deleted plant keeps its slug reserved.
- `GET /plants/{idOrSlug}` resolves anything that is not a UUID by slug. An old slug is not redirected (`404`); links by id keep working.
- Every plant has a slug, so a full read always sends it; a read with `fields[plants]` sends it when requested.
- The read view returns the stored slug, which must equal the derived one (read-view parity); the `20261130120000-recompute-plant-slugs` migration brought legacy slugs in line.

---

### 4.2 Traits (Biological constraints)

```ts
{
  lifecycle: PlantLifecycle;
  size: {
    height: Range;
    spread: Range;
  }
  spacingCm: Range;
  ecological?: {
    edible?: boolean;
    toxic?: boolean;
    toxicityNotes?: string;
  }
  // [TARGET STATE (Pending [Iteration 63](../../roadmap.md#iteration-63-bypass-2d-collisions-for-complementary-vertical-strata))]
  stratum?: 'root' | 'ground_cover' | 'herbaceous' | 'shrub' | 'low_canopy' | 'overstory_canopy' | 'climber';
}
```

#### Meaning

- lifecycle → biological growth pattern
- size → expected physical bounds
- spacingCm → **advisory spatial constraint (NOT enforcement)**
- ecological → safety facts for quick banners and filters (decided 2026-10-05):
  - `edible`: some part of the plant is edible; `toxic`: some part is known to be toxic or harmful. Both may be `true` (potato: edible tubers, toxic leaves).
  - `toxicityNotes`: what the hazard is (toxic parts, doses, whether cooking or drying reduces it), trimmed and never blank (`400`). Catalog notes are written in Spanish from PFAF's "Known Hazards". It may come without `toxic` when the hazard is too vague to flag (only in large doses, a toxic genus…).
  - Each key is optional and an absent key means **no data**, never `false`; `ecological` without keys is left out, never stored as `{}`.
  - `PATCH` follows JSON Merge Patch per key: an absent key is kept, `null` removes it.
  - Catalog values come from Plants For A Future (pfaf.org), loaded by the `20261005120000-plant-ecological-traits` migration.
  - This replaces the earlier plan of `edibility: boolean` plus `toxicity: 'none' | 'low' | 'high'`: PFAF does not grade toxicity, so a three-level scale could not be filled from a source. `attractsPollinators` and `invasivePotential` stay out until there is data for them.
  - Not to be confused with `knowledge.ecology` (agronomic benefits as free text).
- stratum → **[TARGET STATE (Pending [Iteration 63](../../roadmap.md#iteration-63-bypass-2d-collisions-for-complementary-vertical-strata))]** optional canopy/strata classification used by the spatial system to bypass geometric 2D overlap warnings in polyculture companion planting guilds (e.g. root layers occupying the same 2D footprint as trellised climbers).

#### Important boundary rule

Spacing is:

> advisory constraint for SpatialSystem, not a rule enforced by Plant

---

### 4.3 Phenology (time behavior model)

#### Sowing `[CURRENT STATE (Done in [Iteration 35](../../roadmap.md#iteration-35-make-plant-sowing-block-optional))]`

Encapsulated under `phenology.sowing` as an **optional, structured submodel (PlantSowing)**. For plants that are sterile or only propagated vegetatively (such as Russian Comfrey _Symphytum x uplandicum_ / _Bocking 14_ which has no viable seeds), the `sowing` block can be completely omitted. Absence is modeled by **omitting the key** from the document and responses, never by storing `null` (only `deletedAt: null` is allowed). On `PATCH`, `sowing: null` clears it, a partial object merges into an existing block, and a full valid block is required when adding sowing to a plant that had none.

If present, `PlantSowing` comprises:

- `seedsPerHole`: Range (min and max seeds to sow per station)
- `germinationDays`: Range (min and max days for sprouting)
- `seedViabilityYears`: PositiveNumber `[NOT PLANNED]` (optional average lifespan in years of the seeds; no lot expiry is derived from it today)
- `months`: MonthSet (the allowed calendar months for sowing)
- `methods`: Object containing specific sowing methods and their depths:
  - `direct`: SowingMethod (mandatory, containing `depthCm: Range` for direct soil sowing)
  - `nursery`: SowingMethod (optional, containing `depthCm: Range` for starter seedbed cells; **`[TARGET STATE (Pending)]`** - currently named `starter` in the codebase and slated to be renamed to `nursery`; the rename is a separate target and was **not** part of [Iteration 35](../../roadmap.md#iteration-35-make-plant-sowing-block-optional), which only made the block optional)

Rules:

- Validation is strict at construction time if the `sowing` block is provided.
- `months` must not be empty if `sowing` is present.
- If a plant is sterile or vegetatively-only propagated, the system bypasses `sowing` validation completely.

---

#### Flowering

Value object `PlantFlowering`.

- `months`: MonthSet (empty for a plant that does not flower in a yearly cycle). An empty `months` may still carry a `pollination`: bamboos (`Fargesia`) flower once every few decades and are wind-pollinated (decided 2026-10-02).
- `pollination` (optional), value object `Pollination`:
  - `types`: PollinationType[] (`insect`, `wind`, `self`, `water`, `bird`, `bat`), at least one and no repeats; a plant may be pollinated in several ways (tomato: `self` helped by bumblebees, `insect`). Decided 2026-10-02 (it was a single `type`).
  - `agents`: string[] (optional list of animal vectors); only with an `insect`, `bird` or `bat` type; an empty list is no agents
  - A plant that is not pollinated has no `pollination`: plants that reproduce by spores (horsetails, with a `spores` propagation method; their `months` are those of the spore-bearing stems), sterile hybrids, or plants that do not flower in cultivation. `spore` and `none` were removed from `PollinationType` (decided 2026-10-02): they are not ways of pollinating.

---

#### Harvest

Value object `PlantHarvest`.

- `months`: MonthSet (empty for a plant that does not harvest)
- `description` (optional; trimmed and never blank when given, decided 2026-10-02)

Every plant is sown, but not every plant flowers or is harvested: on create, `phenology.flowering` and `phenology.harvest` may be left out and are stored with no months (decided 2026-10-02).

---

#### Thermal Requirements `[CURRENT STATE (Done in [Iteration 84d](../../roadmap.md#iteration-84d-optional-thermal-phenology-block-on-plant-aggregate))]`

Optional value object `PlantThermal` under `phenology.thermal`: the heat a species needs to develop, for a standard mid-season reference cultivar. A plant without recorded heat requirements has no `thermal` key at all (never `null` or `{}`).

- `baseTemperature`: number in °C, required. The lower developmental threshold $T_{base}$ below which development stops (10 °C tomato, 4.4 °C lettuce, 7 °C pea). Closed range [-5, 35]; decimals are kept as sent.
- `upperCutoff`: optional number in °C. The upper threshold $T_{cutoff}$ above which extra heat no longer speeds development. At most 50 °C and strictly greater than `baseTemperature`.
- `milestones`: 1 to 3 `PlantThermalMilestone`, each name at most once:
  - `milestone`: `harvest` | `flowering` | `maturity`
  - `targetGdd`: positive finite number (accumulated degree-days in °C·day), stored as sent (no rounding, no upper bound)
  - `fromEvent`: `sowing` | `transplant`, the event the published target is counted from
  - `description`: optional; trimmed, never blank (≤ 2000 characters) and never `null`
  - `approximate`: optional boolean ([Iteration 84f](../../roadmap.md#iteration-84f-crop-thermal-progress--adaptive-harvest-projection)), `true` when the target is less precise than usual (counted from emergence, a pot or single-season trial, a non-standard harvest stage). Accepted as `true` or `false` on create and update; stored and returned only when `true` (absent means precise, `false` is never stored or returned). Crop thermal progress copies it to each milestone as `approximate: true | false`.
- `sources`: optional bibliographic citations (FAO 56, UC Davis IPM…), up to 200; each trimmed and never blank (≤ 2000 characters); two citations equal after trimming and ignoring case are rejected (not silently dropped). An empty list is no sources and is not stored.

Milestones and sources keep the submitted order: order is significant, and an update that only reorders them is a change (it advances the version). Milestone targets are not compared with each other (lettuce is harvested before it flowers), and `fromEvent` is not checked against the plant's sowing methods.

##### Design Decisions & Rules

- **Why `fromEvent` lives on the milestone**: published degree-day targets are calibrated against a specific event (from transplanting for Solanaceae, from direct sowing for root crops). Keeping it per milestone preserves traceability to the source and lets the crop progress engine align each target with the crop's dates: a `transplant` milestone counts from the crop's first day in a bed that is not a seedbed (`sownAt` for a crop sown in place), a sowing milestone from `sownAt` (see plant-instance.md §5.5) ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)).
- **Where the rules live**: Zod checks shape and single-field bounds (types, enums, ranges, list sizes, non-blank texts, which fields accept `null`). `PlantThermal` checks them again and owns every rule that spans fields or items: cut-off above base, unique milestone names, unique citations and completeness of a new profile. The cut-off rule is evaluated on the **resulting** profile, so a `PATCH` that raises `baseTemperature` to 32 °C against a stored cut-off of 30 °C is rejected. Every rejection answers `400` with the field path in `errors` (`phenology.thermal.upperCutoff`, `phenology.thermal.milestones.0.targetGdd`, `phenology.thermal.sources.1`…).
- **PATCH semantics** (JSON Merge Patch, as `phenology.sowing`):
  - `thermal` absent → kept; `thermal: {}` → no-op; `thermal: null` → the profile is removed (no-op when there is none).
  - Object on a plant with a profile → merged: `baseTemperature` replaces the stored value, `upperCutoff: null` and `sources: null` (or `[]`) remove those fields, `milestones` and `sources` replace the stored lists as a whole (no item merge).
  - Object on a plant without a profile → must be complete (`baseTemperature` and `milestones`), otherwise `400` at the missing path.
  - `baseTemperature: null`, `milestones: null` and `null` on any field inside a milestone are rejected.
  - An update whose resulting profile equals the stored one does not advance the version nor refresh audit data.
- **Persistence**: absence is modeled by **omitting the key** in MongoDB and in responses; removals are `$unset` (`phenology.thermal`, `phenology.thermal.upperCutoff`, `phenology.thermal.sources`). No migration, index or validator was needed.
- The phenology sections (`sowing`, `flowering`, `harvest`, and optional `thermal`) form the `PlantPhenology` value object, whose `update(changes)` applies a `PATCH`.

#### Curated Thermal Baselines `[CURRENT STATE (Done in [Iteration 84e](../../roadmap.md#iteration-84e-curate-baseline-thermal-requirements-for-catalog-plants))]`

- **Data**: the local catalog holds one reviewed profile per species, sent as the body of a `PATCH /api/v1/plants/{id}` (`{ "phenology": { "thermal": … } }`). Every figure was read in the full text of its cited source (table or section in `sources`). Base, cut-off and target come from the same study, the start event (`sowing` or `transplant`) is the one the source counts from, and the target is the first or market harvest. Since 2026-11-23 the app is treated as orientative guidance for home gardeners: a figure that is less precise but not wrong (counted from emergence, pot or glasshouse trial, a single season or cultivar, baby-leaf harvest) is accepted, its milestone is marked `"approximate": true` and its `description` says why (until 2026-11 the description started with "Approximate:" instead). Figures that would be wrong rather than imprecise stay out: base and target from different studies, soil-temperature degree days, calendar windows, harvests timed by frost. Fahrenheit values are converted in the citation.
- **Curated species (46)**: solanum lycopersicum, lactuca sativa, daucus carota, capsicum annuum, allium cepa, cucurbita pepo, phaseolus vulgaris, zea mays (sweet corn), brassica oleracea var. italica, cucumis sativus, pisum sativum, helianthus annuus, brassica napus var. napus, hordeum vulgare, avena sativa, triticum aestivum, sorghum bicolor, solanum melongena, citrullus lanatus, cicer arietinum, vicia faba, abelmoschus esculentus, linum usitatissimum, brassica oleracea var. botrytis, brassica oleracea var. gemmifera, carthamus tinctorius, foeniculum vulgare, vigna unguiculata, spinacia oleracea, raphanus sativus, beta vulgaris, eruca sativa, cichorium endivia var. crispum, ocimum basilicum, allium sativum, solanum tuberosum, gossypium hirsutum, cucumis melo, glycine max, oryza sativa, brassica juncea, setaria italica, panicum miliaceum, triticum turgidum, arachis hypogaea, pimpinella anisum. Grain, oil and seed crops target harvest maturity; vicia faba, vigna unguiculata, glycine max (edamame) and brassica juncea, also eaten green, store `maturity` (with `flowering` where the source gives it) instead of `harvest`, and abelmoschus esculentus, foeniculum vulgare, ocimum basilicum and panicum miliaceum store only `flowering`. Garlic and potato count from planting cloves or seed tubers, stored as `sowing`. Approximate milestones carry `"approximate": true`.
- **Applying**: through the existing plant API only, as an `admin` or `collaborator`: `GET /api/v1/plants?filter[identity][eq]=<scientific name>` to find the active plant whose `identity.scientificName` matches exactly, `GET /api/v1/plants/{id}` for its `ETag`, then `PATCH /api/v1/plants/{id}` with `If-Match` and the JSON body. Each change is validated, versioned and audited like any edit. There is no migration and no extra code in the application. Dev and production take the public catalog from a dump of the local database.

---

### 4.4 Knowledge (ecological & propagation reference layer)

The `knowledge` field contains rich agronomic and ecological information (represented by `PlantKnowledge`, required in the domain state since 2026-10-02), so mutation methods and mappers need no "absent knowledge" fallback. Its root system is mandatory and complete (type, depth and spread) since 2026-12-26: a stored plant without `knowledge`, or without a complete root system, is a server error (`500`). With that exception, this layer does not enforce hard domain constraints, but serves as the reference database for companions, soil profiles, and care routines.

#### 4.4.1 Propagation Knowledge `[CURRENT STATE (Done in [Iteration 12](../../roadmap.md#iteration-12-migrate-plants-endpoints-to-zod))]`

Instead of a flat array of keywords, propagation methods are defined as a rich structured object under `knowledge.propagation.methods` where each active propagation technique is mapped by name (e.g., `'division'`, `'cutting'`, `'layering'`, `'seed'`, `'sucker'`, `'grafting'`) to its own biological requirements.

On `POST` and `PATCH`, method names must be camelCase letters (`^[a-z][a-zA-Z]*$`), because they become storage paths; any other name returns `400`. Stored names that were not camelCase (`leaf_cutting`, `root cutting`, `air_layering`) were renamed by the `normalize-plant-knowledge` migration. The list of techniques is open today: limiting it to known ones is a proposal ([Iteration 38b](../../roadmap.md#iteration-38b-proposal-unscheduled-limit-propagation-methods-to-a-known-list)).

```ts
type Season = 'spring' | 'summer' | 'autumn' | 'winter';

type PropagationMethodDetails = {
  seasons?: Season[]; // non-empty, no repeats
  bestPractices?: string[];
  estimatedTimeWeeks?: Range;
};
```

A period that spans several seasons is listed season by season (e.g. "autumn to early spring" is `['autumn', 'winter', 'spring']`, "year round" is all four). Pruning entries use the same `seasons` list (`knowledge.pruning[].seasons`). A season cannot be repeated in a list: `PlantKnowledge` rejects it (`400`) and the contract publishes `uniqueItems` (decided 2026-10-02). Both replaced a single `season` value, which could not express those periods (decided 2026-10-02). A pruning entry's `frequencyPerYear` must be above zero (`0.5` is once every two years): `PlantKnowledge` rejects `0` or a negative value (`400`) and the contract publishes it (`minimum: 0`, `exclusiveMinimum`) (decided 2026-10-02).

This structured object allows the system to support diverse, multi-method cultivation strategies simultaneously, perfectly mirroring physical gardening reality (e.g., a single shrub variety like Blackberry or Raspberry being propagated via both stem cuttings and root division, while Russian Comfrey is listed with only crown division).

#### 4.4.2 Core Ecological & Soil Knowledge

- `soil`:
  - `ph`: Range (advisory pH tolerance, e.g. `[6.0, 6.8]`)
  - `availableDepthCm`: Range (advisory minimum and maximum soil depth needed)
- `rootSystem` (mandatory, with its three parts):
  - `type`: fibrous | taproot | tuberous | rhizomatous
  - `depthCm`: Range (advisory root depth)
  - `spreadCm`: Range (advisory root spread)
- `watering`:
  - `frequency`: string (e.g., `'weekly'`). Free text. Four values are read as days between two waterings (`PlantKnowledge.wateringIntervalInDays`): `daily` 1, `weekly` 7, `biweekly` 14 (every two weeks) and `monthly` 30. The text is compared as stored. Any other text (`regular`, `none`…) gives no interval, so the reminders plan no next watering from it ([reminders.md §5.3](reminders.md#53-planning-the-next-watering)).
  - `conditions`: string[]
- `light`:
  - `hoursMin`: number (minimum sun hours needed), from 0 to 24: `PlantKnowledge` rejects any other value (`400`) and the contract publishes it (`minimum`, `maximum`) (decided 2026-10-02)
  - `type`: full_sun | partial_shade | full_shade
  - `preference`: string (e.g. `'all_day'`)
- Required labels are all treated as `rootSystem.type` (decided 2026-10-02): `rootSystem.type`, `watering.frequency`, `light.type`, `pruning[].type` and `pruning[].intensity` are trimmed and never blank, in the Zod schema (create and `PATCH`), in `PlantKnowledge`/`RootSystem` (`400`) and in the contract (`RequiredShortText`).
- `resources[].type` is a closed enum (decided 2026-10-11, Iteration 19b review): `image` | `article` | `video`, exact lowercase values (`PLANT_RESOURCE_TYPES`). Any other value (`Image`, `link`, a blank) → `400` at `knowledge.resources.<i>.type`, in the Zod schema (create and `PATCH`) and in the contract (`PlantResourceType`); like the other enums, the domain relies on the type and no longer trims it. Before, it was an open required label, so `Image` was stored but never counted as the plant's picture.
- `ecology`:
  - `strategicBenefits`: string[] (list of ecological advantages like "attracts pollinators")
  - An `ecology` left without fields (e.g. after `strategicBenefits: null`) is removed, not stored as `{}` (decided 2026-10-02).
- `resources`: PlantResource[] (rich media and article attachments):
  ```ts
  type PlantResource = {
    type: 'image' | 'video' | 'article';
    url: string;
    title?: string;
    source?: string;
    tags?: string[];
  };
  ```
- `notes`: string[] (general agronomic notes)

#### Primary image `[CURRENT STATE (Done in [Iteration 19b](../../roadmap.md#iteration-19b-expose-primary-plant-image-as-a-first-level-field))]`

Every plant has a picture (product decision, 2026-10-10): `resources` holds at least one entry of type `image`. The picture a client shows is the **first `resources` entry of type `image` in stored order**. Reordering resources changes it; there is no `primary` flag (a flag would be a separate write-side change to the knowledge contract).

The plant read exposes it as a derived, read-only `image` field: `{ url, title?, source? }` copied from that resource (optional keys absent, never `null`); it is never `null`. Nothing is stored: `image` is not part of `PlantPrimitives` or the Mongo document. The selection lives in the domain as `PlantKnowledge.primaryImage()` (`null` when a knowledge value has no image), and the `Plant` aggregate requires it: its constructor and `updateKnowledge` reject knowledge without an image resource with `400` at `knowledge.resources`, and `Plant.primaryImage()` feeds the create and `PATCH` responses; the read path computes the same rule in the MongoDB projection (persistence.md §5.8.8) and adds `image` to `PlantReadView`; a stored plant that breaks the rule is copied as `image: null` and rejected by the response check (`500`). Create requires `knowledge.resources` (Zod), and create and `PATCH` reject an `image` key as an unknown field (`400`).

A stored plant that breaks a domain rule (written outside the API: a manual insert, a seeder) fails to load as a `500` (a server fault), never as the rule's `400`, whatever request loads it (a delete, a crop placed next to it): `plantPersistenceMapper.fromMongoDocument` turns the domain exception into an internal error. The database does not enforce the rule (see the collection validator proposal in the roadmap).

#### 4.4.3 Media Storage & Upload Strategy (PlantResource) `[TARGET STATE]`

To prevent RAM saturation on the Node.js API and manage operational costs, binary file uploads (`multipart/form-data`) through the API are strictly prohibited. The system handles media attachments in two phases:

- **Phase 1 (Current State):** The `url` field inside `PlantResource` only accepts external links (e.g., Wikimedia Commons, YouTube, or external blogs). Admins "Bring Your Own URL". Only absolute `http(s)` URLs are accepted (decided 2026-10-02): other schemes such as `javascript:` or `data:` would become a stored XSS wherever the frontend renders the link.
- **Phase 2 `[TARGET STATE]`:** To support native file uploads securely, the system will implement **Presigned URLs via Google Cloud Storage (GCS)**. The frontend will request a temporary signed URL from the API, and upload the binary file directly to the GCP bucket, completely bypassing the Node.js backend.

Rules:

- Never contains embedded business logic.
- Pure reference layer only.

---

## 5. BEHAVIOR

### 5.1 Lifecycle control

Plant supports soft deletion:

```ts
markAsDeleted(user);
```

Rules:

- idempotent at domain level (an already deleted plant is a silent no-op, audit data untouched)
- sets status = DELETED
- sets deletedAt timestamp
- records the deleting user as `metadata.updatedBy`, with `metadata.updatedAt` equal to `deletedAt`
- at HTTP level `DELETE /plants/:id` requires `If-Match: "<version>"` (outdated → `412`, missing → `428`). A repeated `DELETE` returns `404` instead of `204` because the use case only loads active plants; it remains idempotent per RFC 9110 §9.2.2 because server state is identical
- `GET /plants` and `GET /plants/:id` show deleted plants only to admins and collaborators (`canSeeDeletedPlants`); for everyone else the listing adds `status: { eq: ACTIVE }` to the filter, which `PlantQueryMapper` translates to the `status` field (`findAll` does not apply `activeFilter()`)
- **Read path (Iteration 18)**: `GetPlant` and `ListPlants` depend on the read port `PlantReadRepository` (`application/queries/`), not on `PlantRepository`; they return `PlantReadView` (plain stored data) and never build a `Plant`. The visibility rule above is unchanged. Write use cases keep loading the aggregate (persistence.md §5.8.8)
- **Derived `image` (Iteration 19b)**: `PlantReadView` has `image`, computed from `knowledge.resources` by the read projection and shaped by the read mapper (§4.4.2, Primary image). It is the only plant read field not copied from a stored field
- **Derived `identity.genus`**: `identity.genus` is a read-only projection, the first word of `scientificName` capitalized (first letter upper, rest lower; stored scientific names are lower-case). It is never stored and never accepted on write. It is absent when no valid genus can be derived (e.g. a leading hybrid "×"). The same derivation (`shared/domain/utils/deriveGenus`, the rule of `TaxonomicScope.genus`) runs in both the read mapper and the write-response mapper, so a write response and a later read stay identical (parity test). The plant-relations context reuses it to resolve `appliesToPlantId` (plant-relation.md §8bis)

---

_(Note on Standardization Target State `[TARGET STATE (Pending [Iteration 21](../../roadmap.md#iteration-21-standardize-soft-deletion-on-plant-aggregate))]`: Standardizing the Plant lifecycle status to lowercase `status: 'active' | 'removed'` and `deletedAt` to match the global unified soft-deletion pattern across all aggregates is planned as a domain refactoring in [Iteration 21](../../roadmap.md#iteration-21-standardize-soft-deletion-on-plant-aggregate))._

---

### 5.2 Validation invariants

#### Status consistency

- ACTIVE → cannot have deletedAt
- DELETED → must have deletedAt

This is enforced in constructor.

---

### 5.3 Immutability principle

- props are deeply frozen
- domain state cannot be mutated externally
- only controlled mutations via explicit methods

---

### 5.4 Aggregate mutation methods (Iterations 7 & 8)

`Plant` exposes four explicit mutation methods, each receiving the acting user's username:

- `updateIdentity(changes, user)` — updates `name.primary`, `name.aliases`, `scientificName`, `family` through `PlantIdentity.update`; text fields trimmed, empty after trim → `InvalidArgumentException` (`400`); `scientificName`/`family` cannot be `null`; aliases trimmed with empty entries dropped, `aliases: null` removes them; ranges must be objects, aliases must be strings
- `updateTraits(changes, user)` — updates trait fields
- `updatePhenology(changes, user)` — updates phenology fields through `PlantPhenology.update`; `null` removes `sowing.methods.starter`, `flowering.pollination`, `flowering.pollination.agents` and `harvest.description`. Pollination agents alone keep the stored types; on a plant without pollination they are rejected (`pollination.types` is required). `pollination.types` replaces the stored list; the agents are kept while an `insect`, `bird` or `bat` type remains and dropped otherwise. Repeated types or agents without an animal type → `400`. A blank `harvest.description` → `400`
- `updateKnowledge(changes, user)` — updates knowledge fields; `rootSystem` cannot be cleared with `null` (`rootSystem: null` → `400`). Object sections (`soil`, `rootSystem`, `watering`, `light`, propagation methods) merge key by key and ranges merge by bound. A section or range created from scratch must carry its required fields (both range bounds, `watering.frequency`, `light.hoursMin` and `light.type`); no default values are filled in. The root system always exists, so an update only merges into it. `propagation` and `ecology` without any field to apply (e.g. `{}`) keep the current value, so they neither create an empty section nor bump `version`. `null` removes `watering`, `watering.conditions`, `light.preference`, `pruning`, `ecology`, `ecology.strategicBenefits`, `notes`, one propagation method (`methods.<name>: null`) or its `seasons`, `estimatedTimeWeeks` and `bestPractices`; `soil`, `rootSystem`, `light`, `propagation` and their required fields reject `null` (`400`); `resources: null`, or a `resources` list without an `image` entry, is rejected by the image rule (`400` at `knowledge.resources`)

**PATCH semantics (decided 2026-10-02):** JSON Merge Patch (RFC 7396): an absent field is kept, `null` removes an optional field, and required fields reject `null`. Only the clearable fields are `nullable` in the Zod schema and in the OpenAPI `UpdatePlant`/`UpdatePlantKnowledge`; the removal reaches Mongo as a `$unset` through the repository diff. An empty body `{}` is a valid patch that changes nothing (decided 2026-10-02, as for Families): `If-Match` is still checked, so an outdated version answers `412`, and the version is not bumped; a missing body answers `400` at `body`.

All methods: throw `DomainConflictException` on a soft-deleted plant; validate before mutating (atomic); `identity.scientificName` is never `null`; refresh `updatedAt`/`updatedBy` only when their own section really changed (domain-core.md Sec. 5.2), so in a request touching several sections the last real change sets the audit data. `UpdatePlant` returns the in-memory plant after `syncVersion` (1 read + 1 write, plus the family `exists` check when `identity.family` is sent and differs from the current one).

---

### 5.4 Social Interactions Invariant `[TARGET STATE (Pending [Iteration 34](../../roadmap.md#iteration-34-project-social-interaction-counters-on-plant))]`

- Social interactions (Likes and Dislikes) MUST NOT be stored as arrays of user IDs inside the Plant aggregate root or document.
- To prevent write contention, lock bottlenecks under high concurrency, and document size bloat (MongoDB 16MB limit), interactions must be persisted in a separate, dedicated collection (e.g. `plant_social_interactions`).
- They are projected into the `Plant` aggregate strictly as read-only numeric counters (`likesCount`, `dislikesCount`) desensitized from individual user IDs.

---

## 6. DOMAIN RULES

### 6.1 Allowed dependencies

Plant MAY depend on:

- Value Objects (Range, MonthSet, Metadata)
- Sub-aggregates (PlantSowing)
- Knowledge references

---

### 6.2 Forbidden dependencies

Plant MUST NOT depend on:

- API layer
- persistence layer
- spatial logic
- event system
- validation middleware

---

## 7. RELATIONSHIP MODEL

### 7.1 Plant → PlantInstance

- Plant defines blueprint
- PlantInstance is runtime instantiation

No bidirectional coupling.

---

### 7.2 Plant → Knowledge System

- Plant references knowledge IDs
- Knowledge system remains external

---

### 7.3 Plant → Spatial System

- Plant defines spacingCm (advisory)
- Spatial system enforces actual placement

---

### 7.4 Plant → Events (indirect future link)

- Plant does not consume events
- Events may reference Plant metadata

---

### 7.5 Plant → Anomalies (susceptibility)

A plant declares the pests, diseases and disorders that affect it in `anomalies`: a list of anomaly slugs ([knowledge.md](./knowledge.md)). The link is one-directional: the anomaly keeps no list of plants.

Write rules (checked in the plant create and update on 2026-11-30):

1. **Shape**: a list of at most 200 slugs, each kebab-case and 1 to 120 characters long. A `PATCH` that sends the list replaces it whole; `null` clears it; leaving it out keeps it.
2. **Normalisation**: entries are trimmed, blanks are dropped and repeats are removed without regard to case, keeping the first occurrence and the order sent. An empty list is stored as no field.
3. **Reference check**: every slug must name an **active** anomaly at the moment of the write; one unknown or retired slug rejects the whole write (`400`). The check runs before the write but outside it, as for `confusedWith` on anomalies.
4. **Only when sent**: a `PATCH` that does not send `anomalies` does not check them, so a plant keeps working if one of its slugs names a sheet retired later.
5. **Retirement is refused while named**: retiring an anomaly is refused (`409`) while at least one active plant names it; the message gives how many and points to the filter of rule 6. Soft-deleted plants neither block the retirement nor change. The check runs after the anomaly is found (`404`) and after `If-Match` (`412`/`428`), and writes nothing when it refuses.
6. **Reverse query**: plants can be filtered by anomaly with `filter[anomaly][eq|in]` on `GET /api/v1/plants` (one slug, or 1 to 200 slugs as every list filter, each plant once), with every other list rule. The anomaly catalog is not checked: the slug is matched as plants store it, so a slug no plant names gives an empty page and a plant still naming a retired anomaly is listed.

**Accepted concurrency limit**: a plant write that adds a slug and the retirement of that anomaly at the same instant can both pass. The plant keeps working under rule 4 and the filter of rule 6 finds it. Delivered in [Iteration 84q](../../roadmap.md#iteration-84q-keep-plant-anomaly-links-consistent-and-list-plants-by-anomaly).

`[CURRENT STATE (Done in [Iteration 84n](../../roadmap.md#iteration-84n-curate-which-anomalies-affect-each-catalog-plant))]`: in the local catalog, the 122 plants of the curated cohort hold a list backed by a reliable source per link: the crops with a thermal profile and the hosts of the sheets that carry an emergence window or a weather model (favourable conditions then, a risk season since Iteration 84aa), plus the onion fly and the cabbage white. Three cohort plants stay without a list (mastuerzo and lágrimas de la virgen, with no crop sheet; mijo común, with no source naming any sheet), and the other ~1,760 plants of the catalog have none yet. The sources and passages behind each link live only in the local curation log of the round, not in the repository. Dev and production take the lists from a dump of the local database.

---

## 8. SERIALIZATION CONTRACT

Plant is not self-serializable.

All transformations must go through:

- PlantMapper
- DTO layer
- Repository mapping layer

---

## 9. MAPPING STRATEGY

### 9.1 PlantMapper responsibilities

- Plant ↔ PlantPrimitives
- DTO → Plant
- Patch → Partial PlantPrimitives
- Knowledge mapping delegation

---

### 9.2 Critical rule

Mapper is the **only place where structural translation is allowed**

Plant must remain pure.

---

## 10. QUERY SUPPORT

Plant collection query operations support the global Query System.

---

### 10.1 Find all Plants

Operations for retrieving all plants support unified search criteria.

_Note: For the exact HTTP verbs, status codes, and routing parameters exposing these rules, see **api-layer.md**._

Supports:

- filtering (Query DSL)
- sorting
- pagination
- include (future)

---

### 10.2 Query behavior rules

- filters MUST follow validated Query DSL
- invalid filters are rejected in Validation layer
- Plant domain MUST NOT interpret query semantics
- query execution is handled in Application + Persistence layers

---

### 10.3 Allowed filter fields

Filterable Plant fields include:

- identity.aliases
- identity.family
- traits.lifecycle
- traits.spacingCm
- traits.ecological.edible (`filter[edible][eq]=true|false`)
- traits.ecological.toxic (`filter[toxic][eq]=true|false`)
- phenology.sowing.months
- phenology.sowing.methods
- knowledge.soil.ph
- knowledge.soil.availableDepthCm
- knowledge.light.hoursMin
- knowledge.light.type
- knowledge.ecology.strategicBenefits
- knowledge.rootSystem.type
- anomalies (`filter[anomaly][eq]=<slug>` or `filter[anomaly][in]=<slug>,<slug>`; served by the multikey index `plants_anomalies_idx`, see §7.5)

(Exact enforcement delegated to validation layer)

`edible` and `toxic` match the exact value: `filter[toxic][eq]=false` only returns plants marked as not toxic, never plants without data, so a "safe" listing never includes an unknown plant.

---

### 10.4 Listing by ids `[CURRENT STATE (Done in [Iteration 84u](../../roadmap.md#iteration-84u-batch-catalogue-reads-for-the-location-layout))]`

`filter[id][eq]=<id>` (one plant) or `filter[id][in]=<id>,<id>,…` (1–100 ids, counted as sent; more than 100 → `400` naming `filter.id.in`; `eq` and `in` together → `400`) lists the plants among the ids that the caller may see, so a location layout paints its catalogue entries with one read:

- **Visibility**: anonymous callers and plain users get the active plants; roles that see deleted plants also get the deleted ones. Unknown or hidden ids are omitted, never an error; when none is visible the page is empty (`totalItems: 0`).
- **Combination**: the ids combine with every other filter, `fields[plants]`, `include=family`, `sort` and `pagination`. With `filter[bookmarked][eq]=true` the result is the requested plants that are bookmarked; with `false`, the requested plants that are not.
- **Normalization and cache**: the application layer normalizes the list once (lower case → duplicates removed → sorted; `eq` becomes a list of one), so the public listing shares one response-cache entry for the same set of plants in any order, letter case or repetition. Bookmark-scoped and privileged reads bypass the cache, as before.

### 10.5 Listing order `[CURRENT STATE (Done in [Iteration 84u](../../roadmap.md#iteration-84u-batch-catalogue-reads-for-the-location-layout))]`

Without `sort` the listing is ordered by id ascending; `sort[name]` and `sort[scientificName]` end with id ascending. Equal names therefore never move between pages, and pages fetched in parallel never repeat or skip a plant. `id` is the tie-break only, not a public sort key.

---

## 11. CURRENT ARCHITECTURAL OBSERVATIONS

### 11.1 Strengths

- strong value object usage
- clear separation of phenology and knowledge subdomains
- good immutability via deepFreeze
- explicit validation rules
- proper aggregate boundary usage

---

### 11.2 Emerging risks

#### 1. Plant is becoming "semantic hub"

It contains:

- biology
- partial lifecycle
- knowledge reference
- deletion lifecycle
- validation rules

risk: gradual expansion into god-aggregate

---

#### 2. Phenology is well-designed but heavy

PlantSowing is already:

- mini-aggregate inside aggregate
- full validation + serialization + factory

acceptable, but must remain isolated

---

#### 3. Knowledge coupling is still loose

- PlantKnowledge is embedded and required, with a complete root system ([Iteration 12](../../roadmap.md#iteration-12-migrate-plants-endpoints-to-zod))
- risk of hidden coupling increasing over time

---

## 12. ANTI-PATTERNS

Forbidden in Plant:

- spatial logic
- event handling
- persistence awareness
- DTO awareness
- business workflows
- cross-aggregate mutation
- query parsing logic

---

## 13. EVOLUTION PATH

### 13.1 Likely future stabilizations

- PlantLifecycle may become full state machine module
- Phenology encapsulates thermal growth modeling (`phenology.thermal` in [Iteration 84d](../../roadmap.md#iteration-84d-optional-thermal-phenology-block-on-plant-aggregate)), providing $T_{base}$, $T_{cutoff}$, and milestones with citable literature sources
- Phenology may split further (GrowthModel module) if dynamic photoperiod or vernalization curves are added
- Knowledge may become external query system only

---

### 13.2 Potential refactor trigger

If Plant grows beyond:

- identity + traits + phenology + references

→ it should be split into:

- PlantIdentity (done 2026-10-02)
- PlantBiology
- PlantPhenology (done 2026-10-02)

(`PlantBiology` NOT yet needed)

---

## 14. FINAL STATEMENT

Plant is currently:

> a **well-structured biological definition aggregate with controlled internal submodels**

It is stable, but near the upper limit of acceptable complexity for a single aggregate root.
