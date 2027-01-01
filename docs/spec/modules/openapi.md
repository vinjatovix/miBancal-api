# MODULE: OPENAPI CONTRACT

version: 1.6.0
source-spec: v1.5.0
status: active

---

## 1. PURPOSE

Defines the formal API contract of MiBancal.

This is the **single source of truth for external consumers**.

---

## 2. SCOPE

Includes:

- endpoints specification
- request schemas
- response schemas
- error contracts
- authentication schemes
- query parameter contracts (filters, sorting, pagination)

---

## 3. CORE PRINCIPLE

OpenAPI is the **contract boundary of the system**.

Rules:

- implementation MUST follow spec
- spec MUST NOT depend on implementation
- contract drift is a critical failure

---

## 4. QUERY CONTRACT OWNERSHIP (IMPORTANT)

OpenAPI **does NOT define query semantics**.

The filtering, sorting, and pagination system is defined in:

> **Query DSL Contract v1.5.0**

Rules:

- filter operators (eq, contains, has, hasAny, etc.) are defined in Query DSL Contract v1.5.0
- sort semantics are defined in Query DSL Contract v1.5.0
- pagination semantics are defined in Query DSL Contract v1.5.0
- OpenAPI ONLY describes the transport shape (how queries are passed via HTTP)

OpenAPI is an **external mapping of the Query DSL**, not its definition.

---

## 4.1 POPULATED RELATION SCHEMAS (oneOf Polymorphism) `[CURRENT STATE (Done in [Iteration 18](../../roadmap.md#iteration-18-implement-cqrs-read-only-bypass-for-catalog))]`

- To support JSON:API relation populating dynamically (e.g., embedding the Family relation in the `family` field on Plant) without breaking OpenAPI static validation, the contract representation of optionally populated fields MUST use the **polymorphic `oneOf` keyword**.
- For example, a Plant's `family` schema is defined as:
  ```yaml
  # PlantIdentityView (response only; CreatePlant keeps PlantIdentity)
  family:
    oneOf:
      - $ref: '#/components/schemas/RequiredShortText' # the family id
      - $ref: '#/components/schemas/FamilySummary' # id, name, slug only
  ```
- **Published (Iteration 18)**: `FamilySummary` (`additionalProperties: false`, required `id`, `name`, `slug`) and the response-only `PlantIdentityView` are in `openapi.yaml`; `Plant.identity` points at `PlantIdentityView`, so requests still accept only a plain id. Since [Iteration 19](../../roadmap.md#iteration-19-support-jsonapi-sparse-fields-in-query-parser) the summary is sent with `include=family`; otherwise the plain id.
- **Read-only response fields (Iteration 18)**: `Plant` and `Family` now declare `metadata` (and plant `status`, `deletedAt`) as `readOnly`. The API already sent them; declaring them lets the strict output check keep them.
- **`500` declared on every operation**: the shared `InternalServerError` response (`{ message }`, always a generic message) covers unexpected failures and stored data that breaks the contract (the output check fails closed). Every acceptance scenario that answers `500` asserts it against the contract.
- This directly aligns with the Zod Union implementation strategy (`z.union`) in the validation layer.

---

## 5. SPEC STRATEGY

### 5.1 Approach

Hybrid model:

- manually defined base spec
- optionally extended via tooling (future)

---

### 5.2 Versioning strategy

Current:

- versioning handled via URL prefix (/api/v1)
- OpenAPI server block does not enforce versioning

Future:

- possible migration to server-based versioning if v2 diverges
- potential introduction of semantic API versions per domain

---

### 5.3 Version preconditions

- `components.headers.ETag`: strong tag `"<version>"`, declared (required) on the success responses that always answer one full versioned resource. `components.headers.ReadETag` is its optional form, for tags that may carry a counter and for reads that leave the tag out when they use `fields` or `include`.
- `components.parameters.IfMatch`: required header on every `PATCH` and `DELETE` of one versioned resource, except `DELETE /users/me`. Its description and documentation pattern follow the RFC 9110 entity-tag list grammar (validation.md §3.1): lists accepted; weak or never-emitted tags → `412`; not a list → `400`; missing, empty or `*` → `428`.
- `components.responses.PreconditionFailedError` (`412`) and `PreconditionRequiredError` (`428`) on those writes; `NotModified` (`304`) and `components.parameters.IfNoneMatch` on every `GET` that sends an `ETag` (accepted framework behavior).
- `ConflictError` (`409`) documents business-rule conflicts only.
- `differentOwner` joins the `conflictType` values of `BedUpdateConflictError` and `SpatialConflictError`; it is answered before `412`.
- `sameOwner` exists only in `BedHandoverConflictError` and `CropHandoverConflictError`, the `409` of the two handovers ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)); it is answered before `412`.
- **`[TARGET STATE (Pending [Iteration 67](../../roadmap.md#iteration-67-implement-transactional-batch-save-layout-endpoint))]`** `PUT /api/v1/beds/:id/layout` MUST declare `IfMatch`, `412`, `428` and the `ETag` response header.
- The acceptance contract step validates response headers as well as bodies, so a missing or malformed `ETag` fails the scenario.

---

### 5.4 Tooling

Current:

- OpenAPI 3.0 specification
- Swagger UI for documentation and manual testing

Future:

- tsoa (TypeScript decorators)
- zod-openapi bridge (if schema migration happens)

---

## 6. COVERED RESOURCES

### 6.1 Plants

#### Plants Endpoints

- POST /api/v1/plants (implemented for `admin`, `collaborator` role is `[TARGET STATE (Pending [Iteration 31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware))]`)

_(Note: In Phase 2 - Social Catalog, we introduce the collaborator role)_

- GET /api/v1/plants (public)
- GET /api/v1/plants/:id (public)
- PATCH /api/v1/plants/:id (implemented for `admin`, `collaborator` role is `[TARGET STATE (Pending [Iteration 31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware))]`)
- DELETE /api/v1/plants/:id (implemented for `admin`, `collaborator` role is `[TARGET STATE (Pending [Iteration 31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware))]`)

#### Query parameters (transport layer only)

`filter`, `sort` and `pagination` are `deepObject` parameters referencing per-resource components (since [Iteration 14](../../roadmap.md#iteration-14-migrate-beds-and-query-dsl-to-zod)): `PlantListFilter` (every plant field with the operators of its type, one operator per field), `PlantListSort` (`name`, `scientificName`) and the shared `ListPagination` (`page` ≥ 1, `1 ≤ limit ≤ 100`, defaults 1 / 25). Shared operator shapes: `TextFieldFilter`, `TextListFieldFilter`, `RangeFieldFilter`, `FilterText`, `FilterTextList`. Any other query key → `400`. Semantic rules are defined in Query DSL Contract v1.5.0.

Sparse fields and includes `[CURRENT STATE (Done in [Iteration 19](../../roadmap.md#iteration-19-support-jsonapi-sparse-fields-in-query-parser))]`: reusable parameters `PlantFields` / `FamilyFields` (`fields`, `deepObject`, one property for the route's own type, `additionalProperties: false`) on the four catalog `GET` routes, and `PlantInclude` (`include`, `form`, `explode: false`, `enum: [family]`) on the two plant `GET` routes. Tailored bodies are described by `PlantFieldset` / `FamilyFieldset` (same properties as `Plant` / `Family`, only `id` required, so `slug` is required in `Plant` and optional in `PlantFieldset`); the description of `PlantFields` names every field that `fields[plants]` accepts; the `200` bodies and page items are `anyOf: [Plant, PlantFieldset]` / `anyOf: [Family, FamilyFieldset]`, full schema first (`oneOf` cannot be used: a full body matches both). `Plant` requires `knowledge` and `PlantFieldset` does not, and `knowledge` always holds a complete `rootSystem`. `Plant.phenology` is the `PlantPhenology` component, shared by both. The single reads reference the `ReadETag` header (absent with `fields` or `include`). Semantic rules are defined in Query DSL Contract §7.

Primary image `[CURRENT STATE (Done in [Iteration 19b](../../roadmap.md#iteration-19b-expose-primary-plant-image-as-a-first-level-field))]`: `Plant` and `PlantFieldset` gain `image`, a plain `$ref` to a new `PlantImage` component (`url` required, absolute `http(s)` as in `PlantResource`; optional `title`, `source`; `additionalProperties: false`; its description states it is read-only). It is not nullable: every plant has an image. A first version used `type: object` + `allOf` + `nullable`, which a strict OpenAPI 3.0.3 validator reads as rejecting `null` anyway, since `allOf` still applies. `image` is required in `Plant` (always sent) and optional in `PlantFieldset` (it depends on `fields`, but when sent it is an object), and is listed among the `fields[plants]` names in the `PlantFields` description. `CreatePlant` and `UpdatePlant` do not declare it, so it is rejected as an unknown field. `CreatePlant.knowledge` requires `resources` and its description states that one entry must be of type `image` (OpenAPI 3.0 has no `contains`); `UpdatePlant` describes that `resources: null` or a list without an image → `400` at `knowledge.resources`. `PlantResource.type` is a `$ref` to the `PlantResourceType` enum (`image`, `article`, `video`), no longer `RequiredShortText` (decided in the 19b review, 2026-10-11).

Not yet accepted:

```yaml
parameters:
  - name: Idempotency-Key
    in: header
    required: false # (Mandatory for critical POST requests)
    schema:
      type: string
      format: uuid
    description: |
      `[TARGET STATE]` A client-generated UUID used to prevent duplicate operations during network retries. 
      Required for state-mutating POST endpoints.
```

---

#### Optional Sowing Schema Alignment `[CURRENT STATE (Done in [Iteration 35](../../roadmap.md#iteration-35-make-plant-sowing-block-optional))]`

The external API contract in `src/apps/agroApi/openapi/openapi.yaml` reflects the optional sowing block:

- **PlantPhenology / CreatePlant:** `sowing` is no longer in the `required` array (the property still references `PlantSowing`); a create body may omit it entirely and the response omits the key when absent (never `null`), so sterile or vegetatively propagated plants (such as Russian Comfrey) validate against the contract in E2E and contract testing.
- **UpdatePlant:** `phenology.sowing` is `nullable: true` with all sub-fields optional — `null` clears the block, a partial object merges when sowing exists, a full valid block is required when adding it, and an absent key keeps the stored value. The `PlantSowing` component itself is unchanged.

---

### 6.2 Families

#### Families Endpoints

- POST /api/v1/families (implemented for `admin`, `collaborator` role is `[TARGET STATE (Pending [Iteration 31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware))]`)
- GET /api/v1/families (public)
- GET /api/v1/families/:idOrSlug (public - supports polymorphic lookup by ID or Slug)
- PATCH /api/v1/families/:idOrSlug (implemented for `admin`, by id or slug; authorization for the `collaborator` role is pending `[TARGET STATE (Pending [Iteration 31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware))]`)
- DELETE /api/v1/families/:idOrSlug (completely pending `[TARGET STATE (Pending Iterations [31](../../roadmap.md#iteration-31-introduce-collaborator-role-in-auth-middleware) & [32](../../roadmap.md#iteration-32-implement-deletefamily-and-enable-polymorphic-lookups-for-family-mutations))]`, including administrative DELETE use case, controller, routing, and collaborator authorization)

#### Query parameters (transport layer only)

`FamilyListFilter` (`id` identifier; `slug`, `name`, `scientificName` text; `aliases` list of text), `FamilyListSort` (`name`, `scientificName`, `slug`) and `ListPagination`, as for plants (see Query DSL Contract v1.5.0).

---

### 6.3 Beds (user)

#### Beds Endpoints

- POST /api/v1/beds
- GET /api/v1/beds
- GET /api/v1/beds/:id
- PATCH /api/v1/beds/:id
- DELETE /api/v1/beds/:id
- POST /api/v1/beds/:id/handover ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)): gives a container or a seedbed with its crops to a garden of another person; `201` with the new bed and its `ETag`
- POST /api/v1/beds/:id/layout/validate `[TARGET STATE (Pending [Iteration 66](../../roadmap.md#iteration-66-implement-stateless-layout-simulation-endpoint))]`
- PUT /api/v1/beds/:id/layout `[TARGET STATE (Pending [Iteration 67](../../roadmap.md#iteration-67-implement-transactional-batch-save-layout-endpoint))]`

#### Schemas

- `Bed` (response; `name` and `depth` always present; optional `position`, `rotation`, `environment` and `bedType`, each present only when the bed holds it, never `null`)
- `CreateBed`: `id` (UUID), `name` (`RequiredShortText`), `width`/`height`/`depth` (`BedDimension`: JSON number > 0), optional `environment` (`BedEnvironment`) and `bedType` (`BedType`), `null` rejected; `additionalProperties: false`
- `UpdateBed`: any of `name`, `width`, `height`, `depth`, `position` (object `{ x, y }` or `null`), `rotation` (`0–359` or `null`), `environment` and `bedType` (a value sets or replaces, `null` clears, omitted keeps); `{}` is a no-op; no `plantInstances`; `additionalProperties: false`
- `HandOverBedRequest`: `{ locationId, handedOverAt }`, `additionalProperties: false`, so a position is refused
- `BedEnvironment`: `outdoor` | `greenhouse` | `indoor` (exact match). Absent on a bed means outdoors, not stated
- `BedType`: `in_ground` | `raised_bed` | `container` | `seedbed` (exact match). Absent means no stated type
- `BedId` path parameter (`format: uuid`); `GET /beds` and `GET /beds/{id}` declare `400`

---

### 6.3bis Locations (user) `[DELIVERED (Iteration 29 & Feature 052)]`

#### Locations Endpoints

- POST /api/v1/locations
- GET /api/v1/locations
- GET /api/v1/locations/:id
- PATCH /api/v1/locations/:id
- DELETE /api/v1/locations/:id
- GET /api/v1/locations/:id/layout
- GET /api/v1/locations/:id/anomaly-outlook (Iteration 84g)
- PATCH /api/v1/locations/:id/layout
- POST /api/v1/locations/:locationId/greenhouses (Iteration 58c)
- GET /api/v1/locations/:locationId/greenhouses
- GET /api/v1/locations/:locationId/greenhouses/:id
- PATCH /api/v1/locations/:locationId/greenhouses/:id
- DELETE /api/v1/locations/:locationId/greenhouses/:id

#### Schemas

- `Location` (response; includes `permission` and, for an editor, `ownerUsername`, `name`, geographic attributes, `northAngle`, `canvasDimensions`; `latitude`, `longitude` and `northAngle` are omitted when unset, never `null`; `version` always present and equal to the `ETag` of single-resource responses, so list items carry it too)
- `CreateLocation`: `name` (`RequiredShortText`), optional `latitude` and `longitude` (both or neither), `northAngle` (0–359), `canvasDimensions` (`{ width, height }`); `additionalProperties: false`
- `UpdateLocation`: JSON Merge Patch; fields `null` unsets, omitted leaves unchanged; accepts `northAngle` and `canvasDimensions`; `additionalProperties: false`
- `LocationSummary`: lightweight projection for embedding in related resources (`id`, `name`, and `latitude` and `longitude` only when set, never `null`)
- `LocationLayoutResponse`: the location (`id`, `name`, `version`, and `northAngle` only when set), its placed beds and its unplaced beds; no `companionGraph` ([Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out)). `PlacedBedSummary.crops` (required) lists the bed's active crops as `LayoutCrop` (`id`, `plantId`, `position` only when set, `growthStatus`, `version`, and the required `enteredAt` of [Iteration 84x](../../roadmap.md#iteration-84x-the-day-each-crop-entered-its-bed-in-the-location-layout), the earliest `CropEndDay` a `harvested` or `dead` removal accepts, and the optional `seedLotId` and `holeId` of [Iteration 58f](../../roadmap.md#iteration-58f-sowing-hole-and-seed-lot-in-the-location-layout); `additionalProperties: false`), seedbeds included; `UnplacedBedSummary` carries no crops. `PlacedBedSummary` and `UnplacedBedSummary` carry an optional `bedType` only when the bed states one. The `ETag` is `"<locationVersion>-<digest>"` (`"<locationVersion>"` without beds), the digest moving with any bed or greenhouse of the location or listed crop; it stays a valid `If-Match` for the layout write. It also lists `greenhouses`, and bed summaries carry `environment` when the bed holds one
- `AnomalyOutlook`: tagged union on `status` (`unavailable` | `available`) with one `EmergenceWindow` per pest model and one `WeatherRiskEntry` (days marked `WeatherRiskDay` with `inSeason` and, with criteria, `infection`; runs as `InfectionEvent`) per disease or pest with a risk season (Iteration 84aa, replacing the favourable-conditions entries of Iteration 84h); no `ETag`
- `LayoutPlacementItem` (`id`, nullable `position`, optional `rotation`) and `UpdateLocationLayout` (`{ beds, greenhouses }`): body of `PATCH /api/v1/locations/:id/layout`; `LayoutConflictError` its `409`
- `Greenhouse`, `GreenhouseShape`, `CreateGreenhouse`, `UpdateGreenhouse`, `GreenhouseListResponse`, `GreenhouseSummary` (in the layout)

---

### 6.3ter Location sharing (user) (Delivered — [Iteration 94](../../roadmap.md#iteration-94-share-a-location-with-another-user))

#### Location sharing endpoints

- POST /api/v1/locations/:id/invited-emails (`202`, the same for every email; `429` after 10 requests in 24 hours)
- GET /api/v1/locations/:id/invited-emails
- DELETE /api/v1/locations/:id/invited-emails/:invitedEmailId
- GET /api/v1/locations/:id/editors
- DELETE /api/v1/locations/:id/editors/:editorId
- DELETE /api/v1/locations/:id/editors/me
- GET /api/v1/location-invitations
- POST /api/v1/location-invitations/:id/accept
- POST /api/v1/location-invitations/:id/decline

#### Location sharing schemas

- `InviteToLocation`, `InvitationRequestAccepted`, `InvitedEmail`, `LocationEditor`, `LocationInvitation` (the last three also paginated), `GrantedLocationAccess`; `InvitationConflictError` and `AcceptInvitationConflictError` for the `409`
- `ExportedSharedLocation`, `ExportedReceivedInvitation`, `ExportedLocationEditor`, `ExportedInvitedEmail` (personal data export)
- the `429` of the invitation limit uses the shared `TooManyRequestsError` (§7), as the `429` of every other operation

---

### 6.4 PlantInstances (user) `[TARGET STATE (Pending Iterations [20](../../roadmap.md#iteration-20-extract-plantinstance-into-standalone-collection) & [56](../../roadmap.md#iteration-56-build-2d-euclidean-proximity-calculator))]`

PlantInstances are managed as standalone aggregates associated with a specific Bed via query and path references.

- POST /api/v1/plant-instances
- GET /api/v1/plant-instances?bedId={bedId}
- GET /api/v1/plant-instances/{id}
- PATCH /api/v1/plant-instances/{id}
- DELETE /api/v1/plant-instances/{id}
- POST /api/v1/plant-instances/transplant ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)): batch move of up to 1000 crops across beds and locations; `200` with the crops in request order
- POST /api/v1/plant-instances/handover ([Iteration 94c](../../roadmap.md#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden)): gives up to 1000 crops to beds of one other person; `201` with the new crops in request order

#### Schemas

- PlantInstance
- CreatePlantInstanceRequest
- UpdatePlantInstanceRequest
- PlantInstanceResponse
- `CalendarDate`: `type: string`, `format: date`, `YYYY-MM-DD`, a real day ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates))
- `TransplantPlantInstancesRequest` / `TransplantPlantInstanceItem`: `{ transplantedAt, items: [{ id, version, bedId, position? }] }`, 1–1000 items, `additionalProperties: false`
- `HandOverPlantInstancesRequest` / `HandOverPlantInstanceItem`: `{ handedOverAt, items: [{ id, version, bedId, position? }] }`, 1–1000 items, `additionalProperties: false`
- `CropArrival`: read-only `{ arrivedAt, sownAtEstimated? }`, optional in every crop response and in the export
- `CropEndReason` is for the removal and keeps five values. `StoredCropEndReason` (export) and `CropStayEndReason` (history) add `handed_over`
- `TransplantRecord`: read-only `{ transplantedAt, fromBedId, fromLocationId?, toBedId, toLocationId? }`

Crop dates ([Iteration 74](../../roadmap.md#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)): placement (single and every batch item) requires `sownAt` (`CalendarDate`, future days allowed); updates (single and batch item) accept it but never `null`; `PlantInstanceResponse` requires `sownAt` and carries a read-only `transplantedAt` (the latest move) and `transplants` (the moves, oldest first, `minItems: 1`) only once the crop has been transplanted ([Iteration 75](../../roadmap.md#iteration-75-transplant-between-beds-and-locations)); `transplants` is refused as an unknown field on every write, and a corrected `sownAt` may not be later than the first transplant. `plantedAt` no longer exists and, like `transplantedAt`, is refused as an unknown field on every write. The list sorts with `sort[sownAt]=asc|desc` (default `desc`, ties broken by crop id); `sort[plantedAt]` → `400`. `growthStatus` has no fixed default in the contract: an omitted value becomes `seeded` in a `seedbed` and `planted` elsewhere.

---

### 6.5 Auth / Users

- POST /api/v1/auth/register
- POST /api/v1/auth/login
- POST /api/v1/auth/refresh
- POST /api/v1/auth/logout
- POST /api/v1/auth/logout/all
- POST /api/v1/auth/google
- POST /api/v1/auth/activate
- POST /api/v1/auth/update

---

### 6.6 Cultivation log & Agenda (user) `[DELIVERED ([Iteration 72](../../roadmap.md#iteration-72-expose-endpoints-to-record-list-and-delete-cultivationlog-entries), [Iteration 72f](../../roadmap.md#iteration-72f-more-kinds-of-work))]`

- record, read, list and delete the entries of [cultivation-logs.md](cultivation-logs.md)
- an entry is not edited through HTTP endpoints: there is no `PATCH` and no `PUT`, and both answer `404`. Sowings and plantings of bought seedlings follow the crop and are updated exclusively by the application

#### Endpoints

- POST /api/v1/cultivation-log-entries
- GET /api/v1/cultivation-log-entries
- GET /api/v1/cultivation-log-entries/:id
- DELETE /api/v1/cultivation-log-entries/:id (no `If-Match`), with the optional query parameter `reopenReminders` (boolean, `false` by default)
- GET /api/v1/cultivation-log-entries/:id/deletion-preview (no `ETag`)
- Reminders endpoints (`/api/v1/reminders`): POST, GET, GET /:id, PATCH /:id, DELETE /:id, and GET, POST, PUT and DELETE /:id/completion. `PATCH` completes or dismisses a reminder and records nothing. `POST /:id/completion` (`If-Match`, answer without `ETag`) completes it and records its work. `GET` reads that work, `PUT` replaces it (`If-Match`, answer without `ETag`) and `DELETE` undoes it (`If-Match`, answers the reminder with its `ETag`)

#### Query parameters

- `CultivationLogFilter`: `type`, `scope`, `bedId`, `plantInstanceId`, `permission`, each with `eq` or `in`, and `date` with `gte`, `lte` or both. `plantInstanceId` also finds the crop sets of sowings, thinnings, transplants and prickings out
- `CultivationLogSort`: `date` only, `desc` by default
- `CultivationLogCursorPagination`: `limit` (1 to 100, default 25) and `cursor`. It has no `page`, and `ListPagination` is not used

#### Request and response schemas

- `RecordCultivationLogEntryRequest` and `CultivationLogEntry`: `oneOf` with one schema per type and `type` as discriminator (`RecordCultivationLogWateringRequest`…, `CultivationLogWateringEntry`…). The requests are of the eleven types that a person can record: `watering`, `fertilization`, `pruning`, `harvest`, `treatment`, `transplant`, `recovery`, `weeding`, `mulching`, `staking` and `soilPreparation`. Each one fixes the value of `type` and the form of `details` (`weeding` and `staking` have none), and only `harvest` and `pruning` know `plantId`
- `CultivationLogEntry` response properties (`[DELIVERED (Iteration 72b, 72f)]`): entries expose immutable snapshot fields captured at recording time: `bedName` (string, the name of the bed when recorded), `locationId` (UUID string, location of the bed), and `cropsSnapshot` (array of `{ plantInstanceId: UUID, plantId: UUID }` mapping the crop and species involved). These survive bed and crop deletion so frontends can render historical context without reading deleted entities.
- `recordedBy`: optional, the username of whoever recorded the entry or `deleted-account-holder`. `permission` (`LocationPermission`: `owner` or `editor`) is required in the items of the list and absent elsewhere ([Iteration 94b](../../roadmap.md#iteration-94b-shared-work-log-reminders-and-alerts))
- `CultivationLogTransplantEntry.details` and `CultivationLogPrickingOutEntry.details` require at least one of `fromBedId` and `toBedId`, because an editor can see only one side. The transplant request requires both
- Automatic entries: `CultivationLogHandoverEntry`, `CultivationLogSowingEntry`, `CultivationLogSeedlingPlantingEntry`, `CultivationLogThinningEntry`, `CultivationLogPrickingOutEntry`. They have no request schemas under `POST /api/v1/cultivation-log-entries`, as they cannot be recorded by hand (refused `400` with `errors.type`)
- `CultivationLogPage`: `data` and `pagination` (`CultivationLogPageInfo`: `limit`, and `nextCursor` only when more entries follow)
- the request of a `transplant` is always about one crop: it requires `plantInstanceId` and has no `bedId`. Its entry holds the destination as `bedId`, and is about one crop (`instance`) or several of one species (`crops`), as the application writes it from a move ([Iteration 72i](../../roadmap.md#iteration-72i-one-log-entry-for-the-plants-transplanted-together))
- `POST` and the read by id send `ETag` with the instant of recording in milliseconds. It gains `-<version>` when updated (such as a sowing or a planting whose crops changed, or author erasure), and an entry with a hidden side has no tag. A matching `If-None-Match` on the read by id answers `304`
- scope `crops` ([Iteration 72d](../../roadmap.md#iteration-72d-log-entries-for-a-set-of-crops), [Iteration 72f](../../roadmap.md#iteration-72f-more-kinds-of-work)): the requests of every type but `transplant` accept `bedId` with `plantInstanceIds` (1 to 1000 UUIDs, `uniqueItems`), and their entries hold `plantInstanceIds` exactly with that scope. The entries of `sowing`, `seedlingPlanting`, `thinning` and `prickingOut` have only this scope, also for one crop. The transplant entries have the scopes `instance` and `crops`, and the handover entries `bed` and `instance`. `plantInstanceId` of the filter also finds the sets that hold the crop. The refusals and their keys are in [cultivation-logs.md](cultivation-logs.md) §4.1
- **Completion of a reminder** ([Iteration 80b](../../roadmap.md#iteration-80b-completing-a-reminder-records-the-work), [reminders.md §3.3.1](reminders.md#331-completing-a-reminder-with-its-work)): `CompleteReminderRequest` is a `oneOf` of nine schemas with `type` as discriminator (`CompleteWateringReminderRequest`…), one for each type that records work. Their `details` are the schemas of the log, and a harvest has `harvests` (1 to 50 `ReminderSpeciesHarvest`). `date` is a `ReminderWorkDay`. `CompletedReminder` holds `reminder`, `entries` (1 to 50 `CultivationLogEntry`) and `nextReminders`
- **Undo and correction** ([Iteration 80c](../../roadmap.md#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together), [reminders.md §3.3.2](reminders.md#332-undoing-and-correcting-a-completion)): `ReminderCompletion` holds `undo` (`undoable`, `forbidden` or `notRecorded`) and `entries` (0 to 50). `PUT /:id/completion` takes `CompleteReminderRequest` and answers `CompletedReminder`, as the `POST`. `EntryDeletionPreview` holds `reopenableReminders` (`Reminder`)
- **Agenda / Reminders schemas**: `ReminderType` has 14 types (7 new: `weeding`, `mulching`, `staking`, `soilPreparation`, `thinning`, `prickingOut`, `sowing`). A `sowing` accepts only the scope `bed`: with crops it answers `400`, on `scope` in a `POST` and on `type` in a `PATCH`. The others accept `bed` and `crops`. A `thinning` can stay pending with crops already removed ([reminders.md §6](reminders.md#6-cascading-invalidation-rules))

#### Schemas shared with the personal data export `[DELIVERED (Iteration 70, 72f)]`

- ExportedCultivationLogEntry, CultivationLogScope, CultivationLogType, CultivationLogNotes
- `ExportedSharedCultivationLogEntry`: the entries of the user in the gardens of others, without the names of the garden
- `ExportedCultivationLogEntry.plant` (Iteration 71): a `CatalogPlantReference`, present only on a bed entry that names a species; not required
- `plantInstanceIds` in both exported entries: the crops of a set, present only with scope `crops`
- CultivationLogDetails (`oneOf`, one schema per form of the details): CultivationLogWateringDetails, CultivationLogFertilizationDetails, CultivationLogPruningDetails, CultivationLogHarvestDetails, CultivationLogTreatmentDetails, CultivationLogTransplantDetails (also for `prickingOut`), CultivationLogRecoveryDetails, CultivationLogHandoverDetails, CultivationLogMulchingDetails, CultivationLogSoilPreparationDetails, CultivationLogSeedlingPlantingDetails. `weeding`, `staking`, `thinning` and `sowing` have no details
  - `CultivationLogTreatmentDetails.target` specifies the biological target fought (`pest`, `fungus`, `disease`). When `anomalySlug` is provided, `target` must be compatible with the anomaly's category: `pest` allows only `pest`; `disease` allows `fungus` or `disease`; `disorder` allows any target (`pest`, `fungus`, `disease`). Incompatible targets return HTTP 400 (`details.target`).
- LoggedProduct (`oneOf` LoggedCatalogProduct, LoggedNamedProduct), LoggedAmount, LoggedConcentration

---

### 6.7 Knowledge `[DELIVERED (Iterations 39, 40 & 41)]`

- anomalies (unifies pests, diseases, disorders)
  - POST /api/v1/anomalies (admin | collaborator)
  - GET /api/v1/anomalies (public)
  - GET /api/v1/anomalies/:id (public)
  - PATCH /api/v1/anomalies/:id (admin | collaborator)
  - DELETE /api/v1/anomalies/:id (admin | collaborator)
  - remedies: `include=remedies` on both reads embeds each linked garden input; `filter[remedy][eq|in]=<garden-input slug>` on the listing finds the anomalies that link it (replaces the planned `GET /api/v1/anomalies/:id/treatments`, [Iteration 41](../../roadmap.md#iteration-41-map-therapeutic-links-in-anomaly-documents))
  - risk season and infection criteria (Iteration 84aa, replacing the `favourableConditions` block of Iteration 84h): optional `riskSeason` (`RiskSeason`, `MeanTemperatureBand`) on diseases and pests and `infectionCriteria` (`InfectionCriteria`) on diseases holding a season, on create, merge patch and every read, also as sparse fields; the former key is refused as unknown
- garden-inputs (unifies remedies, treatments, repellents, organic fertilizers)
  - POST /api/v1/garden-inputs (admin | collaborator)
  - GET /api/v1/garden-inputs (public)
  - GET /api/v1/garden-inputs/:id (public)
  - PATCH /api/v1/garden-inputs/:id (admin | collaborator)
  - DELETE /api/v1/garden-inputs/:id (admin | collaborator)

---

### 6.8 Plant Relations `[TARGET STATE (Pending [Iteration 37](../../roadmap.md#iteration-37-implement-plantrelation-aggregate-and-repository))]`

- plant relations graph
  - POST /api/v1/plant-relations (admin | collaborator)
  - GET /api/v1/plant-relations (public)
  - GET /api/v1/plant-relations/:id (public)
  - PATCH /api/v1/plant-relations/:id (admin | collaborator)
  - DELETE /api/v1/plant-relations/:id (admin | collaborator)

---

### 6.9 Seed Bank (user) (Delivered — [Iteration 52](../../roadmap.md#iteration-52-seed-lots-sowing-holes-and-germination-ratio))

#### Seed Bank Endpoints

- POST /api/v1/seed-lots
- GET /api/v1/seed-lots (paginated, filter by plantId and by locationId)
- GET /api/v1/seed-lots/:id
- PATCH /api/v1/seed-lots/:id
- DELETE /api/v1/seed-lots/:id
- GET /api/v1/seed-lots/:id/germination-ratio (ratio per lot and per batch; `include=holes` adds the per-hole breakdown; no `ETag`)

#### Schemas

- SeedLot, SeedLotOrigin, CreateSeedLot, UpdateSeedLot, SeedLotListFilter, SeedLotListSort
- SeedLotGerminationRatio, GerminationBatch, GerminationCounts, HoleGermination, SeedsWithoutHole (flat objects rather than `allOf`, so `additionalProperties: false` holds on each)
- ExportedSeedLot (personal data export)
- Crop schemas gain `seedLotId`, `holeId` (placement only) and `germinatedAt`; `CropEndReason` gains `not_germinated` and `thinned`

---

## 7. ERROR CONTRACT

OpenAPI MUST define:

- ApiErrorResponse
- status code mapping
- field-level validation errors

**Shared refusals.** Every operation MUST declare these four statuses, each one only with a `$ref` to its shared response. There are no exceptions, because the API can give these refusals before it chooses the operation:

| Status | Shared response             | Cause                                                                    |
| ------ | --------------------------- | ------------------------------------------------------------------------ |
| `400`  | `ValidationError`           | a malformed request, or a body that cannot be read (§7.1)                |
| `413`  | `PayloadTooLargeError`      | a body over the size limit, or a form with more than 1000 fields         |
| `415`  | `UnsupportedMediaTypeError` | a compression or a character set that the API cannot read                |
| `429`  | `TooManyRequestsError`      | a limit of requests by address, by account or of invitations was reached |

- `tests/apps/agroApi/openapi/sharedRefusals.test.ts` checks the rule. It names each gap as `METHOD path status`, for example `GET /api/v1/health 415`.
- `TooManyRequestsError` describes `Retry-After` and the four `RateLimit-…` headers as optional. The invitation limit sends no `Retry-After`, and the `RateLimit-…` headers of its answer describe the general limit.
- The descriptions of the shared responses MUST be valid for any operation. Advice for one operation, such as splitting a batch after a `413`, goes in the description of that operation.

A path or method the API does not serve (the root `/` included, `OPTIONS` excluded) MUST answer `404` with the `ApiErrorResponse` body `{ "message": "Not found" }` and a JSON content type, never an HTML page or a text that names the framework. This rule is stated here and is not listed per path in `openapi.yaml`, because unknown paths cannot be listed there. A method that a real path does not accept (for example `PATCH` on a cultivation log entry) MUST answer the same `404`, not `405`.

After 10 such requests from one address in 15 minutes, the API MUST answer `429` with the `ApiErrorResponse` body to that address until the window ends, on every path. A request with an `Origin` of the web application, and the reading of `/api/v1/health`, `/favicon.ico` and `/robots.txt`, neither count nor are refused. The limit is described in [observability-pipeline.md](observability-pipeline.md).

Under `/docs`, the API MUST serve only the documentation, and only to `GET` and `HEAD`: `/docs/` (`/docs` redirects to it), `swagger-ui.css`, `swagger-ui.css.map`, `swagger-ui-bundle.js`, `swagger-ui-standalone-preset.js`, `swagger-ui-init.js`, `favicon-32x32.png` and `favicon-16x16.png`. Any other path there is a path that the API does not serve.

---

### 7.1 Validation error behavior (Validation & Error Contract alignment)

Validation errors MUST be represented as a consistent flat dictionary where keys are full dot-notation field paths and messages are stable, clean, and idiomatic strings provided natively by Zod:

```json
{
  "message": "Validation error",
  "errors": {
    "identity.name.primary": "Invalid input: expected string, received undefined",
    "id": "Invalid UUID",
    "traits.spacingCm.min": "Invalid input: expected number, received string"
  }
}
```

Rules:

- error keys MUST be full field paths in dot-notation
- error messages MUST be stable and deterministic across environments
- no runtime value leakage or internal framework details should be exposed in validation messages
- OpenAPI MUST define this structure exactly
- system MUST safely handle invalid URI encoding without exposing raw URIError stack traces
- a request body over the size limit (`JSON_BODY_LIMIT` or `URL_ENCODED_BODY_LIMIT`, 1 MB by default) and a form with more than 1000 fields MUST answer `413` (`PayloadTooLargeError`), never `500`
- a body with an unsupported compression or character set MUST answer `415` (`UnsupportedMediaTypeError`), never `500`
- a refusal given while the body is read (`400`, `413`, `415`) MUST use a fixed message for each cause under `errors.body`. It MUST NOT repeat content of the body, the received name of the compression or of the character set, or a message or code of a library (causes in [api-layer.md §6](api-layer.md#6-error-contract))
- on routes validated with `validateRequest` (validation.md §3.2), three messages are fixed by the API instead of Zod: `"Unknown field"` (one entry per unknown field), `"Invalid format"` (a failed `.regex()` check whose message would reveal the pattern) and the `_truncated` entry added when there are more than 20 field errors; keys have no request-part prefix, the root of a part uses the part name, and keys are cut to 64 characters ending with `…` (full rules in validation.md §5). The `ValidationError.errors` description in `openapi.yaml` documents these rules; its schema shape does not change

---

### 7.2 Empty response handling (204)

For endpoints returning **204 No Content**:

- response body MUST be empty
- OpenAPI SHOULD NOT define a response schema for 204 OR MUST define `content: {}`

(This aligns with current contract validator behavior in tests)

---

## 8. TESTING INTEGRATION

- contract tests validate OpenAPI compliance
- E2E tests MUST match spec
- every operation MUST declare the four shared refusals (§7), and an acceptance scenario sends a broken, an oversized and an unsupported body to every operation
- no endpoint exists without OpenAPI definition
- validation error shape MUST be covered by contract tests when finalized
- query parameter behavior MUST be validated via contract tests when defined

---

## 9. EVOLUTION RULES

- every new endpoint MUST first exist in OpenAPI
- every new query capability MUST be defined here BEFORE implementation
- breaking changes require version bump
- backward compatibility preferred

---

## 10. FINAL NOTE

OpenAPI becomes the **external transport contract layer of MiBancal**, while Query DSL Contract v1.5.0 defines the actual semantics of querying.
