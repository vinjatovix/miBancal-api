# MODULE: ARCHITECTURE BOUNDARIES

version: 1.4.0
source-spec: v1.4.0
status: stable

---

## 1. PURPOSE

Defines strict separation rules across MiBancal architecture layers.

---

## 2. CORE RULES

- Domain has no IO
- Spatial has no persistence
- API has no domain leakage
- Events are append-only

---

## 3. QUERY SYSTEM BOUNDARY

The Query System is a cross-layer concern and MUST respect strict separation:

- Query DSL definitions are **structural only**
- Query DSL MUST NOT contain business logic
- Query validation belongs to Validation layer
- Query translation belongs exclusively to Persistence layer
- Domain MUST NOT interpret query semantics

### Strict rule

Query objects are treated as:

> data transport structures, not domain concepts

---

## 4. ENFORCEMENT RULES

- no DTO in domain
- no repository in spatial
- no express in domain (specifically, `HttpError` and `createError` are strictly forbidden inside domain Value Objects, Entities, and Domain Services)
- no business logic inside API layer
- no business logic inside persistence layer
- domain-level business rule and validation violations MUST only throw pure `DomainException`s, decoupled from transport status codes.
- **Privacy Eradication Boundary `[TARGET STATE]`**: The system MUST NEVER retain orphaned user data for machine learning or analytics when an account is deleted. Account deletion MUST trigger a fire-and-forget hard-delete cascade across all bounded contexts (Beds, Events, Reminders, etc.) erasing all trace of the user's agricultural activity to comply with GDPR's Right to be Forgotten. To protect MongoDB transaction size limits and prevent transaction log overflow under high data volumes (such as users with thousands of nested logs), the cascade process MUST execute asynchronously in bounded, rate-limited batches rather than a single monolithic transaction. **Exception:** what an editor created or changed in the garden of another person belongs to its owner and stays there, with the editor's name replaced by the neutral mark `deleted-account-holder` ([auth.md §7.1](auth.md)).

---

### 4.1 JWT & AUTH SESSION STATE BOUNDARY `[TARGET STATE (Pending Iterations [29](../../roadmap.md#iteration-29-add-geographic-fields-to-user-profile-and-bed-aggregate), [30](../../roadmap.md#iteration-30-build-redis-cache-repository-with-memory-fallback) & [33](../../roadmap.md#iteration-33-implement-private-user-bookmarks-collection))]`

- The API session state (specifically, the JWT payload) MUST NOT carry any business-oriented or operational properties (e.g., `postalCode`, `country`, `latitude`, `longitude`, `hemisphere`, or favorite crop `user_bookmarks`).
- The JWT payload is strictly restricted to the id of the stored session, the user identity and the roles (`sid`, `id`, `email`, `username`, `roles: string[]`, `iat`, `exp`). The API authorizes with the stored roles, never with those of the payload. _(For the exact serialization structure of the JWT payload, refer strictly to Section 4 of **Module: Authentication & Identity (auth.md)**)_
- **`[TARGET STATE (Pending Iterations [29](../../roadmap.md#iteration-29-add-geographic-fields-to-user-profile-and-bed-aggregate), [30](../../roadmap.md#iteration-30-build-redis-cache-repository-with-memory-fallback) & [33](../../roadmap.md#iteration-33-implement-private-user-bookmarks-collection))]`** Any usecase or domain calculation requiring geographical context, hemisphere-specific calendar shifts, or favorites lists MUST fetch them dynamically from persistence or the infrastructure cache using the validated `userId`. This ensures complete decouple-by-design, prevents stale configuration bugs, and keeps the HTTP header footprint lightweight.

---

### 4.2 SPATIAL COMPUTATION BOUNDARY `[TARGET STATE (Pending Phase 5)]`

- **Pure Computation Rule:** The `SpatialService` is an advanced calculation engine. It **MUST NOT** execute database transactions, call repositories, or perform state mutations on other domains (like the `SeedBank`).
- **No Side-Effects:** Real-time spatial layout validations (`POST /layout/validate`) are 100% read-only and have zero side-effects on inventory, reminders, or user metrics.
- **De-coupled Historical Loading:** The spatial engine is prohibited from loading its own data dependencies. Any timeline audits (such as retrieving the past 36 months of bed cultivation for rotation heuristics) must be pre-loaded by the calling Use Case as a flat projection (`HistoricalCropSummary`) and passed into the service as passive context, preserving clean layers.

---

## 5. SHARED UTILITIES BOUNDARY

Shared utilities MUST follow strict purity rules:

- MUST be stateless
- MUST be side-effect free
- MUST NOT access persistence
- MUST NOT access domain services
- MUST NOT encode business rules

Examples of allowed behavior:

- string parsing
- object checks
- transformation helpers

---

## 6. VALIDATION BOUNDARY CLARIFICATION

- Validation layer is responsible for:
  - input shape validation
  - query structure validation
  - DTO structure validation

- Validation layer MUST NOT:
  - enforce business rules
  - interpret domain meaning
  - perform persistence checks

---

## 7. PERSISTENCE BOUNDARY CLARIFICATION

- Persistence layer:
  - translates query DSL → Mongo queries
  - applies patches
  - maps DTOs via mappers

- Persistence MUST NOT:
  - validate input correctness
  - enforce domain rules
  - interpret query intent beyond translation

---

## 7.1 CQRS READ-ONLY BYPASS ALLOWANCE (GET QUERIES) `[CURRENT STATE (Done in [Iteration 18](../../roadmap.md#iteration-18-implement-cqrs-read-only-bypass-for-catalog))]`

- To optimize system performance (CPU and memory), pure read-only operations (such as GET lists, search endpoints, and paginated listings) **are officially permitted to bypass full rich Domain aggregate hydration**.
- The API layer / Persistence layer can directly project MongoDB query results into plain DTOs or primitives without instantiating domain Entities, Value Objects, or executing constructor validations.
- **Schema Validation Safety Net**: To mitigate the risk of projecting malformed or corrupted persistent data when bypassing aggregate construction, output validation schemas (Zod) in the API layer MUST strictly validate the response DTO contract shape. This ensures data integrity at the system boundary with minimal overhead.
- This bypass is strictly forbidden for write/mutation operations (POST, PATCH, DELETE), where full Domain aggregate lifecycle validation remains mandatory to enforce business invariants.
- **Current scope**: the catalog `GET` routes (`/plants`, `/plants/{id}`, `/families`, `/families/{idOrSlug}`). Their use cases depend on read ports (`PlantReadRepository`, `FamilyReadRepository`) declared in each context's `application/queries/`, next to plain read views (`PlantReadView`, `FamilyReadView`). The ports live in the application layer, not in `domain/`, because they return transport-shaped data, not aggregates; write ports stay in `domain/repositories`.
- **Enforced by a test**: `tests/apps/agroApi/wiring/readModelBoundary.test.ts` fails if a read module (`application/queries/**`, `*Read*` persistence files, `MongoReadRepository`, `MongoPageQuery`) takes a value from `domain/`, or imports anything (even a type) from `domain/entities/` or `domain/value-objects/`. Primitive types under `domain/**/types/` are allowed as `import type`. The same test checks that the read use cases and GET controllers no longer use the domain mappers.

_(Note: For complete details on repository implementation and data projection rules, see **Module: Persistence (persistence.md) Sec. 5.8.8**)_

---

## 7.2 TELEMETRY AND BUSINESS EVENTS BOUNDARY

Domain events travel through Kafka since [Iteration 48](../../roadmap.md#iteration-48-implement-mongodb-change-stream-tailer-for-outbox); telemetry travels over OpenTelemetry from [Phase 6](../../roadmap.md#phase-6-observability) on ([ADR 0006](../../adr/0006-opentelemetry-and-grafana-observability.md)). The two never share a channel:

1.  **Kafka carries domain events only:**
    - Business events travel through `agro.domain.events` and its retry and DLQ topics. No log, metric or trace is ever published to Kafka.
    - Telemetry is exported over OTLP to the observability backend ([observability-pipeline.md](observability-pipeline.md)).
2.  **No decisions from telemetry:**
    - No business service or use case (e.g., `RemindersEngine`) reads logs, metrics or traces to drive operational decisions.
    - No observability service (Loki, Prometheus, Tempo, Grafana) writes to or alters transactional MongoDB collections.
3.  **Asymmetric Fault Handling (Fail-Safe vs Fail-Silent):**
    - **Domain Events (Fail-Safe):** Prioritizes data consistency and integrity over immediate throughput. If the Kafka cluster is down, transactional writes are protected in the local MongoDB `outbox` collection until Kafka recovers. No messages are discarded.
    - **Telemetry (Fail-Silent):** Prioritizes HTTP server stability and low API latency over observability. If the OTLP endpoint is unreachable, the exporters' bounded queues drop data and the console transport keeps writing, so the process never runs out of memory or waits on telemetry.

---

## 7.3 BACKUP AND RECOVERY BOUNDARY

The context `Backups` serves two applications that never run inside the API or the workers:

- `src/apps/databaseBackup`: the scheduled process. It holds the public key and a database user that can only read. It MUST NOT load the code that decrypts or loads a copy, so those classes stay out of the barrels of `Backups`.
- `src/apps/recovery`: the commands that the owner runs on their computer. They MUST NOT be deployed. They ask for the server and the name of the database before they write to a remote one, and they start no telemetry.

`Backups` treats the collections as documents without meaning. It knows only the names that it counts, and no other context depends on it. The account commands use the services of `Auth`, not `Backups`.

---

## 8. GOAL

Prevent architectural erosion by enforcing strict separation between:

- domain logic
- transport layer
- persistence layer
- validation layer
- query system
- shared utilities

---

## 9. FINAL STATEMENT

Any violation of these boundaries is considered an architectural regression and MUST be corrected before feature completion.
