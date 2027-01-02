# MODULE: MODULES MAP

version: 1.6.0
source-spec: v1.5.0
status: stable

---

## 1. PURPOSE

This document defines the global architecture map of MiBancal.

It describes how modules interact, their boundaries, and dependency direction.

It is the highest-level architectural contract of the system.

---

## 2. ARCHITECTURAL STYLE

MiBancal follows a **modular layered architecture with strict boundaries**:

- Domain modules are isolated
- Application layer orchestrates use cases
- Infrastructure implements persistence and external systems
- Knowledge system is external to core domain
- Spatial system is pure computation layer
- API is transport boundary
- OpenAPI is HTTP contract authority layer
- Query DSL Contract defines semantic query language
- Auth system isolates session, JWT and user profile settings from business domain

---

## 3. MODULES OVERVIEW

### 3.1 Domain Core

```sh
/modules/domain-core.md
```

- Plant aggregate
- Bed aggregate
- PlantInstance entity
- Value Objects
- invariants

Rules:

- no IO
- no persistence
- no external dependencies

---

### 3.2 Knowledge System

```sh
/modules/knowledge.md
```

- anomalies (unifying pests, pathogens, disorders)
- garden-inputs (organic remedies, nutrition)

Rules:

- global dataset
- no domain ownership
- referenced by ID only

---

### 3.3 Spatial System

```sh
/modules/spatial.md
```

- collision detection
- spacing validation
- placement rules
- spatial context evaluation

Rules:

- pure computation
- no persistence
- no domain mutation

---

### 3.4 Cultivation logs

```sh
/modules/cultivation-logs.md
```

- temporal record of agronomic actions
- watering, fertilization, pruning, etc.

Rules:

- append-only: an entry is recorded once and never edited through user endpoints; only the application changes one: a sowing follows the confirmation and the sowing day of its crops, and the name of an erased author is replaced. The owner of the garden deletes it, or the editor who recorded it, except an entry of a handover, which only the owner deletes
- every entry references a Bed; it references a PlantInstance only with scope `instance`, and several of that bed with scope `crops`
- no domain mutation

---

### 3.5 Persistence System

```sh
/modules/persistence.md
```

- repositories
- DTO mapping
- patch/diff system

Rules:

- domain is source of truth
- persistence is projection
- no business logic

---

### 3.6 API Layer

```sh
/modules/api-layer.md
```

- HTTP controllers
- routing
- middleware
- request/response shaping
- dependency injection (Awilix PROXY mode)

Rules:

- no domain logic
- no persistence logic
- no spatial logic
- delegates query parsing to Query System
- delegates query semantics to Query DSL Contract
- dependency resolution via proxy container (no manual binding)

---

### 3.7 Validation System

```sh
/modules/validation.md
```

- request validation
- DTO schema enforcement
- structured error formatting

Rules:

- no domain logic
- transport-only layer
- MUST align with OpenAPI contract
- MAY delegate query parsing validation to Query System

---

### 3.8 OpenAPI Contract

```sh
/modules/openapi.md
```

- external HTTP API specification
- request/response schema authority
- error contract definition
- actively used via Swagger UI

Rules:

- defines transport contract ONLY
- MUST NOT define query semantics (delegated to Query DSL Contract)
- implementation MUST follow spec
- contract drift is critical failure
- used by tests as validation source

---

### 3.9 Testing System

```sh
/modules/testing.md
```

- unit tests (domain, spatial)
- integration tests (application, persistence)
- e2e tests (API)
- contract tests (OpenAPI validation)
- query DSL tests
- shared utilities tests

Rules:

- no implementation coupling
- 80% minimum coverage
- Sonar quality gate required
- MUST validate OpenAPI contract compliance
- MUST validate Query DSL Contract compliance

---

### 3.10 Plant Instance System `[DELIVERED (spec 024, Iteration 20)]`

```sh
/modules/plant-instance.md
```

- runtime plant placement and lifecycle tracking
- spatial linkage inside Beds
- per-milestone thermal progress and harvest projection on read (`include=thermalProgress`, Iteration 84f)

Rules:

- depends on Plant and Bed
- reads site weather only through the `SiteWeatherReader` port of `Agro/shared/application/weather`, also used by the location anomaly outlook (Iteration 84g); the adapter `OutlookSiteWeatherReader` (`Agro/shared/infrastructure/weather`) is the only Agro file that imports the Weather context, and Weather never imports Agro
- the degree-day rule and the projector live in `Agro/shared/domain/degreeDays`, the site weather shape (`SiteWeather`, `DayWeather`, `SiteWeatherNeed`) in `Agro/shared/domain/siteWeather`, and the citation rule (`normaliseCitations`) in `Agro/shared/domain/citations`, shared with the anomaly blocks so no module depends on another (Iteration 84h moved the last two out of `degreeDays`)
- interacts with Spatial System
- managed as standalone aggregate with its own dedicated repository

---

### 3.11 Bed System

```sh
/modules/bed.md
```

- spatial container
- coordinate system anchor
- grid alignment anchor

Rules:

- no plant logic
- no event logic
- no knowledge logic
- **`[DELIVERED (spec 024, Iteration 20)]`** completely decoupled from individual plant aggregates (not responsible for saving or retrieving plant instances, crops stored in dedicated `plant_instances` collection)

---

### 3.12 Families System

```sh
/modules/family.md
```

- botanical taxonomy classification
- plant grouping system

Rules:

- read-only ecological dataset
- referenced by Plant domain only
- no lifecycle or behavioral logic
- no persistence-driven mutation rules

---

### 3.13 Query System

```sh
/modules/query.md
```

- `listQuerySchema` and its field helpers (Zod listing schemas)
- pagination bounds and defaults (`LIST_LIMITS`)
- HTTP → QueryOptions transformation
- value decoding by field type

Rules:

- **`[COMPLETED ([Iteration 4](../../roadmap.md#iteration-4-relocate-query-parser-to-api-layer))]`** Belongs to the API Delivery Mechanism (located in `src/apps/agroApi/query/`). ✅ `GenericQueryParser` and other parsing components have been relocated from the domain core.
- API input → Query DSL Contract transformation.
- MUST implement Query DSL Contract rules.
- Translates raw Express request queries into clean Application Layer QueryOptions.
- No business or domain logic allowed.
- Deterministic parsing required.
- Invalid filters must be safely handled or rejected.
- May throw transport-layer/HTTP errors or domain validation exceptions during translation.

---

### 3.14 Query DSL Contract

```sh
/modules/query-dsl-contract.md
```

- filter operators definition
- sort semantics
- pagination rules
- include system
- QueryOptions model

Rules:

- defines semantic query language
- independent of HTTP/OpenAPI
- versioned contract
- consumed by Query System + Application Layer
- MUST NOT depend on transport or persistence

---

### 3.15 Shared Utilities System

```sh
/modules/shared-utils.md
```

- DTO utilities (buildPatch, deepMerge)
- interpolation system (route + JSON)
- request builders for tests
- response comparison utilities
- CSV and type normalization helpers

Rules:

- framework agnostic
- no domain logic
- no persistence logic
- pure deterministic functions only
- safe for test + API reuse contexts

---

### 3.16 Seed Bank System (Delivered — [Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio))

```sh
/modules/seed-bank.md
```

- SeedLot aggregate root (packet record without quantities)
- germination ratio computed from the crops sown (per lot and per batch)
- packet properties tracking (variety, origin, supplier, dates)
- ports: `SeedLotLookup` (declared by PlantInstances, implemented by the lot repository; crops check their lots in one query) and `SownSeedReader` (declared by SeedLots, implemented next to the crop repository; one projected query over `plant_instances` feeds the ratio)

Rules:

- scoped to a single authenticated User
- references a specific Plant ID for biological rules
- managed via independent MongoDB collection `seed_lots`
- does not depend on spatial or temporal placement logic (completely decoupled from Beds)

---

### 3.17 Authentication & Identity System (Auth)

```sh
/modules/auth.md
```

- local and OAuth providers
- lightweight JWT contracts
- user roles and authorization boundaries

Rules:

- session and JWT payload MUST NOT contain business state (e.g. hemisphere)
- the `User` aggregate carries no geography; see **3.x Locations** (location.md) for per-user growing sites

---

### 3.18 Reminders System `[TARGET STATE (Pending Iterations [79](../../roadmap.md#iteration-79-implement-stateful-reminder-aggregate-and-crud) & [85](../../roadmap.md#iteration-85-delay-irrigation-reminders-based-on-precipitation))]`

```sh
/modules/reminders.md
```

- Reminder aggregate root and scheduling logic
- Persistent care schedules (watering, fertilizing, pruning, harvesting, rotations)
- Passive event-driven triggers and automatic rescheduling
- Cascading invalidation rules on soft-delete or container emptiness
- Meteorological adaptivity and weather precipitation delay overrides

Rules:

- Reminders are stateful, persisted records guaranteeing $O(1)$ read performance
- Must support explicit Bed and Instance target scopes
- Weather rain silencing is strictly bypassed for protected environments (indoors, greenhouse)

---

### 3.18bis Location Sharing System (Delivered — [Iteration 94](../../roadmap.md#iteration-94-share-a-location-with-another-user))

```sh
/modules/location-sharing.md
```

- invitations by email, accesses of editors and their end
- `GardenAccess`: who can open a location, bed, crop or seed lot, and as whom

Rules:

- depends only on the repository interfaces of Locations, Beds, PlantInstances, SeedLots and Auth
- the use cases of those modules ask `GardenAccess`, and no other component decides who can open a record
- stores account ids, never usernames

---

### 3.19 Plant Relations System `[TARGET STATE (Pending [Iteration 37](../../roadmap.md#iteration-37-implement-plantrelation-aggregate-and-repository))]`

```sh
/modules/plant-relation.md
```

- PlantRelation aggregate root
- directional companionship modeling (helps, helped by, avoids)
- access security rules (admin | collaborator)

Rules:

- represented as a global directed biological graph
- mutable by authorized roles only
- referenced by ID only

---

### 3.20 Observability & Telemetry Pipeline `[TARGET STATE (Pending [Phase 6](../../roadmap.md#phase-6-observability), Iterations 43–45)]`

```sh
/modules/observability-pipeline.md
```

- OpenTelemetry Node SDK in every process (logs through a Winston transport, metrics, traces).
- OTLP endpoint (local `grafana/otel-lgtm` container; managed Grafana endpoint in production).
- Loki (logs), Prometheus (metrics), Tempo (traces).
- Grafana (dashboards, alerts, links between traces and logs).

Rules:

- Purely an infrastructure and systems telemetry module.
- Strictly prohibited from containing business logic or agronomic rules; it reads MongoDB only for the outbox lag metric.
- Exporting is asynchronous and fail-silent: telemetry never blocks start-up or a request.

---

### 3.21 Distributed Event Bus (Kafka) `[TARGET STATE (Pending Iterations [47](../../roadmap.md#iteration-47-write-domain-events-to-outbox-within-transactions), [48](../../roadmap.md#iteration-48-implement-mongodb-change-stream-tailer-for-outbox) & [50](../../roadmap.md#iteration-50-implement-consumer-idempotence-with-ttl-store))]`

```sh
/modules/event-bus.md
```

- Event Bus Port (`EventBus`) and Handlers.
- InMemory & Kafka adapter implementations (`kafkajs`).
- Transactional Outbox publisher and MongoDB Change Streams listener.
- Progressive Delay Retry Topics and Dead Letter Queue (DLQ).

Rules:

- Purely an application/infrastructure integration module for domain decouplings.
- Handlers MUST be strictly idempotent, tracking processed events to prevent duplicates.
- Message ordering is guaranteed via dynamic partitioning keys (`plantInstanceId` or `bedId`).

---

### 3.22 Locations System `[DELIVERED (spec 049, Iteration 29 & Feature 052)]`

```sh
/modules/location.md
```

- Per-user `Location` aggregate (collection `locations`): owner-scoped CRUD, optional geography (`latitude`, `longitude`), spatial configuration (`northAngle`, `canvasDimensions`), soft delete.
- Single source of truth for geography and site canvas; `User` carries none.
- Source of the immutable geographic snapshot copied into a `Bed` via `locationId` (see §5.9).
- Site layout engine: `GET /locations/:id/layout` (canvas, placed beds with their active crops, unplaced beds; no projection or cross-bed graph since [Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out)) and `PATCH /locations/:id/layout` (atomic batch placement of beds and greenhouses). Greenhouses have their own module (`Agro/Greenhouses`, [location.md §3.3](./location.md#33-greenhouses-iteration-58c)).

Rules:

- Active-name uniqueness per owner, case/accent-insensitive (`es` collation, strength 1); freed on soft delete.
- Cross-owner access answers `404` without disclosure.

---

### 3.23 Weather Forecast & Durable History System `[DELIVERED (spec 076, Iteration 83 & Iteration 84b; spec 084, Iteration 84k; spec 085, Iteration 84f)]`

```sh
/modules/weather.md
```

- Decoupled meteorological forecast and durable observation layer for growing sites.
- Spatial grouping via GeoHash precision 6 (~1 km cell) and cache-aside with in-flight promise deduplication.
- Public, front-consumable authenticated endpoints: `GET /api/v1/weather/forecast` and `GET /api/v1/weather/history`.
- Resilient stale degradation on third-party provider outage and in-memory cache fallback.
- Durable daily history (`weather_daily`) and lazy asynchronous ERA5 archive backfill (`weatherWorker`).
- Five years of daily temperature and precipitation per tracked cell (agronomic variables only for the most recent year), filled in chunks under a persisted sliding-window spending budget (`weather_archive_spending`).
- `Climatology` module: per-cell table of 366 typical daily minimum and maximum temperatures (`weather_climatology`), refreshed yearly by the worker and read in-process through the `GetCellClimatology` port (no HTTP endpoint).
- `Outlook` module: `GetWeatherOutlook` (`GetTemperatureOutlook` until Iteration 84h), an in-process read service that joins the stored, recent, forecast and typical weather of a site (temperatures, humid hours and precipitation, Iteration 84aa; no HTTP endpoint); consumed by Plant Instance thermal progress and the location anomaly outlook through the `SiteWeatherReader` port (spec 085, Iteration 84f; Iterations 84g and 84h).

Rules:

- Decoupled from `Bed` and `Location` aggregates: callers resolve site coordinates and pass `(latitude, longitude)`.
- Never stores or returns `null` for absent measurements; missing variables are omitted.
- Read endpoints never fetch historical archive data directly; historical backfill runs asynchronously via worker.
- The climatology read port never calls the provider, registers a cell or writes; `undefined` is a normal answer for a cell without a table.

---

### 3.24 Backups System (Delivered — [Iteration 51g](../../roadmap.md#iteration-51g-back-up-the-production-database-and-recover-it))

```sh
/modules/persistence.md (Sec. 5.10)
```

- one encrypted copy of the whole database per day, stored outside its provider (`src/apps/databaseBackup`)
- restore, load and account commands for the owner (`src/apps/recovery`)

Rules:

- no HTTP endpoint and no domain event
- the scheduled process can encrypt a copy and never open one
- a copy is loaded only into an empty database

---

## 4. DEPENDENCY RULES

```sh
API → Application → Domain
API → Validation
API → Query System
API → Query DSL Contract
API → OpenAPI (HTTP contract only)
API → Auth
Validation → Query System (optional delegation)
Query System → Query DSL Contract
Application → Domain
Application → Spatial
Application → Knowledge (read-only)
Persistence → Domain (mapping only)
Testing → ALL MODULES (read-only, contract-aware)
Shared Utils → (used by API, Testing, Validation only)
Query DSL Contract → (no dependencies on transport or infra)
SeedBank → Domain (references Plant, User)
PlantInstance → SeedBank (references SeedLot)
Auth → Domain (references User, Email, UserId)
Reminders → Domain (references User, UserId)
Reminders → Bed (references Bed)
Reminders → PlantInstance (references PlantInstance)
PlantInstance → Weather (Agro shared SiteWeatherReader port; OutlookSiteWeatherReader adapter calls GetWeatherOutlook)
Locations → Weather (the same port, for the anomaly outlook: emergence windows and weather risks)
Locations → Anomalies (reads the emergence models and the risk seasons with their infection criteria; the outlook is assembled in Anomalies/domain/outlook from Anomalies/domain/emergence and Anomalies/domain/weatherRisk)
Reminders → Events (reacts to cultivation-log-entry.recorded)
Reminders → CultivationLogs (reads the entry announced and the later ones, writes, replaces and deletes the entries of a completed reminder, and implements its port EntryDeletionFollower)
Reminders → Plants (reads the watering interval of the catalog)
Spatial → PlantRelations (uses graph to compile reports)
PlantRelations → Domain (references Plant, User)
Backups → MongoDB (reads and loads whole collections) and R2 (stores the copies)
Recovery commands → Backups and Auth (services that mark accounts and cancel passwords)
EventBus → Application (defines Port)
EventBus Adapters (InMemory / Kafka) → EventBus (implements Port)
Outbox Publisher → MongoDB (tails outbox via Change Stream)
Outbox Publisher → EventBus (dispatches to Kafka)
API & Workers → OTLP Endpoint (OpenTelemetry SDK: logs, metrics, traces)
OTLP Endpoint → Loki / Prometheus / Tempo
Grafana → Loki / Prometheus / Tempo
```

---

## 5. CROSS-MODULE RELATIONSHIPS

---

### 5.1 Plant ↔ Knowledge

- Plant references knowledge IDs
- Knowledge does not depend on Plant

---

### 5.2 Plant ↔ Spatial

- Spatial evaluates PlantInstances only
- Plant is definition layer, not position

---

### 5.3 Plant ↔ Families

- Plant MAY reference Family taxonomy
- Families are read-only
- Families MUST NOT depend on Plant

---

### 5.4 API ↔ Query System

- API delegates parsing to Query System
- Query System implements Query DSL Contract
- DSL semantics are NOT in API or OpenAPI

---

### 5.5 Query System ↔ Query DSL Contract

- Query System is runtime implementation
- Query System ensures deterministic transformation
- Query DSL Contract is specification
- strict compliance required
- Validation may enforce strict rules on parsed output

---

### 5.6 Testing ↔ Query DSL Contract

- tests validate:
  - filter operators
  - sort behavior
  - pagination rules
  - deterministic parsing

### 5.7 Testing ↔ Shared Utils

- Shared utilities provide deterministic helpers for:
  - request building
  - interpolation
  - response comparison

- used heavily in e2e and contract tests

---

### 5.8 Events ↔ Core Systems

Events reference:

- PlantInstance
- Bed
- Knowledge entities (optional)

No mutation allowed

---

### 5.9 Bed ↔ Location (Geographic Snapshot & Spatial Layout)

- A Bed optionally references a `Location` (owned by the same user) at creation/update time; the location's `latitude` and `longitude`, when set, are copied into the Bed as a static, immutable snapshot. The `User` aggregate carries no geography.
- Beds placed within a `Location` canvas have 2D offsets (`position: { x, y }`) and rotational orientation (`rotation: 0–359`).
- The Location coordinates spatial arrangement, validating bed bounds and avoiding overlaps of the real bed shapes via `BedFootprint`.
- The layout read lists the active crops of each placed bed in the bed's local coordinates; it neither projects them into canvas space nor computes cross-bed companion links ([Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out)).

---

### 5.9bis Location Sharing ↔ Locations, Greenhouses, Beds, PlantInstances & SeedLots

- Each use case opens its records through `GardenAccess` and then queries by the id of their owner ([ADR 0008](../../adr/0008-location-access-rule.md)).
- Reminders, the cultivation log and the anomaly outlook use it too, since Iteration 94b ([location-sharing.md](location-sharing.md)).
- A handover ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)) is a use case of Beds (`HandOverBed`) or of PlantInstances (`HandOverPlantInstances`). Both write the log through the port `HandoverLog` of PlantInstances, which `RecordHandover` of CultivationLogs implements, so neither depends on the log.

---

### 5.10 Reminders ↔ Core Systems

- Reminders reference Beds and optional PlantInstances.
- Deleting a Bed or soft-deleting a PlantInstance triggers automatic cascading invalidations (dismissal) of corresponding future Reminders.
- Recording an entry in the cultivation log completes the Reminders that it covers, and a logged watering plans the next one. A `recovery` dismisses the pending treatments against its anomaly that it covers. The reaction is asynchronous ([Iteration 80](../../roadmap.md#iteration-80-reschedule-reminders-and-cancel-treatments-on-anomaly-recovery-via-kafka-events)).
- Completing a Reminder with its work writes its entries in the cultivation log and plans the next watering, in one transaction of the API ([Iteration 80b](../../roadmap.md#iteration-80b-completing-a-reminder-records-the-work)). Undoing or correcting that completion deletes or replaces them in the same way ([Iteration 80c](../../roadmap.md#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together)).
- Deleting an entry can reopen the Reminders that it closed. `DeleteCultivationLogEntry` calls the port `EntryDeletionFollower` of CultivationLogs, which `RemindersClosedByEntry` of Reminders implements. So the cultivation log does not depend on the Reminders.

---

## 6. SYSTEM BOUNDARIES SUMMARY

| Module             | Responsibility             | Mutates Domain |
| ------------------ | -------------------------- | -------------- |
| Domain Core        | Business model             | YES            |
| Knowledge          | Ecological intelligence    | NO             |
| Spatial            | Geometry / rules           | NO             |
| Events             | Temporal history           | NO             |
| API                | HTTP interface             | NO             |
| Validation         | Input validation           | NO             |
| Query System       | Query parsingnormalization | NO             |
| Query DSL Contract | Query semantics definition | NO             |
| Shared Utils       | Framework utilities        | NO             |
| OpenAPI            | HTTP contract              | NO             |
| Persistence        | Storage mapping            | NO             |
| Families           | Taxonomy dataset           | NO             |
| SeedBank           | Private seed lots          | YES            |
| Auth               | Session & profile security | NO             |
| Reminders          | Stateful care schedules    | YES            |
| Location Sharing   | Editors & invitations      | YES            |
| Plant Relations    | Directed companion graph   | YES            |
| Backups            | Copies & recovery          | NO             |

---

## 7. EVOLUTION RULES

Any new module MUST:

- declare dependencies explicitly
- avoid circular references
- respect domain isolation
- be added here before implementation

---

## 8. FINAL NOTE

This document is the **architectural truth source of MiBancal**.

If something contradicts this map, the implementation is wrong — not the spec.
