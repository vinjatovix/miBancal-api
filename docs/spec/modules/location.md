# Module: Location

**Status**: Currently implemented ([Iteration 29](../../roadmap.md#iteration-29-user-locations-aggregate-and-bed-climate-snapshot), [Feature 052](../../specs/052-cross-bed-spatial-engine/spec.md) & [Iteration 84g](../../roadmap.md#iteration-84g-spring-emergence-windows-for-pests)).

## 1. PURPOSE

A per-user growing site. A user can own several `Location`s (e.g. a year-round
home garden and a seasonal holiday plot), each carrying its own optional
geographic context and spatial configuration (orientation and physical canvas dimensions).
`Location` is the single source of truth for geography and spatial layout coordinates:
the `User` aggregate carries none (see auth.md §5).

## 2. AGGREGATE

Collection `locations`, one document per site, owned by exactly one user.

| Field              | Type                                | Required | Notes                                                                                                                                 |
| ------------------ | ----------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | UUID                                | yes      | Client-suppliable, like `Bed`.                                                                                                        |
| `userId`           | UUID                                | yes      | Owner, resolved from the session; never from the body.                                                                                |
| `name`             | string                              | yes      | Trimmed, 1–100 chars. Unique among the owner's **active** locations, compared case/accent-insensitively (`es` collation, strength 1). |
| `latitude`         | number (−90–90)                     | no       | Together with `longitude`: both or neither.                                                                                           |
| `longitude`        | number (−180–180)                   | no       | Together with `latitude`: both or neither.                                                                                            |
| `northAngle`       | number (0–359)                      | no       | Geographic orientation: 0° = North along positive Y-axis, measured clockwise in degrees.                                              |
| `canvasDimensions` | `{ width: number, height: number }` | no       | Physical dimensions of the site/parcel in centimeters (positive integers).                                                            |
| `status`           | `'active' \| 'deleted'`             | yes      | Soft-delete marker.                                                                                                                   |
| `deletedAt`        | Date                                | no       | Present iff `status === 'deleted'`.                                                                                                   |
| `metadata`         | audit                               | yes      | `createdAt/By`, `updatedAt/By`.                                                                                                       |
| `version`          | number                              | yes      | Optimistic concurrency.                                                                                                               |

The location stores no time zone and no hemisphere: the site's current day comes
from the weather forecast's time zone, and the hemisphere is derived from the
sign of the latitude (zero counts as north; unknown without coordinates).

Absent optional fields are omitted — never stored as `null`. Soft-deleting
frees the name for reuse (the uniqueness index is partial: `status: 'active'`).

## 3. API CONTRACT

Every route is auth-guarded and owner-scoped; cross-owner access answers
`404` without disclosure.

| Method   | Path                                     | Notes                                                                                                                                                                         |
| -------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`   | `/api/v1/locations`                      | Creates location; accepts name, optional geographic fields, `northAngle`, and `canvasDimensions`. Duplicate active name → `409`.                                              |
| `GET`    | `/api/v1/locations`                      | Paginated `{ data, pagination }`; sortable by `name`, `createdAt`.                                                                                                            |
| `GET`    | `/api/v1/locations/{id}`                 | Strong ETag. Returns location details including spatial attributes.                                                                                                           |
| `PATCH`  | `/api/v1/locations/{id}`                 | JSON Merge Patch; fields `null` unsets, omitted leaves unchanged. Accepts spatial properties (`northAngle`, `canvasDimensions`). Requires `If-Match`. Duplicate name → `409`. |
| `DELETE` | `/api/v1/locations/{id}`                 | Soft delete (`204`). Requires `If-Match`.                                                                                                                                     |
| `GET`    | `/api/v1/locations/{id}/layout`          | Returns site canvas dimensions, placed beds with relative coordinates/rotation, projected plant coordinates, and cross-bed companion relationships. Strong ETag.              |
| `GET`    | `/api/v1/locations/{id}/anomaly-outlook` | Spring emergence windows of pests and favourable weather for diseases and pests at the site (§3.1). No ETag.                                                                  |
| `PATCH`  | `/api/v1/locations/{id}/beds-layout`     | Batch-updates position `(x, y)` and `rotation` of beds within the location. Validates canvas bounds and detects bed-to-bed collisions via OBB/SAT. Requires `If-Match`.       |

### 3.1 Anomaly outlook (Iterations 84g and 84h)

`GET /api/v1/locations/{id}/anomaly-outlook` tells the owner when the first spring
generation of each pest is due at the site. It is computed on each read, never
stored, and carries **no `ETag`**: its content changes with the weather while the
location's version does not. A foreign, deleted or unknown location answers `404`.

- Without coordinates: `{ status: 'unavailable', reason: 'noSiteCoordinates' }`.
- Otherwise: `{ status: 'available', asOf, hemisphere, emergenceWindows,
favourableConditions }`: one window per active pest with an
  [emergence model](knowledge.md), and one entry per active disease or pest with
  [favourable conditions](knowledge.md), both by slug. It reads no bed or crop.
- **Season**: the calendar year in the north; 1 July to 30 June in the south, where
  the model's count-from day moves six months later (to the month's last day when
  shorter) and every window is marked `approximate`.
- **Window**: `countFrom`, `started`, the degree days accumulated over the completed
  days since `countFrom` (the daily rule of crop thermal progress), the days without
  weather, and each threshold either `reached` with its day or `expected` with a
  projection: a forecast day, a range from the typical temperatures ±1.5 °C, or
  `unavailable` (`weatherHistoryIncomplete` when more than 7 counted days have no
  weather, `typicalTemperaturesUnavailable`, `notReachedWithinYear`).
- **Favourable conditions** (Iteration 84h): each entry lists the 7 completed days
  before `asOf`, then the forecast days from `asOf` (up to 16; the 16 days from
  `asOf` without weather when no forecast can be obtained), each marked
  `favourable`, `notFavourable` or `withoutWeather`. A day is favourable when its
  mean temperature (the midpoint of min and max when no mean is known) lies in the
  range, its mean humidity meets the humidity range when there is one, and its
  expected hours of wet leaves reach `wetLeaves.minHours` when the conditions need
  them; any criterion failed makes it not favourable, otherwise any measurement
  missing makes it without weather. Each run of at least `consecutiveDays`
  favourable days is a stretch with `firstDay`, `requirementMetOn`, `lastDay` and
  a `timing` of `ended`, `underWay` or `expected`; a day without weather ends a
  run. The entry carries `daysWithoutWeather` and is `approximate` when the
  conditions are or need wet leaves. The hemisphere changes nothing. Present it
  as "favourable conditions: inspect or protect", never as infection.
- The site's weather is read once per outlook, through the Agro port
  `SiteWeatherReader` ([weather.md §8](weather.md)), for both lists.

## 4. RELATIONSHIPS

- **Location → Bed**:
  - **Geographic Snapshot**: see bed.md §4.3 — `CreateBed`/`UpdateBed` accept an
    optional `locationId` that resolves to an owned active `Location` and
    copies its geography into the bed as a static, immutable snapshot.
    Editing or deleting the source `Location` never changes an existing bed's geographic snapshot.
  - **Spatial Placement & Layout**: Beds referencing a `locationId` can be positioned
    inside the Location's 2D canvas (`position: { x, y }`, `rotation: 0–359`). The Location
    aggregates placed beds and coordinates validation (preventing overlapping beds and canvas overflow).
- **Location → Plant Relations & Spatial Engine**:
  - The Location serves as the global frame of reference for `SpatialProjectionService` and
    `CrossBedCompanionService`, projecting local crop coordinates into global coordinates and resolving
    companion synergies/antagonisms across neighboring beds.
- **Location → User**: `userId` only; `User` carries no geography or spatial state of its own.
