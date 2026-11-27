# MODULE: KNOWLEDGE SYSTEM

version: 1.4.0
source-spec: v1.4.0
status: stable

---

## 1. PURPOSE

The Knowledge System represents the ecological and agronomic intelligence layer of MiBancal.

It is responsible for modeling agricultural relationships, external biological agents, taxonomic datasets, and environmental interactions that influence plants.

It is intentionally **decoupled from core domain entities** (Plant, Bed, PlantInstance).

---

## 2. CORE PRINCIPLE

Knowledge is a **shared ecological dataset**, not ownership data.

Rules:

- NOT part of Plant aggregate
- NOT part of Bed aggregate
- referenced via IDs only
- globally consistent across the system
- extensible without affecting domain invariants

---

## 3. KNOWLEDGE ENTITIES

### 3.1 Anomaly

Unifies pests, diseases (pathogens), and physiological disorders into a single diagnostic concept.

#### Fields

- `id`: UUID (UUIDv7 `AnomalyId` value object)
- `slug`: string (kebab-case unique identifier, immutable after creation)
- `name`: string (common name)
- `scientificName`: string (optional latin taxonomy name)
- `category`: `pest` | `disease` | `physiological_disorder`
- `description`: string (optional overview text)
- `symptoms`: string[] (optional diagnostic visible signs)
- `damage`: string[] (optional agronomic crop damage)
- `causes`: string[] (optional biological or abiotic origins)
- `affectedCrops`: string[] (optional list of affected plants/crops)
- `prevention`: string[] (optional cultural and physical preventive actions)
- `treatment`: string[] (optional free-text curative guidance; catalog remedies are linked in `remedies`)
- `naturalEnemies`: string[] (optional beneficial biological control agents)
- `resources`: SupportResource[] (optional support materials: image, article, video, each with absolute http/https url and optional title, source, tags; no mandatory image)
- `confusedWith`: string[] (optional differential-diagnosis pointers to look-alike anomaly slugs; validated active at write time, absent-safe on retirement)
- `remedies`: `{ input: string, purposes?: ('preventive' | 'curative')[], resources?: SupportResource[] }[]` (optional links to catalog garden inputs by slug, in priority order; see the rules below)
- `phenology`: PestPhenology (optional degree-day development model, only valid when `category === 'pest'`) `[TARGET STATE (Pending [Iteration 84g](../../roadmap.md#iteration-84g-proposal-degree-day-phenological-model-for-pests--entomological-curation))]`
  - `baseTemperature`: number (°C lower developmental threshold)
  - `upperCutoff`: optional number (°C upper developmental threshold)
  - `biofix`: `{ type: 'calendar_date' | 'accumulated_thermal_threshold', rule: string }`
  - `stages`: `{ stage: 'biofix' | 'egg_hatch' | 'larval_emergence' | 'adult_flight' | 'peak_generation', cumulativeGdd: number, riskLevel: 'low' | 'moderate' | 'high' | 'critical', description: string }[]`
  - `sources`: string[] (traceable bibliographic citations, e.g. UC Davis IPM)
- `infectionModel`: DiseaseInfectionModel (optional microclimatic infection conditions, only valid when `category === 'disease'`) `[TARGET STATE (Pending [Iteration 84h](../../roadmap.md#iteration-84h-proposal-infection-conditions-model-for-plant-pathogens--epidemiological-curation))]`
  - `temperature`: `{ min: number, max: number, optimalMin?: number, optimalMax?: number }` (°C infection range)
  - `moisture`: `{ minHoursHighHumidity?: number, relativeHumidityThreshold?: number, minPrecipitationMm?: number, leafWetnessProbabilityThreshold?: number }`
  - `favorableConsecutiveDays`: optional integer (e.g. 2 days required for sporulation / outbreak)
  - `sources`: string[] (traceable epidemiological citations)
- `status`: `active` | `deleted` (soft deletion)
- `deletedAt`: Date (optional ISO timestamp)
- `version`: integer (optimistic concurrency version, integer >= 0)
- `metadata`: Metadata (`createdAt`, `updatedAt`, `createdBy`, `updatedBy`)

#### Rules

- can affect multiple plants; plants declare susceptibility via `Plant.anomalies = string[]` (array of anomaly slugs)
- symptoms and guidance lists are descriptive arrays of plain text
- no behavioral domain logic outside invariants
- `SupportResource` is a single shared Agro concept (`src/Contexts/Agro/shared/domain/supportResource/`), reused across Plants, Anomalies, and GardenInputs
- `confusedWith` is **declarative and one-directional**: recording `A.confusedWith = [B]` writes nothing on `B`; no symmetry is enforced and no back-reference is kept
- every `confusedWith` slug must name an existing (ACTIVE) anomaly at write time (non-transactional pre-check); a pointer that dangles later (target retired) never breaks the read of the referring entry
- `remedies` links an anomaly to the garden inputs that treat it. The list order is the priority order and is kept as sent. `purposes` is a set: a repeated purpose is refused, it is always returned as `preventive, curative`, and an empty list is stored as no key. The same input twice is refused (`400`), not deduplicated as `confusedWith` is, because two entries could carry different purposes. Every input must be an active garden input at write time (non-transactional pre-check, `400`); an input retired later keeps its link stored, is returned as its plain slug when embedded, and never breaks the read. `PATCH` replaces the whole list; `null` clears it. `[]` and `null` are never stored. A link's `resources` cite the sources that back that link, what they say about the input against this anomaly; a source about the input itself, wherever it is used, belongs to the garden input's `resources` instead: the shared `SupportResource` shape, normalised like the anomaly's `resources`, an empty list stored as absent, a malformed resource refused at `remedies.<n>.resources`.
- `remedies` and `treatment` are different things: `treatment` is free text for any guidance, `remedies` points to catalog entries a client can open (`include=remedies`) or search by (`filter[remedy]`).
- The links of the existing catalog are curated in the [anomaly remedies runbook](../../runbooks/anomaly-remedies/README.md) (Iteration 41b) and applied through `PATCH /api/v1/anomalies/{idOrSlug}`, with the version precondition and the usual audit.
- `phenology` and `infectionModel` follow JSON Merge Patch: omitted keys are preserved, `null` removes the block; MongoDB omits absent keys and never stores `null`. Zod rejects `phenology` on non-pest anomalies and `infectionModel` on non-disease anomalies (`400`).
- **Historical Leaf Wetness Gap Resolution**: In `infectionModel` evaluation, because Copernicus ERA5 lacks stored `leafWetness`, historical observation windows use the standardized empirical proxy: wet conditions occur when `relativeHumidity.mean >= 85%` OR `relativeHumidity.max >= 90%` OR `precipitationHours >= 4`. Forecast windows use direct provider `leafWetness.probabilityMean >= leafWetnessProbabilityThreshold`.
- public read access via `/api/v1/anomalies`, curator write access (`admin` | `collaborator`) guarded by `If-Match` OCC

---

### 3.2 GardenInput

Unifies organic remedies, ecological treatments, repellents, bio-stimulants, and organic/permacultural fertilizers (including Korean Natural Farming and JADAM preparations).

#### Fields

- `id`: UUID (UUIDv7 `GardenInputId` value object)
- `slug`: string (kebab-case unique identifier, immutable after creation)
- `name`: string (common commercial or folk preparation name)
- `description`: string (optional agronomic mode of action and background)
- `category`: `defense` | `fertilizer` | `biostimulant` | `soil_amendment`
- `actions`: array of enum strings (`fungicide`, `insecticide`, `repellent`, `nematicide`, `fertilizer`, `biostimulant`, `rooting`, `compost_activator`)
- `activeIngredients`: string[] (optional active biochemical compounds or botanical extracts)
- `nutrients`: string[] (optional nutrient contents, e.g. N, P, K, Ca, S, Si)
- `targets`: string[] (optional targeted pests, diseases, or soil deficiencies)
- `recipes`: Recipe[] (optional array of structured preparation and application formulas)
  - `name`: string (recipe title)
  - `description`: string (optional recipe summary)
  - `ingredients`: `{ item: string, quantity: string }[]` (required materials and ratios)
  - `instructions`: string[] (step-by-step preparation steps)
  - `brewTime`: string (optional maceration/fermentation duration)
  - `dosage`: `{ method: 'foliar'|'irrigation'|'soil'|'soaking'|'dusting'|'other', dilution: string, frequency: string }`
  - `storage`: `{ duration: string, conditions: string, spoilageSigns?: string }` (optional storage parameters)
  - `safetyNotes`: string[] (optional PPE, phytotoxicity warnings, or withholding periods)
- `resources`: SupportResource[] (optional support materials: article, video, image)
- `status`: `active` | `deleted` (soft deletion)
- `deletedAt`: Date (optional ISO timestamp)
- `version`: integer (optimistic concurrency version, integer >= 0)
- `metadata`: Metadata (`createdAt`, `updatedAt`, `createdBy`, `updatedBy`)

#### Rules

- completely decoupled from Plants and Anomalies: zero circular imports, references managed via stable slugs
- public read access via `/api/v1/garden-inputs` with canonical pagination, sorting, filtering, and sparse fieldsets
- polymorphic lookups (`GET /api/v1/garden-inputs/:idOrSlug`) with strong ETag and 304 validation
- curator write access (`admin` | `collaborator`) guarded by `If-Match` OCC and transactional persistence

#### 3.2.1 `[TARGET STATE (Pending [Iteration 42](../../roadmap.md#iteration-42-build-organic-dilution-calculator-service))]` Organic Dilution Calculator Service

- **Purpose:** A mobile-friendly utility to help farmers calculate precise input-to-water ratios in the field, preventing calculation mistakes that lead to under-dosing (ineffective treatment) or over-dosing (phytotoxicity/crop leaf burn).
- **Service Inputs:**
  - `sprayTankVolumeLiters`: number (the volume of the farmer's knapsack sprayer or irrigation tank, e.g., 15 L or 20 L).
  - `dilutionRatio`: string (retrieved from the target `GardenInput` or customized, parsed as `1:N`, e.g., `1:500` for JADAM Microorganism Solution - JMS).
- **Service Outputs:**
  - `inputVolumeMl`: number (the exact dosage of the organic input required, in milliliters).
  - `waterVolumeLiters`: number (the exact volume of water to mix, in liters).
- **Calculation Formulation:**
  - Given a dilution ratio of `1:N` where `N` is the dilution factor:
    $$\text{inputVolumeMl} = \frac{\text{sprayTankVolumeLiters} \times 1000}{N}$$
    $$\text{waterVolumeLiters} = \text{sprayTankVolumeLiters} - \left(\frac{\text{inputVolumeMl}}{1000}\right)$$
  - _Example:_ For a 15 L spray tank and a 1:500 dilution:
    - $\text{inputVolumeMl} = \frac{15 \times 1000}{500} = 30\text{ mL}$ of preparation.
    - $\text{waterVolumeLiters} = 15 - 0.03 = 14.97\text{ L}$ of water.

---

---

### 3.3 Plant Attributes

Represents ecological or functional properties of plants.

#### Categories

- benefits
- strategies

#### Examples

- attract_pollinators
- trap_crop
- nematode_control

---

### 3.6 Plant Relations Graph

All biological and ecological companion interactions between plant species are now defined and managed under their own dedicated specification:

> See **Module: Plant Relations (plant-relation.md)**

---

### 3.7 Family Taxonomy

All botanical classification units and taxonomical metadata are defined and managed under their own dedicated specification:

> See **Module: Family (family.md)**

---

## 4. SYSTEM BOUNDARIES

### 4.1 What Knowledge System DOES

- models ecological relationships (via Plant Relations integration)
- provides agronomic intelligence
- supports decision-making systems
- references taxonomic datasets (e.g. Family)
- feeds simulation layers

---

### 4.2 What Knowledge System DOES NOT DO

- does not enforce planting rules
- does not validate Plant aggregates
- does not manage persistence of core aggregates
- does not handle spatial placement
- does not execute events

---

## 5. INTEGRATION MODEL

### 5.1 Plant ↔ Knowledge

Plants reference knowledge by key, never by embedding it:

```ts
plant.anomalies → Anomaly.slug[]  // susceptibility
plant.identity.family → Family.id // taxonomy (embedded on read with include=family)
```

No embedded knowledge objects are stored.

### 5.1b Anomaly → GardenInput

`Anomaly.remedies[].input` names a `GardenInput` by slug. The dependency goes one way: Anomalies reads garden inputs through its own port, `RemedySummaryReader`, implemented by the GardenInputs read repository, and nothing in GardenInputs imports Anomalies. A garden input holds no back-reference; "which anomalies does this input treat" is the query `GET /api/v1/anomalies?filter[remedy][eq]=<slug>`, served by the `anomalies_remedies_input` index.

---

### 5.2 Events ↔ Knowledge

Events may reference:

- anomalies
- inputs
- family (optional contextual enrichment)

But NEVER embed logic from them.

---

### 5.3 Spatial System ↔ Knowledge

Indirect influence only:

- plant relations may affect recommended spacing
- family taxonomy may influence grouping heuristics (future)
- no direct enforcement

---

## 6. EXTENSIBILITY RULES

New knowledge types MUST:

- be independent modules
- NOT modify Plant aggregate
- NOT introduce circular dependencies

Allowed extensions:

- pollinators
- soil microbiome models
- climate interaction datasets
- expanded taxonomy layers

---

## 7. CURRENT STATUS

### Implemented

- Family taxonomy (integrated as a domain aggregate and fully operational)
- Anomaly and GardenInput aggregates, with their catalog endpoints
- Anomaly → GardenInput remedy links (`remedies`, `include=remedies`, `filter[remedy]`)
- Curated remedy links for the anomaly catalog (runbook dataset and apply script), including 16 garden inputs admitted in EU organic production that the anomaly texts named and the catalog lacked
- Plant attributes (basic concept)

### Pending

- full normalization of IDs across knowledge entities
- consistent schema enforcement
- separation from domain types currently leaking
- validation layer for knowledge integrity
- Organic Dilution Calculator Service implementation `[TARGET STATE (Pending [Iteration 42](../../roadmap.md#iteration-42-build-organic-dilution-calculator-service))]`

---

## 8. ANTI-PATTERNS

The following are forbidden:

- embedding knowledge inside Plant aggregate
- using knowledge for domain validation
- coupling knowledge with persistence schema
- enforcing spatial rules through knowledge graph
- duplicating knowledge inside events or beds
- turning Family into behavioral domain logic

---

## 9. FUTURE EVOLUTION

Planned extensions:

- recommendation engine
- ecological simulation system
- seasonal behavior modeling
- pest outbreak prediction
- AI-assisted planting planner
- expanded taxonomic hierarchy (genus, subfamily, etc.)

---

## 10. FINAL NOTE

The Knowledge System is the **intelligence layer of MiBancal**.

It must remain:

- independent
- extensible
- non-invasive to core domain logic

Family taxonomy and Plant Relations act as global reference datasets, but are implemented as their own independent Domain Aggregate Roots.
