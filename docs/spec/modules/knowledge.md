# MODULE: KNOWLEDGE SYSTEM

version: 1.4.1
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
- `emergence`: emergence model of the flights of the season (optional, only valid on pests) (Iterations 84g and 84y)
  - `baseTemperature`: number (°C lower developmental threshold)
  - `upperCutoff`: optional number (°C upper developmental threshold, above the base)
  - `countFrom`: `{ month, day }` (calendar day the source counts degree days from, for the northern hemisphere; six months later in the southern hemisphere)
  - `flights`: `{ thresholds: { point: 'start' | 'peak' | 'end', degreeDays: number, approximate?: boolean, description?: string }[] }[]` (1 to 5 flights in season order, every one counted from `countFrom`; each flight's `start` is greater than the previous flight's `start`, and flights may otherwise overlap; within a flight `start` is required, the points come in that order and degree days increase strictly; the last flight must have an `end` on every write, so that the season closes)
  - `sources`: optional string[] (traceable citations; trimmed, no citation repeated ignoring case)
- `riskSeason`: months and weather in which the anomaly is possible (optional, only valid on diseases and pests) (Iteration 84aa)
  - `months`: integer[] (1 to 12 distinct months, each 1..12, for the northern hemisphere; stored in ascending order, so a season that wraps the year end, such as October to April, is `[1, 2, 3, 4, 10, 11, 12]`)
  - `meanTemperature`: `{ min?, max? }` (°C band of the daily mean, bounds included; it holds a minimum, a maximum or both (at least one), each −5..50, the minimum below the maximum when both are held; a bound left out is open, so `{ min: 12.8 }` holds every day of a mean of at least 12.8 °C) (open bounds since Iteration 84ac)
  - `approximate`: optional, stored only as `true`; `sources`: optional string[] (traceable citations; trimmed, no citation repeated ignoring case)
- `infectionCriteria`: a published rule for infection periods (optional, only valid on diseases that hold a `riskSeason`) (Iteration 84aa)
  - `minimumTemperature`: optional number (°C, −5..50; the daily minimum must be at least this)
  - `meanTemperature`: optional `{ min?, max? }` (°C band of the daily mean, as for the season, one bound allowed); at least one of `minimumTemperature` or `meanTemperature`
  - `humidHours`: optional integer 1..24 (hours of the local day with relative humidity of at least 90 % the day needs; see [weather.md](weather.md)); at least one of `humidHours` or `minimumPrecipitation` (optional since Iteration 84ac)
  - `minimumPrecipitation`: optional number (mm, above 0 and at most 100; the day's total must be at least this)
  - `consecutiveDays`: integer 1..3 (qualifying days in a row needed)
  - `approximate`: optional, stored only as `true`; `sources`: optional string[] (as for the season)
  - Example, the Hutton criteria for `mildiu`: `{ minimumTemperature: 10, humidHours: 6, consecutiveDays: 2 }`.
  - Example, the "three tens" rule for `mildiu-de-la-vid` (a rule on rain alone, no humid hours): `{ meanTemperature: { min: 10 }, minimumPrecipitation: 10, consecutiveDays: 1, approximate: true }`.
- `status`: `active` | `deleted` (soft deletion)
- `deletedAt`: Date (optional ISO timestamp)
- `version`: integer (optimistic concurrency version, integer >= 0)
- `metadata`: Metadata (`createdAt`, `updatedAt`, `createdBy`, `updatedBy`)

#### Rules

- can affect multiple plants; a plant may declare its susceptibility via `Plant.anomalies = string[]` (array of anomaly slugs). Only the curated cohort of [Iteration 84n](../../roadmap.md#iteration-84n-curate-which-anomalies-affect-each-catalog-plant) holds a list today (122 plants in the local catalog); most of the catalog has none yet. Write rules: [plant.md §7.5](./plant.md#75-plant--anomalies-susceptibility)
- retiring an anomaly is refused (`409`) while at least one active plant names it, checked after the anomaly is found (`404`) and after `If-Match` (`412`/`428`); the message gives how many plants and points to `GET /api/v1/plants?filter[anomaly][eq]=<slug>` to list them. Soft-deleted plants neither block it nor change
- reminders that name the anomaly (`anomalySlug` on a treatment) never block its retirement and keep the slug, so `GET /api/v1/reminders?filter[anomaly][eq]=<slug>` still finds them ([reminders.md §3.7](./reminders.md#37-final-shape-origin-anomaly-cause-deferral-and-system-resolution))
- "which plants does this anomaly affect" is the plant query `GET /api/v1/plants?filter[anomaly][eq|in]=<slug>`; the link stays one-directional, so the anomaly read holds no list or count of plants
- symptoms and guidance lists are descriptive arrays of plain text
- no behavioral domain logic outside invariants
- `SupportResource` is a single shared Agro concept (`src/Contexts/Agro/shared/domain/supportResource/`), reused across Plants, Anomalies, and GardenInputs
- `confusedWith` is **declarative and one-directional**: recording `A.confusedWith = [B]` writes nothing on `B`; no symmetry is enforced and no back-reference is kept
- every `confusedWith` slug must name an existing (ACTIVE) anomaly at write time (non-transactional pre-check); a pointer that dangles later (target retired) never breaks the read of the referring entry
- `remedies` links an anomaly to the garden inputs that treat it. The list order is the priority order and is kept as sent. `purposes` is a set: a repeated purpose is refused, it is always returned as `preventive, curative`, and an empty list is stored as no key. The same input twice is refused (`400`), not deduplicated as `confusedWith` is, because two entries could carry different purposes. Every input must be an active garden input at write time (non-transactional pre-check, `400`); an input retired later keeps its link stored, is returned as its plain slug when embedded, and never breaks the read. `PATCH` replaces the whole list; `null` clears it. `[]` and `null` are never stored. A link's `resources` cite the sources that back that link, what they say about the input against this anomaly; a source about the input itself, wherever it is used, belongs to the garden input's `resources` instead: the shared `SupportResource` shape, normalised like the anomaly's `resources`, an empty list stored as absent, a malformed resource refused at `remedies.<n>.resources`.
- `remedies` and `treatment` are different things: `treatment` is free text for any guidance, `remedies` points to catalog entries a client can open (`include=remedies`) or search by (`filter[remedy]`).
- The links of the existing catalog are curated in the local catalog (Iteration 41b) through `PATCH /api/v1/anomalies/{idOrSlug}`, with the version precondition and the usual audit. Dev and production take the public catalog from a dump of the local database.
- `emergence` follows JSON Merge Patch: omitted keys are preserved, `null` removes the model, `upperCutoff` or `sources`; `countFrom` and `flights` are replaced whole; a new model needs `baseTemperature`, `countFrom` and `flights`; the resulting model is checked whole, so a request that keeps a last flight without an `end` is refused at `emergence.flights.<last>.thresholds` (a stored model without that `end`, kept from before Iteration 84y, still reads, and its anomaly's other fields stay editable). Errors name the field at fault: `emergence.flights` for none or more than 5 flights, `emergence.flights.<f>.thresholds.0.degreeDays` for a start not after the previous flight's start, `emergence.flights.<f>.thresholds.<t>.<field>` for the rules inside a flight; the former `thresholds` key is refused as unknown. Base and cut-off follow the bounds of plant thermal profiles (−5..35 °C; cut-off above the base, not above 50 °C), and the count-from day must exist every year. MongoDB omits absent keys and never stores `null` or `[]`; `approximate: false` is stored as absent. Every anomaly read returns the model, also as a sparse field, and a sheet without one reads as before.
- `emergence` is accepted only on pests. It is a domain rule on the anomaly that results from the request, not a request-schema check, because a `PATCH` that sends only the model carries no category: a model sent to a disease or disorder is refused at `emergence`, and a category change that would leave a model is refused at `category` unless the same request sends `emergence: null` (`400`).
- The models of the first cohort (carrot fly, cabbage root fly and codling moth; onion fly and cabbage white are pending) are curated the same way, through the same `PATCH`. The same round created three pest sheets: `mosca-de-la-col`, `mosca-de-la-cebolla` and `carpocapsa`. The location outlook that reads the models is described in [location.md](location.md).
- `riskSeason` and `infectionCriteria` follow the same JSON Merge Patch and storage rules: omitted keys are preserved; `null` removes a block or an optional key (`approximate` and `sources`; for the criteria also `minimumTemperature`, `meanTemperature`, `humidHours` and `minimumPrecipitation`); `months` and the bands are replaced whole, so a bound left out of a new band is removed; the required keys of a stored block (`months` and `meanTemperature` of the season, `consecutiveDays` of the criteria) cannot be `null`; a new block needs all its required keys (for the criteria, `consecutiveDays` only); `approximate: false` and `sources: []` are stored as absent; each resulting block is checked whole. Errors name the field at fault: `riskSeason.months` for none or more than 12 months, `riskSeason.months.<i>` for a month out of range or repeated, `riskSeason.meanTemperature.min` / `.max` for a bound out of range, `null` or not above the minimum, `riskSeason.meanTemperature` / `infectionCriteria.meanTemperature` for a band with no bound, `infectionCriteria.<field>` for a requirement out of bounds, and `infectionCriteria` for criteria with no temperature requirement or no moisture requirement (neither `humidHours` nor `minimumPrecipitation`). Every anomaly read returns both blocks, also as sparse fields (`fields[anomalies]=riskSeason,infectionCriteria`), and a sheet without them reads as before. The former `favourableConditions` key is refused as unknown (the stored blocks were removed by the migration of Iteration 84aa, their ranges not copied).
- The category rules are domain rules on the anomaly that results from the request, as for `emergence`: a season sent to a disorder is refused at `riskSeason`; criteria sent to a pest or a disorder are refused at `infectionCriteria`; a category change that would leave a block the new category cannot hold is refused at `category` unless the same request removes that block (`400`). Criteria need a season: criteria on a sheet left without one are refused at `infectionCriteria`, or at `riskSeason` when the request is the one that removes the season. A pest can hold both an emergence model and a risk season.
- The seasons and criteria are curated in the local catalog through the same `PATCH`, from any reliable source with each figure quoted: official plant-health guides (such as the MAPA integrated pest management guides), university extension services and peer-reviewed studies. Months come only from a source that states them; a sheet without a sourced calendar holds every month, and the site's temperature decides. Criteria are recorded only for rules published in the archived measures (daily minimum and mean temperature, hours of relative humidity of at least 90 %, daily rain); a rule published in leaf-wetness hours or hourly temperatures gives a season only. The location outlook that reads them is described in [location.md](location.md).
- **One organism per sheet with a weather model** ([Iteration 84p](../../roadmap.md#iteration-84p-split-grouped-disease-sheets-by-organism)): a disease sheet that holds a risk season names one organism, or two that share hosts and weather, so a crop linked to it is never judged with another organism's weather. The former grouped sheets keep their slugs, narrowed to the organism their weather model describes: `mildiu` ("Mildiu de la patata y el tomate", _Phytophthora infestans_), `oidio` ("Oídio de las cucurbitáceas", _Podosphaera xanthii_ and _Golovinomyces cichoracearum_), `alternaria` ("Alternariosis del tomate y la patata", _Alternaria solani_) and `septoriosis` ("Septoriosis del tomate", _Septoria lycopersici_); since [Iteration 84ac](../../roadmap.md#iteration-84ac-optional-humid-hours-and-open-temperature-bands) also `roya` ("Roya del haba", _Uromyces viciae-fabae_), `antracnosis` ("Antracnosis de la fresa y el pimiento", _Colletotrichum acutatum_) and `phytophthora` ("Podredumbre del cuello del tomate y la berenjena", _Phytophthora nicotianae_). The other organisms have their own sheets, created through the anomaly create: `mildiu-de-la-lechuga`, `mildiu-de-la-vid`, `mildiu-de-las-cucurbitaceas`, `oidiopsis`, `oidio-de-la-vid`, `oidio-de-la-lechuga`, `alternariosis-de-las-cruciferas`, `alternariosis-de-la-zanahoria`, `septoriosis-del-apio` and `septoriosis-de-la-lechuga`; since Iteration 84ac `roya-de-la-judia`, `roya-del-garbanzo`, `roya-parda-del-trigo`, `roya-amarilla-del-trigo`, `roya-de-la-cebada`, `roya-del-maiz`, `roya-del-ajo`, `roya-de-la-remolacha`, `roya-del-cacahuete`, `antracnosis-de-la-judia`, `antracnosis-de-las-cucurbitaceas`, `tristeza-del-pimiento`, `mal-del-cuello-de-los-frutales`, `podredumbre-de-la-corona-de-la-fresa`, `podredumbre-de-raiz-del-frambueso` and `tinta-del-nogal` (the others wait for a source; a crop whose organism no source names loses the link instead of keeping a sheet that does not describe it). The Phytophthora root and crown rots hold no weather model: they come from the soil. The disease sheets still grouped (`virosis`, `fumagina`, `fusarium`, `verticilium`, `moniliosis`) hold no weather model; each is split the same way before any round gives it one. `pulgones` stays grouped: the common garden aphids share hosts and weather.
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

No embedded knowledge objects are stored. `plant.anomalies` is optional and is curated plant by plant ([Iteration 84n](../../roadmap.md#iteration-84n-curate-which-anomalies-affect-each-catalog-plant): 122 plants of the local catalog); its write rules are in [plant.md §7.5](./plant.md#75-plant--anomalies-susceptibility). Anomalies counts the active plants naming a slug, to refuse a retirement, through its own port `AffectedPlantsReader`, implemented by the Plants read repository; nothing in Plants imports Anomalies for it. The reverse query is `GET /api/v1/plants?filter[anomaly][eq|in]=<slug>`, served by the `plants_anomalies_idx` index. The location's anomaly outlook (Iteration 84i) matches a crop to an anomaly by its plant's stored list and the anomaly's slug, whatever the plant's status, through the PlantInstances port `PlantAnomalyListReader`, also implemented by the Plants read repository; a crop whose plant declares no list is reported apart, as not curated ([location.md §3.1](./location.md#31-anomaly-outlook-iterations-84g-84h-84i-and-84y)).

### 5.1b Anomaly → GardenInput

`Anomaly.remedies[].input` names a `GardenInput` by slug. The dependency goes one way: Anomalies reads garden inputs through its own port, `RemedySummaryReader`, implemented by the GardenInputs read repository, and nothing in GardenInputs imports Anomalies. The location's anomaly outlook resolves each entry's remedy links through the same port against active garden inputs only, preventive links first; its urgency rule is stated once, in [location.md §3.1](./location.md#31-anomaly-outlook-iterations-84g-84h-84i-and-84y). A garden input holds no back-reference; "which anomalies does this input treat" is the query `GET /api/v1/anomalies?filter[remedy][eq]=<slug>`, served by the `anomalies_remedies_input` index.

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
- Curated remedy links for the anomaly catalog, including 18 garden inputs admitted in EU organic production that the anomaly texts named and the catalog lacked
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
