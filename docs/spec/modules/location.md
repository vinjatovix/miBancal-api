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

Every route is auth-guarded. The owner and the editors of a location can open it
([location-sharing.md](location-sharing.md)); anyone else gets `404` without
disclosure. Only the owner can delete it: an editor gets `403`. An
editor reads the same anomaly outlook as the owner, and the alert summary of a
person holds their own locations and those they edit (§3.2).

Every answer with a location holds `permission` (`owner` or `editor`) and, for an
editor, `ownerUsername`. Both depend on the reader while the `ETag` names only the
stored version, so these answers carry `Vary: Authorization`. A client reads a
missing `permission` as `owner`, since it can still hold a copy from before the
field existed.

| Method   | Path                                     | Notes                                                                                                                                                                                                                                                                                                        |
| -------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST`   | `/api/v1/locations`                      | Creates location; accepts name, optional geographic fields, `northAngle`, and `canvasDimensions`. Duplicate active name → `409`.                                                                                                                                                                             |
| `GET`    | `/api/v1/locations`                      | Own and shared locations, paginated `{ data, pagination }`; sortable by `name`, `createdAt`.                                                                                                                                                                                                                 |
| `GET`    | `/api/v1/locations/{id}`                 | Strong ETag; a matching `If-None-Match` answers `304`. Returns location details including spatial attributes.                                                                                                                                                                                                |
| `PATCH`  | `/api/v1/locations/{id}`                 | JSON Merge Patch; fields `null` unsets, omitted leaves unchanged. Accepts spatial properties (`northAngle`, `canvasDimensions`). Requires `If-Match`. Duplicate name → `409`.                                                                                                                                |
| `DELETE` | `/api/v1/locations/{id}`                 | Soft delete (`204`). Requires `If-Match`. Stages `location.deleted` in the outbox in the same transaction; the location's greenhouses and beds are deleted asynchronously (ADR 0007). Its accesses and invited emails end in the same transaction.                                                           |
| `GET`    | `/api/v1/locations/{id}/layout`          | Placed beds with their active crops (each with `enteredAt`, Iteration 84x, and `seedLotId`/`holeId` when recorded, Iteration 58f), unplaced beds without, and every active greenhouse (§3.3); no companion graph (Iteration 84v). ETag `"<version>-<digest>"` moves with any bed, greenhouse or listed crop. |
| `POST`   | `/api/v1/beds/{id}/copies`               | Duplicating a bed in the location increments the location version once and returns `ETag: "<version>-<digest>"`.                                                                                                                                                                                             |
| `GET`    | `/api/v1/locations/{id}/anomaly-outlook` | Pest emergence windows and weather risks (season and infection events) at the site, with the crops each one threatens, its remedies and its urgency (§3.1). No ETag.                                                                                                                                         |
| `GET`    | `/api/v1/anomaly-alerts`                 | For the user: how many distinct anomalies threaten crops `now` and `soon`, per active location and in total (§3.2). One object, no pagination, no ETag.                                                                                                                                                      |
| `PATCH`  | `/api/v1/locations/{id}/layout`          | Places, moves or unplaces beds and greenhouses in one atomic batch `{ beds, greenhouses }` (at least one item). Answers `200` with the new layout; every spatial conflict answers `409` with `errors.conflictType` (§3.3). Requires `If-Match`.                                                              |

### 3.1 Anomaly outlook (Iterations 84g, 84i, 84y and 84aa)

`GET /api/v1/locations/{id}/anomaly-outlook` tells the owner when each flight of
the season of each pest is due at the site, when each disease and pest is in
season and when the weather meets its infection criteria, and which of the
location's crops each one threatens. It is computed on
each read, never stored, and carries **no `ETag`**: its content changes with the
weather and the crops while the location's version does not. A foreign, deleted or
unknown location answers `404`.

- Without coordinates: `{ status: 'unavailable', reason: 'noSiteCoordinates' }`,
  with no other read.
- Otherwise: `{ status: 'available', asOf, hemisphere, emergenceWindows,
weatherRisks, cropsWithoutAnomalyList }`: one window per active pest with
  an [emergence model](knowledge.md), and one weather-risk entry per active disease
  or pest with a [risk season](knowledge.md), both by slug. Every modelled anomaly is
  listed, even when it threatens no crop.
- **Season**: the calendar year in the north; 1 July to 30 June in the south, where
  the model's count-from day moves six months later (to the month's last day when
  shorter) and every window is marked `approximate`.
- **Window**: `countFrom`, `started`, the degree days accumulated over the completed
  days since `countFrom` (the daily rule of crop thermal progress), the days without
  weather, and `flights`: the model's flights in season order, each with its
  `generation` (1 for the first), its `state` and its thresholds, each either
  `reached` with its day or `expected` with a projection: a forecast day, a range
  from the typical temperatures ±1.5 °C, or `unavailable`
  (`weatherHistoryIncomplete` when more than 7 counted days have no weather,
  `typicalTemperaturesUnavailable`, `notReachedWithinYear`). A projection never
  runs past the season's last day (Iteration 84z): a threshold not reached by
  then is `notReachedWithinYear`, and a cooler run that misses it leaves
  `latestAfter` on that day. Every flight counts from the same `countFrom` and the
  same accumulated degree days.
- **Flight state** (Iteration 84y): `expected` while its first adults (`start`)
  are not reached; `underway` from that day until the flight closes; `over` from
  the day it closes. A flight closes on the day its `end` is reached; without an
  `end`, on the day the next flight's `start` is reached; a stored last flight
  without an `end` (only models kept from before Iteration 84y) closes 7 days
  after its `start`. However it would close, a flight closes at the latest 70 days
  after its `start` (Iteration 84z): where the season cools before the closing
  threshold is reached, the flight would otherwise stay `underway` into winter.
  Overlapping flights can be `underway` together.
- **Weather risks** (Iteration 84aa): each entry lists the 7 completed days
  before `asOf`, then the forecast days from `asOf` (up to 16; the 16 days from
  `asOf` without weather when no forecast can be obtained). Past and forecast days
  are judged on the same measures: the daily minimum and mean temperatures (the
  mean falls back to the midpoint of min and max), the hours of relative humidity
  of at least 90 % and the daily precipitation ([weather.md §7](weather.md)).
  - **Season month**: the day's month in the north; in the south, the month six
    months before (July is matched as January), the same shift the emergence
    season uses. Southern entries are `approximate`; criteria are unchanged.
  - **`inSeason`**: a season month and a daily mean inside the season band,
    bounds included. A band may be open: with a minimum only, every mean at or
    above it is inside; with a maximum only, every mean at or below it. An
    unknown mean is not in season.
  - **`infection`**, present exactly when the sheet has criteria: `notMet` outside
    the season months, whatever the weather; otherwise only the requirements the
    criteria hold are checked (minimum ≥ `minimumTemperature`, mean in
    `meanTemperature`, humid hours ≥ `humidHours`, precipitation ≥
    `minimumPrecipitation`): any failed requirement gives `notMet`, otherwise a
    missing measurement of a held requirement gives `withoutWeather`, otherwise
    `met`. A measurement the criteria do not ask for never matters: a rule on
    rain alone ignores the humid hours of the day, missing or not.
  - **`infectionEvents`**: each run of at least `consecutiveDays` `met` days, with
    `firstDay`, `requirementMetOn` (`firstDay` + `consecutiveDays` − 1),
    `lastDay` and a `timing` of `ended` (`lastDay` before `asOf`), `expected`
    (`firstDay` after `asOf`) or `underWay`; a `notMet` or `withoutWeather` day
    ends a run, and a run longer than needed is one event. Empty without criteria.
  - **`daysWithoutWeather`**: the days in a season month whose mean is unknown or
    whose infection state is `withoutWeather`, each counted once; a day lacking
    only a measurement the criteria do not hold is not counted.
  - **`approximate`**: the season or the criteria are marked approximate, or the
    site is in the south.
  - Present `watch` as "in season: inspect", and an event as "infection
    conditions".

#### Crop risk (Iteration 84i)

Every window and every weather-risk entry also carries `affectedCrops`,
`remedies` and `attention`.

- **Living crops read**: the location's beds that are not deleted, their active
  crops that are neither `harvested` nor `dead` (`PlantInstance.isLiving()`), and,
  for their plants, the stored
  slug and anomaly list, whatever the plant's status: a crop of a plant retired
  from the catalog keeps its slug and list. Every read is scoped to the owner.
- **Indoor and greenhouse**: crops in an `indoor` bed are never listed (the outdoor
  weather does not apply to them). A crop in a `greenhouse` bed is listed with the
  warning `greenhouse` (the same code crop thermal progress uses); a bed without an
  environment counts as outdoor.
- **`affectedCrops`**: the living, non-indoor crops whose plant's anomaly list names
  the entry's slug, each as `{ plantInstanceId, bedId, plantId, plantSlug,
warnings }`. It is not the sheet's free-text `affectedCrops`.
- **`cropsWithoutAnomalyList`**: listed once, at the top level, the living,
  non-indoor crops whose plant declares no anomaly list (absent or empty): no risk
  can be shown for them because the plant is not curated, not because it is safe.
  A crop whose plant names only anomalies without a weather model is in neither
  list.
- Every crop list is ordered by `bedId`, then `plantInstanceId`.
- **`remedies`**: the anomaly's remedy links whose garden input is active, as
  `{ slug, name, purposes }` (`purposes` empty when the link states none). Links
  whose purposes include `preventive` come first, then the rest, each group in the
  stored order. A link to a retired garden input is left out, unlike the anomaly
  sheet's `include=remedies` embed, which shows it as its plain slug. The names
  are read once per outlook.
- **`attention`** depends on the weather only, never on the crops: two locations
  with the same weather get the same levels. From most to least urgent: `now`,
  `soon`, `watch`, `none`.

  Pest window, by the state of its flights; the `peak` threshold never changes
  it:

  | Flights                                                          | Attention |
  | ---------------------------------------------------------------- | --------- |
  | any flight `underway`                                            | `now`     |
  | none under way; next `expected` flight's start on a forecast day | `soon`    |
  | … within a typical-temperature range                             | `watch`   |
  | … no date: incomplete weather history or no typical temperatures | `watch`   |
  | … not reached within a year                                      | `none`    |
  | every flight `over`                                              | `none`    |

  The next `expected` flight is the first one in season order. A new season
  starts with every flight expected again. The alert summary (§3.2) counts these
  levels as they are.

  Weather-risk entry, the single attention rule for weather risks, also read by
  the alert summary (§3.2): the most urgent of

  | Input                                          | Attention |
  | ---------------------------------------------- | --------- |
  | any `underWay` infection event                 | `now`     |
  | any `expected` infection event                 | `soon`    |
  | any `ended` event, or any listed day in season | `watch`   |
  | otherwise                                      | `none`    |

  A sheet without infection criteria is therefore never `now` or `soon`: in
  summer, a pest of every month stays at `watch`.

  Clients treat an unknown `attention`, unavailable `reason` or crop warning value
  as unavailable: these lists may grow without a new version.

#### Read sequence

1. The owned, active location (otherwise `404`); without coordinates, the
   unavailable outlook, with no other read.
2. In parallel: the active pests with an emergence model, the active diseases and
   pests with a risk season (both projecting their remedy links), and the living
   crops (beds, then crops, then one read of their plants' lists).
3. In parallel: the site's weather, read once for both lists through the Agro port
   `SiteWeatherReader` ([weather.md §8](weather.md)), and the names of every
   linked active garden input, in one read skipped when no anomaly links one.

### 3.2 Anomaly alert summary (Iteration 84s)

`GET /api/v1/anomaly-alerts` answers the in-app badge in one request: for each
active location of the user or shared with them, how many distinct anomalies of its anomaly outlook
(§3.1) threaten a living crop `now` and how many `soon`, plus the totals.

- **Counting rule**: only outlook entries (emergence windows and
  weather-risk entries) whose `affectedCrops` is not empty count. Entries
  are grouped by anomaly `slug`; each anomaly counts once, at the most urgent
  `attention` among its entries with crops. `watch` and `none` add nothing.
- **Parity with the outlook**: the summary runs the same assessment as the
  outlook for each location, with the same living crops, indoor exclusion,
  greenhouse inclusion and attention rule, and reduces its result. A use-case test
  builds both over the same data and pins that they agree. Remedy names are not
  read: they never change `affectedCrops` or `attention`.
- **Locations**: every active location of the user and every one they edit, each
  with `permission` (`owner` or `editor`), including those with nothing
  to report, ordered by name under the `es`/strength-1 collation (case and
  accents ignored), then by id. A location without coordinates is
  `{ status: 'unavailable', reason }` with the outlook's reason, carries no counts
  and adds nothing to the totals: never "no risk". Clients treat an unknown
  `status` or `reason` as unavailable.
- **Shape**: `{ totals: { now, soon }, locations: [{ locationId, permission, status, now, soon }
| { locationId, permission, status, reason }] }`. It is a computed read of the user's
  workspace, bounded by their few locations, not a listing of a stored resource,
  so it takes no `filter`, `sort` or `pagination` and answers one object; any
  query parameter or body answers `400`. No ETag: the content changes with the
  weather.
- **Reads per request**: the user's locations once; when any has coordinates,
  both anomaly catalogs once, the living crops of each such location
  concurrently, and the weather in one `SiteWeatherReader` call, which reads one
  weather outlook per weather cell ([weather.md §8](weather.md)). Without any
  location with coordinates, nothing else is read.
- **Failure**: as the outlook. A cold cell waits for its forecast; a provider
  failure does not fail the request, each location counts with the weather that
  is available; any other error fails the whole request.

### 3.3 Greenhouses (Iteration 58c)

Greenhouses belong to a location (collection `greenhouses`, soft delete, own `version`) and are managed through `/api/v1/locations/{locationId}/greenhouses[/{id}]` (`POST`, `GET` list and single, `PATCH` and `DELETE` with `If-Match`). A greenhouse has `name`, `width`, `height`, `shape` (only `rectangle`), a nullable `position` and `rotation` (0–359); it never changes location. Every greenhouse in an answer, listed ones included, carries its `version`, so a client can build `If-Match` from the list without reading each greenhouse first.

Canvas rules, applied by every write that places or reshapes a bed or a greenhouse:

- Placed greenhouses do not overlap (`greenhouseOverlap`); touching is allowed.
- A placed bed lies wholly inside or wholly outside every greenhouse (`structureBoundary`); touching a wall counts on the side the bed is on.
- A bed left wholly inside is stored with `environment: greenhouse`, and no other value is accepted while it stays there (`greenhouseEnvironment`). Leaving, or deleting the greenhouse, changes nothing on the bed.

A write that changes the canvas also raises the location version.

## 4. RELATIONSHIPS

- **Location → Bed**:
  - **Geographic Snapshot**: see bed.md §4.3 — `CreateBed`/`UpdateBed` accept an
    optional `locationId` that resolves to an owned active `Location` and
    copies its geography into the bed as a static, immutable snapshot.
    Editing the source `Location` never changes an existing bed's geographic snapshot.
    Deleting a `Location` soft-deletes the location and asynchronously cascades deletion
    to its greenhouses and beds (ADR 0007).
  - **Spatial Placement & Layout**: Beds referencing a `locationId` can be positioned
    inside the Location's 2D canvas (`position: { x, y }`, `rotation: 0–359`). The Location
    aggregates placed beds and coordinates validation (preventing overlapping beds and canvas overflow).
- **Location → Plant Relations & Spatial Engine**:
  - The Location is the canvas the layout read draws: beds in canvas coordinates, crops in
    their bed's local coordinates. Until 2026-12-06 the layout also projected crops into canvas
    coordinates (`SpatialProjectionService`) and returned a cross-bed companion graph
    (`CrossBedCompanionService`, Feature 052). Both were removed in
    [Iteration 84v](../../roadmap.md#iteration-84v-crops-in-the-location-layout-companion-graph-out): the only client evaluates companion links on its own unsaved planting
    draft, and the graph dominated the layout's latency. The relations catalogue
    (`GET /api/v1/plant-relations`) is the source for those links.
  - Each listed crop carries `id`, `plantId`, `position` (when set), `growthStatus`, `version`
    and, since [Iteration 84x](../../roadmap.md#iteration-84x-the-day-each-crop-entered-its-bed-in-the-location-layout), `enteredAt`: the first day of its
    stay in that bed (latest transplant day, else a bought seedling's planting day, else
    `sownAt`). It is always present, older crops included, and is the earliest end day a
    `harvested` or `dead` removal accepts, so the front end bounds its end-day picker without
    reading each crop. It is derived on read by the same domain rule the removal enforces, and
    the layout tag moves with it because every write that changes it bumps the crop version.
    Since [Iteration 58f](../../roadmap.md#iteration-58f-sowing-hole-and-seed-lot-in-the-location-layout)
    it also carries `seedLotId` and `holeId`, each only when recorded; the lot is returned even
    after it is deleted. A transplant keeps both, so crops of one hole can sit in different beds
    and the editor decides how to group its marks. The tag digest covers both fields.
- **Location → Editors**: the accesses live in `location_accesses`, not in the location ([location-sharing.md](location-sharing.md)). `createdBy` and `updatedBy` can name an editor.
- **Location → User**: `userId` only; `User` carries no geography or spatial state of its own.
