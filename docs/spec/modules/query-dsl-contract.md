# MODULE: QUERY DSL CONTRACT

version: 1.5.0
source-spec: v1.5.0
status: formalized (derived from feature tests + QueryOptions implementation)

---

## 1. PURPOSE

Defines the canonical Query Language used across MiBancal.

This module specifies how external query parameters are translated into structured QueryOptions used by the application layer.

It is the **semantic contract of filtering, sorting and pagination**, independent of transport (HTTP/OpenAPI).

---

## 2. CORE PRINCIPLE

> The Query DSL is a domain-level language, not a transport format.

Rules:

- independent of HTTP encoding
- independent of OpenAPI
- independent of persistence layer
- deterministic and versioned

---

## 3. QUERY STRUCTURE

The system supports a unified query model:

```ts
QueryOptions<TFilter, TField extends string = string, TRelation extends string = string> {
  filter?: TFilter;
  sort?: SortOptions;
  pagination?: PaginationParams;
  include?: readonly TRelation[];
  fields?: readonly TField[]; // primary resource only
}

// What a single read accepts.
ReadOptions<TField, TRelation = never> = Pick<QueryOptions<never, TField, TRelation>, 'include' | 'fields'>;
```

---

## 4. FILTER SYSTEM

### 4.1 Filter structure

Filters are expressed as:

```ts
filter[field][operator] = value;
```

Decoded into:

```ts
filter: {
  field: {
    operator: value;
  }
}
```

---

### 4.2 Supported filter types

#### ExactFilter

Operators:

- eq
- in (matches any of the listed values; `$in` in Mongo)

---

#### StringFilter

Operators:

- eq
- in (matches any of the listed values)
- contains
- startsWith
- endsWith

Semantics:
`contains`, `startsWith` and `endsWith` match the value as literal text, case-insensitively (partial, prefix and suffix match). Every character is literal, including `. * + ? ^ $ { } ( ) | [ ] \`; a UUID-shaped value is matched as text too. A value that would be an invalid or slow pattern is just text that matches nothing (or its literal occurrences) and answers `200`, never `500`.

---

#### ArrayFilter

Operators:

- has

Semantics:
takes one value; matches when the list contains it (membership). A comma in the value answers `400` with the hint to use `hasAny`.

- hasAny

Semantics:
matches if ANY value is present

---

#### RangeFilter

Operators:

- eq

Semantics:

- eq: Represents the exact available environmental or physical value (e.g., soil pH, sunlight hours, available spacing). The domain-specific query mappers translate this single value under the hood to find plants whose biological optimal range covers it (exact-match-to-interval queries).

Note on traditional comparison operators (gt, gte, lt, lte):
These traditional range operators are supported by `MongoQueryTranslator` as generic technical features. Only `gte` and `lte` are declared today, and only on a day-range field (the reminders' `scheduledDate`, see §4.4); `gt` and `lt` answer `400` everywhere. Biological catalog queries adhere strictly to suitability-interval rules.

---

### 4.4 Operators by field type

Each resource declares its filter fields and their type; a field accepts the operators of its type and nothing else (see the per-resource capabilities in `specs/018-migrate-beds-query-zod/data-model.md` §2.4 and the OpenAPI `PlantListFilter` / `FamilyListFilter`).

| Type       | Operators                                        | Value                            |
| :--------- | :----------------------------------------------- | :------------------------------- |
| text       | `eq`, `in`, `contains`, `startsWith`, `endsWith` | trimmed text, 1–200 characters   |
| identifier | `eq`, `in`                                       | UUID                             |
| enumerated | `eq`, `in`                                       | one of the declared values       |
| list       | `has`, `hasAny`                                  | the item type of the list        |
| range      | `eq`                                             | finite decimal number            |
| boolean    | `eq`                                             | `true` or `false`                |
| day range  | `gte`, `lte` or both                             | a real calendar day `YYYY-MM-DD` |

- **One operator per field**: a field with no operator or with more than one operator answers `400` (`"Use one operator per field"` at `filter.<field>`). The day-range field is the one exception: it takes `gte`, `lte` or both, both bounds included; with no bound it answers `400` (`"Use 'gte', 'lte' or both"` at `filter.<field>`). A start after the end is not an error: it matches nothing.
- **Hints**: `has`/`hasAny` on a text, identifier or enumerated field answers `"Use 'in' to match any of several values"`; `in` on a list field answers `"Use 'hasAny' to match any of several values"`; a comma in `eq` or `has` gives the same hints.
- **List values** (`in`, `hasAny`): a comma-separated string or a repeated key; entries trimmed, blanks dropped, 1–50 entries left; an invalid entry is reported at its index (`filter.lifeCycle.in.1`).

---

### 4.3 Nested field resolution

Filters MAY target nested domain paths:

Examples:

- identity.family
- phenology.sowing.months
- traits.spacingCm
- traits.ecological.edible (public name `edible`, boolean)

A boolean filter matches the exact value: a document without the field never matches `true` nor `false`.

---

## 5. SORT SYSTEM

### 5.1 Structure

```ts
SortOptions = Record<string, 'asc' | 'desc'>;
```

---

### 5.2 Rules

- multiple fields allowed
- deterministic ordering MUST be enforced by backend
- each resource declares its sortable keys; any other key, any direction other than `asc`/`desc`, and the JSON-string form (`sort={"name":"asc"}`) are rejected with `400`
- sort keys are public names: a repository maps them to stored paths (plants: `name` → `identity.name.primary`, `scientificName` → `identity.scientificName`)

---

## 6. PAGINATION SYSTEM

The system supports a dual pagination strategy to cover both static catalogs and high-frequency temporal logs.

### 6.1 Offset Pagination (Current State)

Used for master data, catalogs, and bounded collections where users need to jump to specific pages (e.g., `Plants`, `Families`, `SeedLot`, `Beds`).

```ts
PaginationParams {
  page: number; // 1-indexed
  limit: number;
}
```

#### Rules (Offset)

- `page` starts at 1.
- `limit` MUST be > 0 and at most 100 (`LIST_LIMITS.maxPageSize`); above → `400`. A listing MAY declare a larger cap through `listQuerySchema({ maxPageSize })` only when it pages in memory after a full read; today only the ended-crop history does (500).
- `page` and `limit` are whole numbers written as digits (`1.5`, `1e3`, `0x10` → `400`); defaults `page: 1`, `limit: 25` are always applied.
- Unknown pagination keys (`pagination[size]`) → `400`.
- Susceptible to skipped or duplicated records if concurrent inserts/deletions occur during navigation.

---

### 6.2 Cursor Pagination (Keyset) `[TARGET STATE (Pending [Iteration 72](../../roadmap.md#iteration-72-expose-endpoints-to-record-list-and-delete-cultivationlog-entries))]`

Used for immutable time-series data, high-volume logs, and infinite-scroll interfaces (e.g., `Events`, `Reminders`).

```ts
CursorPaginationParams {
  cursor?: string; // Opaque base64 encoded string representing the last seen position (e.g., encoded _id or createdAt)
  limit: number;
}
```

#### Rules (Cursor) `[TARGET STATE (Pending [Iteration 72](../../roadmap.md#iteration-72-expose-endpoints-to-record-list-and-delete-cultivationlog-entries))]`

- `cursor` is optional on the first request. Subsequent requests pass the `nextCursor` returned in the previous response payload.
- **Deterministic Tie-Breaker Rule:** To prevent ghost records or infinite scroll loops when multiple entities share the exact same timestamp (e.g., two events generated in the same millisecond), the `cursor` MUST ALWAYS encode a mathematically unique, time-sortable identifier.
- **UUIDv7 Synergy:** Because the system enforces **UUIDv7** (which embeds a 48-bit timestamp followed by random data) for all domain entities, the entity's `id` itself acts as the perfect, native cursor. There is no longer a need to encode complex `[createdAt, _id]` tuples; the raw UUIDv7 string guarantees absolute $O(1)$ chronological sorting with deterministic tie-breaking.
- **Exception, the cultivation log:** its id alone is not a valid cursor, because the client provides the id and an entry can be about a past day. Its order is `date`, `recordedAt`, `_id` ([cultivation-logs.md](cultivation-logs.md) §6), so the cursor has to encode the three. Iteration 72 settles its form.
- Guarantees $O(1)$ database seeking performance on massive collections.
- Immutable to concurrent inserts (users scrolling a feed will never see duplicated or skipped events).

---

### 7. INCLUDE AND SPARSE FIELDS `[CURRENT STATE (Done in [Iteration 19](../../roadmap.md#iteration-19-support-jsonapi-sparse-fields-in-query-parser))]`

JSON:API sparse fieldsets and includes. The transport keeps the keyed form (`fields[plants]=identity,traits`, `include=family`); the route schema outputs the fieldset of the route's **own** resource type as a flat, typed list:

```ts
fields?: readonly PlantField[];      // e.g. ['identity', 'traits']
include?: readonly PlantRelation[];  // ['family']
```

Selectable names are declared once per resource next to its read view (`PLANT_FIELDS`, `FAMILY_FIELDS`, `PLANT_RELATIONS`), so the request schema, the projection, the mappers and the response check share one list.

| Route                                       | `fields`           | `include` |
| :------------------------------------------ | :----------------- | :-------- |
| `GET /plants`, `GET /plants/{id}`           | `fields[plants]`   | `family`  |
| `GET /families`, `GET /families/{idOrSlug}` | `fields[families]` | — (`400`) |

Normalization (`fieldsetSchema`, `includeSchema` in `apps/agroApi/shared/listQuerySchema.ts`):

- a string or a repeated key; split on `,`, trimmed, blanks dropped; an empty result → `400`
- every entry must be a declared name (case-sensitive; `identity.name` is not a name) → otherwise `400` at `fields.<type>` / `include`
- de-duplicated and ordered by the declared order, so the same input in any order gives the same options
- `id` is accepted and dropped (always sent): `fields[plants]=id` → `[]` (only `id`), different from absent (every field)
- another resource type (`fields[families]` on plants) → `400 "Unknown field"` at `fields.families`; `fields=identity` → `400` at `fields`

Rules:

- `fields` narrows the read projection: unrequested fields are never read
- derived fields `[CURRENT STATE (Done in [Iteration 19b](../../roadmap.md#iteration-19b-expose-primary-plant-image-as-a-first-level-field))]`: `fields[plants]=image` selects the plant's primary image (plant.md §4.4.2). It is a declared name like any other (same normalization and errors). The projection computes it with one expression (the first image resource, persistence.md §5.8.8), so selected without `knowledge` it never fetches the rest of `knowledge`; with `knowledge`, or without `fields`, `knowledge` is read whole next to the same computed `image`
- `include` is resolved by the application layer (one read per page), never by the repository
- neither changes business rules (visibility filters still apply)
- a single read with either parameter carries no `ETag` and never answers `304`

---

## 8. TRANSPORT ENCODING (IMPORTANT BOUNDARY)

The DSL is encoded over HTTP using:

### deepObject query encoding

Examples:

```md
?filter[name][eq]=tomato
?filter[aliases][hasAny]=roma,beef
?pagination[page]=1
?sort[name]=asc
```

---

IMPORTANT:

- This encoding is NOT part of the DSL
- It is a transport adapter responsibility
- Can be replaced in future (GraphQL, RPC, etc.)

---

## 9. VALIDATION RULES

Enforced by the Zod listing schema (`listQuerySchema`) through `validateRequest`, with every error reported at its path in the shared `{ message, errors }` shape and without echoing the submitted value:

- only `filter`, `sort`, `pagination`, `fields` and, on plants, `include` are accepted at the top level; any other key (`foo`, `include` on families) → `400 "Unknown field"`
- undeclared fields and operators → `400 "Unknown field"` at their path
- values are decoded by the field's type, never guessed from the text; a value outside the type → `400`
- blank values (`filter[name][contains]=`) → `400`; nested objects (`eq[$ne]=x`) and repeated keys on single-value operators → `400`
- one operator per field (a day-range field: `gte`, `lte` or both)
- pagination enforces the numeric constraints of §6.1

---

## 10. VERSIONING RULES

Breaking changes include:

- adding/removing operators
- changing semantics of existing operators
- changing pagination behavior
- changing sort determinism rules

---

## 11. RELATIONSHIP WITH DOMAIN

Query DSL is consumed by:

- Application use cases
- Repository query builders
- Specification evaluators

It MUST NOT depend on:

- OpenAPI
- HTTP layer
- database implementation

---

## 12. RELATIONSHIP WITH OPENAPI

OpenAPI is a **projection of this DSL**, not its definition.

OpenAPI describes:

- presence of filter/sort/pagination
- structural encoding
- transport format

But NOT:

- operator semantics
- evaluation logic
- filter evaluation rules

---

## 13. FINAL STATEMENT

This module defines the **semantic query language of MiBancal**.

It is stable, versioned, and independent of transport.
