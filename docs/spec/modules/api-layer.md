# APPLICATION CONTRACT (API SURFACE)

version: 1.6.0
source-spec: v1.5.0
status: evolving

---

## 1. PURPOSE

This module defines the external HTTP contract of MiBancal.

It specifies the resources exposed to clients, including:

- endpoints
- request/response shapes
- domain boundaries visible through HTTP

This module is the formal agreement between the backend and any external consumer.

---

## 2. DOMAIN RESOURCES

The system exposes the following domain resources:

- Plants
- PlantInstances
- Beds
- Greenhouses (structures on a location's canvas)
- Editors and invitations of a location
- Events
- Users / Auth
- Families
- Anomalies
- GardenInputs
- SeedBank (seed lots & germination ratio)
- Plant Relations (companion system)
- Ecological Attributes

---

## 3. AUTH SYSTEM & USER SESSIONS

All authentication, session, JWT payload, and user profile location management details have been consolidated into their own dedicated specification:

> See **Module: Authentication & Identity (auth.md)**

### 3.1 Exposed Endpoints

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

### 3.2 Middleware Chains

Auth routes validate input with the shared Zod step `validateRequest` (validation.md §3.2–§3.3; rules per route in auth.md §3.3). The strict body schema reports an empty body as one error per missing field. The request objects live in `controllers/Auth/requestSchemas.ts`: routes import them from the controllers barrel and controllers from the sibling file, so dependencies only go `routes → controllers`.

| Route                   | Chain                                                                 |
| ----------------------- | --------------------------------------------------------------------- |
| `POST /auth/register`   | `registrationLimiter → validateRequest(registerRequest) → controller` |
| `POST /auth/activate`   | `authLimiter → validateRequest(activateRequest) → controller`         |
| `POST /auth/login`      | `authLimiter → validateRequest(loginRequest) → controller`            |
| `POST /auth/google`     | `authLimiter → validateRequest(googleAuthRequest) → controller`       |
| `POST /auth/refresh`    | `auth → controller` (no input schema)                                 |
| `POST /auth/logout`     | `auth → validateRequest(signOutRequest) → controller`                 |
| `POST /auth/logout/all` | `auth → validateRequest(signOutRequest) → controller`                 |
| `POST /auth/update`     | `auth → validateRequest(updatePasswordRequest) → controller`          |

The two sign-outs have only the general limit, as the renewal: `authLimiter` counts failures, so signing out of expired tabs could block the next sign-in.

Health (`GET /health`, `GET /test-error`) reads no client input and has no input schema.

---

## 4. QUERY SYSTEM TRANSPORT

This section defines the transport-level HTTP query parameter behavior for all collection endpoints (GET list endpoints).

### 4.1 IMPORTANT BOUNDARY RULE

This module defines **HTTP transport query representation only** (e.g., deepObject encoding shape).

All semantic rules, CSV parsing rules, operator mapping (`eq`, `contains`, `has`, `hasAny`, etc.), pagination coercion, and sorting mechanics are defined exclusively in:

> **Query DSL Contract v1.5.0 (query-dsl-contract.md)**
> **Module: Query (query.md)**

### 4.2 DeepObject Transport Representation

Queries are passed using deepObject parameter encoding.

For detailed descriptions and concrete examples of the query string transport parameters, refer strictly to **Module: Query DSL Contract (query-dsl-contract.md) Section 8**.

### 4.3 Validation Boundary Rule

- Unknown filter keys or invalid operators are rejected by the Validation Layer at the boundary.
- The Query Parser assumes validated input. Invalid or malformed structures MUST NOT reach the persistence layer.

### 4.4 JSON:API Sparse Fields `[CURRENT STATE (Done in [Iteration 19](../../roadmap.md#iteration-19-support-jsonapi-sparse-fields-in-query-parser))]`

The route query schemas decode `fields[<type>]` and `include` into typed `QueryOptions` (Query DSL Contract §7). Along the catalog read path:

- the read repository narrows its inclusion projection to `_id` plus the requested fields, and per-field mappers apply the same defaults as the full view;
- the derived plant field `image` ([Iteration 19b](../../roadmap.md#iteration-19b-expose-primary-plant-image-as-a-first-level-field)) is a computed projection key, the first `knowledge.resources` entry of type `image` (`$first` of `$filter`, `limit: 1`), used whether or not `knowledge` is selected; its mapper keeps `url`, `title` and `source` (persistence.md §5.8.8). Write responses (`POST`, `PATCH`) add it through `toPlantResponse`, from `PlantKnowledge.primaryImage()`;
- `include=family` on plants is resolved by `ListPlants` / `GetPlant` through the Plants-owned `FamilySummaryReader` port (served by the family read repository, registered as `familySummaryReader`): one `$in` read per page; a family that is not found keeps the plain id; skipped when the fieldset leaves out `identity`;
- `include=remedies` on anomalies is resolved by `ListAnomalies` / `GetAnomalyBySlug` through the Anomalies-owned `RemedySummaryReader` port (served by the garden-input read repository, registered as `remedySummaryReader`): each `remedies[].input` becomes `{ id, slug, name, category, actions? }`, with one `$in` read per response, after the catalog cache read, so a renamed input shows at once; an input that is not active keeps its plain slug and nothing is dropped; skipped when the fieldset leaves out `remedies`; no `ETag` on the included representation. The reverse query is `filter[remedy]` (`eq` / `in`, slugs only) on the anomaly listing;
- `DeleteAnomaly` counts the active plants naming the anomaly through the Anomalies-owned `AffectedPlantsReader` port (`countActiveNaming(slug)`), implemented structurally by `MongoPlantReadRepository` and registered as `affectedPlantsReader: aliasTo('plantReadRepository')`, the same pattern as `remedySummaryReader`, so neither context imports the other. A positive count throws `AnomalyNamedByPlantsException` (a `DomainConflictException`, `409`), after the `404`/`412` checks. The count reads Mongo with the plant collation, never the catalog cache. The plant listing accepts `filter[anomaly]` (`eq` / `in`, kebab-case slugs only, no catalog lookup) to list those plants;
- the controller checks a tailored body with `schema.pick({ id, ...requested })`, so each sent field keeps its contract shape;
- `ETag` (and so `304`) is sent only when the read uses neither parameter (`isFullRepresentation`).

---

## 5. RESOURCE CONTRACTS

### 5.1 Plants

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

#### Access control

- Read access is public.
- Write access requires admin or collaborator roles (Pending [Iteration 31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware)).

#### Query support

List endpoints support filtering, sorting, and pagination (as defined in Query DSL Contract v1.5.0). `GET /plants` validates its query with `validateRequest(listPlantsRequest)` after `optionalAuth`; the plant fields, operators and the public sort keys (`name`, `scientificName`) are listed in the OpenAPI `PlantListFilter` / `PlantListSort`.

#### Read path (GET)

`GET /plants` and `GET /plants/{id}` use the CQRS read bypass (architecture-boundaries.md §7.1): `validateRequest → use case (read port, PlantReadView) → checkResponse / checkPage (output check) → setVersionETag (single plant) → res.json`. No `Plant` aggregate is built and the controllers do not use `plantDomainMapper`. A stored plant that breaks the response contract answers `500` (a listing page holding one sends no data); stored fields outside the contract are never sent. Bodies, `ETag`/`304`, filters, sort and pagination are the same as before the bypass.

---

### 5.1.1 Plant by ID

Behavior:

- returns the stored plant (a read view, not an aggregate) by UUID, checked against the `Plant` response schema
- public route: the requester may be anonymous
- soft-deleted plants are only visible to `admin` and `collaborator` roles; anonymous and other users get 404
- returns 404 if not found
- returns 400 if invalid UUID

---

### 5.1.2 Partial Updates (admin | collaborator)

Behavior:

- supports partial updates (deep merge semantics)
- only provided fields are modified
- returns full Plant resource after update

---

### 5.2 PlantInstances (user) `[TARGET STATE (Pending Iterations [20](../../roadmap.md#iteration-20-extract-plantinstance-into-standalone-collection) & [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator))]`

Represents a real instance of a Plant placed in a Bed, managed as its own standalone aggregate with a dedicated repository and endpoints.

The PlantInstance properties include a `warnings` field (an array of strings), representing calculated spatial, spacing, or biological companion alerts. Rather than executing heavy distance/overlapping computations on-the-fly during every standard `GET` call, these warnings are computed once and **persisted directly** during layout save mutations. Thus, standard `GET` requests read pre-computed warnings instantly in $O(1)$ time.

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

**Crop dates, sowings and seedbeds** ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates), [Iteration 72f](../../roadmap.md#iteration-72f-more-kinds-of-work)): every placement carries a required `sownAt` calendar day (`YYYY-MM-DD`, future days allowed); updates may correct it but never clear it, and not past the first transplant; `transplantedAt` and `transplants` are read-only (Iteration 75). Placements and crop updates, single or batch, accept `sownHere` (optional boolean): `true` confirms that the crop was sown in the garden, in the bed where it started, and `false` in an update takes that back. The answer holds `sownHere: true` or no field. The application keeps the sowing entries of the cultivation log in step. Crop removals accept `endedAt` (calendar day) with the reason `thinned`, as with `harvested` and `dead`: in the query of `DELETE /plant-instances/{id}`, and in each item of `DELETE /plant-instances/batch`. Zod (`z.iso.date()`) checks the shape and the `CalendarDate` value object repeats the rule in the domain. In a `seedbed`, placements and moves check only the bed's edges and one crop per position (`409` on equal coordinates); crops placed there without `growthStatus` start as `seeded`. The location layout's bed summaries carry `bedType` when the bed has one.

_Note on Deletion:_ Removing a plant instance MUST execute a soft delete by changing its status to `'removed'` and setting `deletedAt` (ISODate) to preserve event history integrity. This soft delete immediately liberates the spatial occupancy of the instance, allowing new plant instances to be placed in that same location without collision alerts. Removing as `thinned` records an automatic thinning entry in the cultivation log.

#### 5.2.1 Batch Transplant API ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations))

- **Endpoint:** `POST /api/v1/plant-instances/transplant` (authenticated). Body `{ transplantedAt, items: [{ id, version, bedId, position? }] }`: one required calendar day for the whole request, 1–1000 items with unique crop ids, strict objects at every depth (`transplants`, `growthStatus` or any other unknown field → `400`). No `ETag` and no `If-Match`: concurrency is per item through `version`, as in the other crop batches.
- **Behavior:** moves each crop to its target bed, which may be in any of the user's locations, with the given position or none. Rules live in `PlantInstance.transplantTo` (plant-instance.md §5.3) and the `TransplantPlantInstances` use case; spatial checks use the placement rule of each target bed, with every crop of the request excluded from its old bed's occupancy.
- **Error precedence** (all checks run before anything is written; the first failure refuses the whole request): shape `400` → day not a real calendar day, or not started anywhere on Earth `400` → a crop missing, removed or foreign `404` → an origin or target bed missing, deleted or foreign `404` (no existence leak) → crops or beds of different owners `409` (`differentOwner`) → stale crop version `412` → crop rules (target is the current bed `400`, harvested `409`, day before `sownAt` (before `boughtSeedling.plantedAt` for a bought seedling) or before the latest transplant `400`) → bounds, spacing or one-per-position `409` → a bed or a reminder of the crops changed concurrently at commit `409`.
- **Atomicity:** one unit of work raises each touched bed's version once (origin and target), writes each crop's diff, moves the pending reminders of the crops ([reminders.md §6](reminders.md#6-cascading-invalidation-rules)), writes the entries of the cultivation log, one for each origin, destination and species ([cultivation-logs.md §5](cultivation-logs.md)), and stages one `plant-instance.transplanted` event per crop in the outbox. Nothing is written or published on any refusal.
- **Response:** `200` with the moved crops in request order, each a `PlantInstanceResponse` carrying `transplantedAt` and `transplants`.

#### 5.2.2 Handover API ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden))

Two operations give things to a garden of another person that the user can edit. Domain rules are in [location-sharing.md §3.1](location-sharing.md).

- **`POST /api/v1/plant-instances/handover`**: body `{ handedOverAt, items: [{ id, version, bedId, position? }] }`, 1–1000 items with unique crop ids. No `If-Match` and no `ETag`: each item carries its `version`. Answers `201` with the new crops in request order.
- **`POST /api/v1/beds/{id}/handover`**: body `{ locationId, handedOverAt }`, with `If-Match` for the version of the bed. Answers `201` with the new bed and its `ETag`.
- **Error precedence**: shape `400` → day not started anywhere on Earth `400` → crop, bed or destination that the user cannot open `404` → thing of another owner `403` → destination of the giver `409` (`sameOwner`) → stale version `412` → type of the bed `409` (`immovableBedType`), or destinations of several owners `409` (`differentOwner`) → harvested or dead loose crop `409` → day before the crop entered its bed `400` → bounds and spacing `409` → a bed or a garden changed concurrently at commit `409`.
- **Key of a refused day**: `items.<i>.handedOverAt` for a loose crop. For a container, `handedOverAt` and also `cropId`, the id of the crop at fault.
- **Atomicity**: closing, creating, both log entries, the versions and the events of the outbox go in one unit of work. A container raises the versions of both locations, and loose crops raise those of the beds they leave and enter.
- **Repetition**: the same request again answers `404`, because the thing is already closed.

---

### 5.3 Beds & Layout Canvas (user) `[TARGET STATE (Pending Iterations [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator), [66](../../roadmap.md#iteration-66-implement-stateless-layout-simulation-endpoint) & [67](../../roadmap.md#iteration-67-implement-transactional-batch-save-layout-endpoint))]`

In addition to traditional CRUD actions, the Beds API supports interactive spatial canvas layouts (e.g. drag-and-drop design using KonvaJS) through two specialized endpoints:

#### 5.3.1 Dry-Run Layout Simulation (Stateless)

- **Endpoint:** `POST /api/v1/beds/:id/layout/validate`
- **Behavior:** Receives a proposed list of plant instances with coordinates. Runs the spatial engine in-memory, checking boundaries, overlapping, microclimatic exposure, and 36-month rotation history.
- **Database Action:** None (0 writes).
- **Response:** Returns the full `ecologicalReport` and calculated crop warnings. Useful for drawing real-time visual feedback circles on the UI during drag-and-drop.

#### 5.3.2 Consolidated Batch Save (Transactional) `[TARGET STATE (Pending [Iteration 67](../../roadmap.md#iteration-67-implement-transactional-batch-save-layout-endpoint))]`

- **Endpoint:** `PUT /api/v1/beds/:id/layout`
- **Precondition:** requires `If-Match: "<bed version>"` (see §7.1). Missing or `*` → `428`, malformed → `400`, outdated → `412`, checked before any layout validation. The response carries the new `ETag`. The dry-run `POST …/layout/validate` writes nothing and needs no `If-Match`.
- **Open question (decide when specifying this endpoint):** should `412` carry the current version as `ETag`? Today `412` returns only the standard error body and the client reloads with `GET`. A version header would only help if the layout editor wants to tell the user "someone saved in the meantime" before reloading; it does not replace the reload, because the client still needs the other user's changes.
- **Behavior:** Clears previous active plant instances for this Bed and batch-persists the new layout coordinates in a single database transaction.
- **Database Action:** Transactional update. Pre-calculates and persists the resulting `ecologicalReport` on the `Bed` document and the calculated `warnings` on each `PlantInstance` document, optimizing all subsequent read operations.
- **Events:** Dispatches a unified `BedLayoutSaved` event to Kafka post-commit for asynchronous care schedule recalculations.

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

---

### 5.4 Cultivation log (user) `[DELIVERED ([Iteration 72](../../roadmap.md#iteration-72-expose-endpoints-to-record-list-and-delete-cultivationlog-entries), [Iteration 72f](../../roadmap.md#iteration-72f-more-kinds-of-work))]`

The journal of the work done on a bed, on a crop or on a set of crops of one bed, as its `scope: 'bed' | 'instance' | 'crops'` says. Entries are recorded, read, listed and deleted under `/api/v1/cultivation-log-entries`, never edited by users ([cultivation-logs.md](cultivation-logs.md)). Sowings and plantings of bought seedlings follow the crop and are updated exclusively by the application.

- **One controller per operation**, in `controllers/CultivationLogEntries/`.
- **`DELETE` takes no `If-Match`**: an entry is not edited through HTTP endpoints, so there is no concurrent edit to protect from. An editor gets `403` for an entry that they may not delete, and always for one of a handover. Deleting a sowing unsets `sownHere` on its active crops.
- **Strong `ETag`** on `POST` and on the read by id: `"<recordedAt in epoch ms>"`. It differs when a deleted id is recorded again, and it becomes `"<recordedAt in epoch ms>-<version>"` when updated (e.g. author erasure or crop changes on a sowing). A transplant or pricking out that hides one side from an editor carries no tag.
- **The listing is paged by cursor**. `logCursor.ts` encodes and decodes the cursor, and the use case receives a position and a direction. The output check is `checkItems`, not `checkPage`, because the page has no totals.

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

The payload requires `scope`. With `scope === 'bed'` it requires `bedId` and forbids the crops. With `scope === 'instance'` it requires `plantInstanceId` and forbids `bedId`, because the crop gives the bed. With `scope === 'crops'` ([Iteration 72d](../../roadmap.md#iteration-72d-log-entries-for-a-set-of-crops)) it requires `bedId` and `plantInstanceIds`, 1 to 1000 crops without repeats. Zod checks only that the ids are UUIDs: the size, the repeats and the bed of each crop on the day are rules of the domain and of the use case, with their keys in [cultivation-logs.md](cultivation-logs.md) §4.1.

The presence of `plantId` (UUID of a catalog plant) depends on the scope and the type. The domain rule is delivered ([Iteration 71](../../roadmap.md#iteration-71-validate-plantid-presence-rules-per-cultivationlog-type)); the endpoints carry it since Iteration 72. The full table is in [cultivation-logs.md](cultivation-logs.md) §5.2.

- **`handover`, `sowing`, `seedlingPlanting`, `thinning`, `prickingOut`** have no request schemas: only the application writes them; `POST` refuses these automatic types with `400` (`errors.type`).
- **`harvest`** with `scope === 'bed'`: `plantId` is **required**, to name the harvested species.
- **`pruning`** with `scope === 'bed'`: `plantId` is **optional**, to name one species of a mixed bed.
- **`watering`, `fertilization`, `treatment`, `recovery`, `weeding`, `mulching`, `staking`, `soilPreparation`** with `scope === 'bed'`: `plantId` is **forbidden**, because the work applies to the whole bed.
- **Any type** with `scope === 'instance'` or `'crops'`: `plantId` is **forbidden**, because the crops give the species. A `harvest` of a set holds one species.
- **`transplant`** does not accept `scope === 'crops'`.
- **Details of the new manual types**: `mulching` accepts `details.material` and `soilPreparation` accepts `details.method`, both optional, with the values of [cultivation-logs.md](cultivation-logs.md) §5. `weeding` and `staking` refuse `details`.

The Zod schema checks only that `plantId`, when present, is a UUID string. The presence rule and the check against the catalog (an active plant) are business rules and stay in the domain and the use case. A refusal answers `400` with `errors.plantId`.

---

### 5.5 Users

All endpoints, payload schemas, and session configurations for local registration, standard login, multi-provider OAuth, token refreshing, and geolocation update are specified in **auth.md**.

_Exposed endpoints contract can be referenced in Section 3.1 of this document._

---

### 5.6 Anomalies `[DELIVERED (specs 041 & 042, Iteration 39)]`

Unifies pests, diseases (pathogens), and physiological disorders into a single diagnostic catalog with public read and curator write.

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

---

### 5.7 GardenInputs `[DELIVERED (spec 043, Iteration 40)]`

Unifies organic remedies, treatments, repellents, bio-stimulants, and organic fertilizers into a single catalog with structured recipes, precise dosages, and academic citations.

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

---

### 5.8 Seed Bank (user) (Delivered — [Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio))

Manages seed lots (packets, without quantities) as private user-owned records and exposes the germination ratio computed from the crops sown.

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

_Note on germination:_ the ratio is computed on read from the crops' `germinatedAt` and end reasons; nothing is stored on the lot.

Seed lot lists support Query DSL filtering (`filter[plantId]`), sorting and pagination (`validateRequest(listSeedLotsRequest)`); reads and writes of one lot follow the `ETag` / `If-Match` rules of the other private resources. The germination ratio carries no `ETag`, because it changes with every crop write and is never the base of a conditional write.

---

### 5.9 Families

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

_Note on Lookups:_ Read endpoints support polymorphic lookups by ID or Slug. Polymorphic lookups for mutations are pending [Iteration 32](../../roadmap.md#iteration-32-implement-deletefamily-and-enable-polymorphic-lookups-for-family-mutations).

Families list endpoints supports Query DSL filtering, sorting, and pagination as defined in Query DSL Contract v1.5.0 (`validateRequest(listFamiliesRequest)`).

Every Families route validates with `validateRequest` (schemas in `controllers/Families/requestSchemas.ts`); `PATCH` keeps the order `auth → isAdmin → requireIfMatch → validateRequest`.

`GET /families` and `GET /families/{idOrSlug}` follow the same read path as plants (§5.1): read port (`FamilyReadView`) → output check (`familyResponseSchema`) → `ETag` (single family) → send. No `Family` aggregate is built.

### 5.9.1 Beds (CRUD)

Every Bed route validates with `validateRequest` (schemas in `controllers/Beds/requestSchemas.ts`, since [Iteration 14](../../roadmap.md#iteration-14-migrate-beds-and-query-dsl-to-zod)); controllers read `getValidatedRequest` and hold no manual checks. Order: `auth → validateRequest` on `POST`, `GET /beds` and `GET /beds/:id`; `auth → requireIfMatch → validateRequest` on `PATCH` and `DELETE`. `GET /beds` takes no query and no body.

---

### 5.9.2 Greenhouses (Delivered — [Iteration 58c](../../roadmap.md#iteration-58c-greenhouses-on-the-location-layout))

Rectangular structures drawn on a location's canvas, owned by the user and nested under their location (`/locations/{locationId}/greenhouses[/{id}]`). The rules that tie them to beds and to the layout batch are in [location.md](location.md) and [spatial.md](spatial.md).

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

Every route validates with `validateRequest` (schemas in `controllers/Greenhouses/requestSchemas.ts`). The list is paginated; reads and writes of one greenhouse follow the `ETag` / `If-Match` rules of the other private resources.

---

### 5.9.3 Location Sharing (Delivered — [Iteration 94](../../roadmap.md#iteration-94-share-a-location-with-another-user))

- Under a location, `/locations/{id}`: `POST` and `GET /invited-emails`, `DELETE /invited-emails/{invitedEmailId}`, `GET /editors`, `DELETE /editors/{editorId}` and `DELETE /editors/me`.
- Under `/location-invitations`, for the invited person: `GET`, `POST /{id}/accept` and `POST /{id}/decline`.

Order: `auth → validateRequest`. No route takes `If-Match` or answers an `ETag`. Domain rules are in [location-sharing.md](location-sharing.md).

---

### 5.10 Plant Relations `[TARGET STATE (Pending [Iteration 37](../../roadmap.md#iteration-37-implement-plantrelation-aggregate-and-repository))]`

Represents companion planting relationships.

> **For exposed HTTP endpoints, routing, payloads, and REST semantics, refer strictly to Module: OpenAPI Contract (openapi.md).**

---

## 6. ERROR CONTRACT

All endpoints MUST return a consistent error structure.

Refer strictly to **Module: Validation (validation.md) Section 4 and 5** for the canonical definition of the `ApiErrorResponse` type and the structured validation error behaviors.

- Errors thrown or rejected by async controllers and middlewares are forwarded to the global `errorHandler` by Express 5 itself; handlers MUST NOT be wrapped in custom async helpers.
- A write request with no body (Express 5 leaves `req.body` `undefined`) returns `400`, never `500`, with a `body` error from `validateRequest`.
- The first steps of a request are mounted by `apps/agroApi/requestIntake.ts` in this order: CORS, security headers, general limit, JSON body, form body. Every refusal before the route therefore carries the security headers. CORS answers the preflights itself, before the security headers are added. No answer of the API names the framework: Express is set not to send `X-Powered-By`, and the preflights are included.
- A known fault of the client while the body is read gets a fixed answer and writes no entry in the logs (`middlewares/helpers/bodyReadRefusal.ts`):

| Fault of the client                                                | Status | `message`                         | `errors.body`                            |
| ------------------------------------------------------------------ | ------ | --------------------------------- | ---------------------------------------- |
| Invalid JSON                                                       | 400    | `Validation error`                | `Invalid JSON in request body`           |
| Connection cut, or body shorter than declared                      | 400    | `Validation error`                | `Incomplete request body`                |
| Compressed body damaged, cut or empty                              | 400    | `Validation error`                | `Compressed request body cannot be read` |
| Zstandard body with an external dictionary or a window over 128 MB | 400    | `Validation error`                | `Compressed request body cannot be read` |
| Form with more than 32 levels of nested fields                     | 400    | `Validation error`                | `Too many levels of nested fields`       |
| Body over the size limit                                           | 413    | `Request body too large`          | `Exceeds the request body size limit`    |
| Form with more than 1000 fields                                    | 413    | `Request body too large`          | `Exceeds the limit of form fields`       |
| Unsupported compression                                            | 415    | `Unsupported request body format` | `Unsupported compression`                |
| Unsupported character set                                          | 415    | `Unsupported request body format` | `Unsupported character set`              |

- The `400` for a damaged compressed body covers only the damage that the decompressor detects. Deflate, Brotli and Zstandard ignore extra data after a complete body, and Brotli and Zstandard can miss some altered bytes. The API then reads the body as it was decompressed.
- Any other failure while the body is read stays a `500` with an internal error in the logs, even if the library labels it with a client status. An unknown failure MUST NOT be hidden as a fault of the client.
- A client that stops sending gets a `408` from the web server after `REQUEST_TIMEOUT_MS`. The API sees it as a cut connection.

---

## 7. STATUS CODES

- 400 → validation error
- 401 → unauthenticated
- 403 → forbidden: role mismatch, or an action that only the owner of a shared location can do, or the deletion by an editor of a log entry or a reminder that they may not delete. The second is answered by the use case after `404`, never to someone who cannot open the record
- 404 → resource not found
- 409 → conflict: duplicate resource or domain invariant violation (e.g. deleting a bed that still has plants). Never used for stale versions.
- 412 → precondition failed: the `If-Match` version is not the current one (see §7.1)
- 413 → body too large: over the size limit, or a form with more than 1000 fields
- 415 → unsupported body format: a compression or a character set that the API cannot read. A body that is neither JSON nor a form is not read, so an operation that needs one answers `400`
- 428 → precondition required: `If-Match` missing or `*` on a protected write
- 429 → too many requests: the client reached a limit by address (general, sign-in, registration, password reset) or by account, or the account already asked for 10 invitations in the last 24 hours. Every limit answers the shared JSON error

Every operation can give the `400`, the `413`, the `415` and the `429`, and MUST declare them ([openapi.md §7](openapi.md#7-error-contract)).

### 7.1 Version preconditions (`If-Match` / `ETag`)

- Every `GET`, `POST` and `PATCH` that answers one versioned resource sends the version tag: `ETag: "<version>"` (strong, quoted decimal integer, equal to the body's `version` when the body has one). A plant with likes and a location layout extend it to `"<version>-<counter>"`. A cultivation log entry has no version and sends its instant of recording instead, with `-1` after the erasure of its author (§5.4). Express's automatic `ETag` is disabled, so lists, `204` and error responses carry none.
- Every `PATCH` and `DELETE` of one versioned resource, except the deletion of the requester's own account (`DELETE /users/me`), requires `If-Match` with one or more entity tags (RFC 9110 list grammar, validation.md §3.1). The `requireIfMatch` middleware runs after `auth`/`isAdmin` and before body/params validation: missing, empty or `*` → `428`; not an entity-tag list → `400` with an `if-match` error key; otherwise it keeps the versions named by the strong tags for `getExpectedVersions`. It performs no DB access. The write proceeds when one of them is the stored version; weak or never-emitted tags name none and answer `412` after the existence check.
- Before the session is checked: `429` of the general limit → `415` → `413` or `400` of the body → `401/403`. The stricter limits of each route and the invitation limit run later, with their route.
- Precedence: `401/403 → 428 → 400 (If-Match) → 400 (body/params) → 404 → 412 → 409 → success`.
- Exceptions to that order for shared locations ([location-sharing.md](location-sharing.md)): a `403` for an action of the owner, for a reminder that an editor did not create, for a finished reminder with a crop that the editor cannot open, or for a completion with an entry that the editor cannot delete, comes after `404` and before `412`. A `409` with `conflictType: differentOwner` also comes before `412`, because reading the record again cannot solve it. It applies to `PATCH /beds/{id}`, `PATCH` and `DELETE /plant-instances/batch` and `POST /plant-instances/transplant`. In the two handovers the `403` of a thing of another owner and the `409` with `sameOwner` come before `412`, for the same reason; `differentOwner` comes after it (§5.2.2).
- Exceptions to the tag rule for shared locations, as constitution 1.18.0 states: a location keeps its tag although `permission` and `ownerUsername` depend on the reader, and its answers carry `Vary: Authorization`. The answer that invites an email carries no tag, because a version would change when the person declines. A transplant whose origin or destination is hidden from the reader carries none, because the tag names the complete entry. The other answers of location sharing carry none either.
- **`[TARGET STATE (Pending [Iteration 67](../../roadmap.md#iteration-67-implement-transactional-batch-save-layout-endpoint))]`** `PUT /beds/{id}/layout` joins this list with the same rules.
- The version-tag helpers live in `apps/agroApi/shared/versionTags.ts` (`setVersionETag`, `ifMatchSchema`, `getExpectedVersions`), so controllers do not import from a middleware.
- Computed reads have no stored version of their own and carry no `ETag`: the weather forecast and history, and a location's anomaly outlook (`GET /locations/{id}/anomaly-outlook`, [location.md §3.1](location.md)), as constitution 1.9.2 states. A tag borrowed from a related resource's version would let a client keep stale content.
- `POST` and `PUT /reminders/{id}/completion` require `If-Match` and answer no `ETag`, because their body holds several resources. The new version is in `reminder.version` ([reminders.md §3.3.1](reminders.md#331-completing-a-reminder-with-its-work)). `DELETE /reminders/{id}/completion` requires `If-Match` too, and answers one reminder, with its `ETag` ([reminders.md §3.3.2](reminders.md#332-undoing-and-correcting-a-completion)). The tag of the three is that of the reminder.
- `GET /reminders/{id}/completion` and `GET /cultivation-log-entries/{id}/deletion-preview` embed other resources and depend on the reader, so they answer no `ETag`.
- CORS exposes `ETag` (`Access-Control-Expose-Headers`) and reflects requested headers, so browsers can send `If-Match`.
- A matching `If-None-Match` on a single-resource `GET` returns `304` with no body. This is accepted framework behavior; no caching headers are added.

---

## 8. IDEMPOTENCY PROTECTION (MUTATIONS) `[TARGET STATE]`

To guarantee resilience against network instability (e.g., poor 3G/4G connectivity in the field) where a mobile client might automatically retry a `POST` request due to a dropped response, the API enforces an idempotency boundary:

- **Target Scope:** All critical state-mutating endpoints (primarily `POST` requests for resource creation like `Events`, `Beds`, and `PlantInstances`) MUST support an `Idempotency-Key` HTTP header.
- **Client Responsibility:**
  1. The client/frontend generates a unique **UUIDv7** for every distinct mutation attempt and attaches it to the `Idempotency-Key` header. Utilizing UUIDv7 guarantees that the idempotency key itself embeds the precise client-side initiation timestamp, aiding in distributed debugging and aligning with the system's chronological ID standardization ([Iteration 3](../../roadmap.md#iteration-3-standardize-uuidv7-generation)).
  2. **Payload Caching (Constraint):** The client MUST cache and reuse the exact original payload for any network retries. It MUST NOT regenerate dynamic fields (like `date` or `timestamps`) on subsequent attempts. Altering the payload during a retry will change its fingerprint and result in a `409 Conflict`.
- **Backend Execution (Atomic Lock Strategy):**
  1. Derive the storage key from the authenticated principal (when available), HTTP method, normalized route, and `Idempotency-Key`, and store a fingerprint of the request payload. **Deterministic Hashing (Constraint):** Before hashing the payload to create this fingerprint, the middleware MUST perform deterministic JSON serialization (e.g., sorting the JSON keys alphabetically). This prevents a `409 Conflict` if the client's HTTP library arbitrarily changes the key order during a retry.
  2. Atomically acquire the scoped lock before executing Domain/Application logic; cache the successful status and response against that scoped key for the configured TTL (e.g., 24 hours), replacing the lock.
  3. If the lock cannot be acquired (indicating a concurrent network retry in the exact same millisecond) or if a cached response already exists, the middleware immediately short-circuits the controller execution. It returns a `409 Conflict` (if still processing or if the payload fingerprint differs) or replays the cached HTTP response only when the operation and payload match exactly, completely bypassing the database and preventing race conditions leading to accidental data duplication (e.g., double-logging a harvest event).

---

## 9. GENERAL RULES

- No business logic in API layer
- No direct domain exposure
- DTOs are mandatory at boundary
- Plant and PlantInstance are strictly separated concepts
- Events are append-only by design
- API acts as translation layer only

---

## 10. CURRENT STATUS

### Implemented

- Plants, Beds: READ + CREATE + PATCH + DELETE
- Families: READ + CREATE + PATCH + DELETE (polymorphic lookups)
- PlantInstances: READ + CREATE + PATCH + DELETE (standalone aggregate with spatial collision check)
- Anomalies: READ + CREATE + PATCH + DELETE (polymorphic lookups, visual SupportResources, confusedWith)
- GardenInputs: READ + CREATE + PATCH + DELETE (polymorphic lookups, structured recipes and dosages)
- User Bookmarks: READ + CREATE + DELETE
- Plant Likes: CREATE + DELETE (atomic counters)
- Auth system: local, Google OAuth, GitHub OAuth, email activation, password reset, roles (`admin`, `collaborator`, `user`)
- Validation middleware: Zod `validateRequest` on every route
- Error handling (structured `errorHandler`)

### Partially designed

- Events system

### Missing / Target State

- SeedBank (seed lots & germination ratio)
- Plant Relations (companion biological graph)
- Reminders & Weather integration (Open-Meteo)

---

## 11. CONTRACT PRINCIPLE

This document defines the external contract of the system.

Any change affecting this module is a breaking change and MUST be versioned.

---

## 12. DEPENDENCY INJECTION & AUTO-WIRING

The system uses **Awilix PROXY MODE** with automated directory scanning and strict validation as the active dependency injection mechanism.

### 12.1 Scanned locations and roles

Paths are relative to the source root (`src/` from source, `dist/src/` from the build). Extensions `{ts,js}`. Only files whose name starts with an uppercase letter are scanned.

| Role                  | Location                                                              | Class rule                  | Registration name         | Lifetime               |
| :-------------------- | :-------------------------------------------------------------------- | :-------------------------- | :------------------------ | :--------------------- |
| `useCase`             | `Contexts/**/application/useCases/`                                   | PascalCase, no role suffix¹ | camelCase                 | per request (`SCOPED`) |
| `controller`          | `apps/agroApi/controllers/**/`                                        | `…Controller`               | camelCase                 | per request (`SCOPED`) |
| `repository`          | `Contexts/**/infrastructure/persistence/**/` (not `Contexts/shared/`) | `Mongo…Repository`          | drop `Mongo`, camelCase   | process (`SINGLETON`)  |
| `queryMapper`         | same as `repository`                                                  | `…QueryMapper`              | camelCase                 | process (`SINGLETON`)  |
| `adapter`             | `Contexts/shared/plugins/`                                            | `…Adapter`                  | drop `Adapter`, camelCase | process (`SINGLETON`)  |
| `environmentArranger` | `shared/infrastructure/persistence/**/…EnvironmentArranger.*`         | `Mongo…EnvironmentArranger` | drop `Mongo`, camelCase   | process (`SINGLETON`)  |

¹ Role suffixes: `Controller`, `Repository`, `QueryMapper`, `Adapter`, `EnvironmentArranger`. A use-case-folder class ending in one of them is misplaced and fails.

**Port-name rule**: only two affixes are ever dropped, the `Mongo` prefix and the `Adapter` suffix. If an implementation's name does not yield its port name this way, rename the class (example: `EncrypterAdapter` → `encrypter`).

### 12.2 Never-registered files & Multi-export rules

- `index.*`, `requestSchemas.*`, `*.test.*`, `*.d.ts`, anything under `interfaces/` or `types/`.
- camelCase files (helpers).
- Exports that are not classes (functions, constants, types).
- **Single component per file convention**: Each scanned file MUST export exactly one primary component class matching the PascalCase file name.
- If a scanned file exports additional classes (passing `isClass`), each exported class is evaluated against the role rule of that location. Any exported class failing the role rule causes container construction to fail with `ContainerWiringError.unrecognizedClass`.

### 12.3 Component shape

```ts
export type CreateBedDependencies = {
  bedRepository: BedRepository; // port type, key = registration name
};

export class CreateBed {
  private readonly bedRepository: BedRepository;

  constructor({ bedRepository }: CreateBedDependencies) {
    this.bedRepository = bedRepository;
  }
}
```

- One object parameter; keys are registration names; only the dependencies used.
- Destructure in the constructor (a missing dependency then fails at resolution with the Awilix resolution path).
- Process-wide components never depend on per-request ones.

### 12.4 Explicit registrations

Only values that are not discoverable classes, each with a one-line reason in `container.ts`:

- `db`: Runtime Mongo database instance connected at start-up
- `DBClient`: Runtime Mongo client connection handle
- `appVersion`: Service release version read from package.json
- `logger`: Contextual root logger instance built by factory
- `bedPersistenceMapper`: Plain persistence mapper without class state
- `familyPersistenceMapper`: Plain persistence mapper without class state
- `plantPersistenceMapper`: Plain persistence mapper without class state

### 12.5 Typed cradle

`src/apps/agroApi/wiring/ContainerCradle.ts` is type-only. Adding a component means adding one line there; the wiring test fails if the cradle and the registrations differ.

### 12.6 Failures

| Mistake                               | Detected                                  | Message names                              |
| :------------------------------------ | :---------------------------------------- | :----------------------------------------- |
| Class matches no rule of its location | Container build (start-up)                | File and class                             |
| Two classes map to the same name      | Container build (start-up)                | Both files and the name                    |
| Dependency nothing provides           | Wiring test / first resolve               | Component and dependency (resolution path) |
| Process-wide depends on per-request   | Wiring test / first resolve (strict mode) | Both components                            |
| Cradle and registrations differ       | Wiring test                               | Missing and extra names                    |

---

## 13. FINAL NOTE

This document defines the external contract of the system.

It does NOT describe internal architecture decisions unless they directly affect the HTTP surface or execution contract.
