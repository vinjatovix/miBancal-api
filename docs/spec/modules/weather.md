# MODULE: WEATHER FORECAST & DURABLE HISTORY `[TARGET STATE (Iteration 83 / Iteration 84b / Iteration 84c / Iteration 84j / Iteration 84k / Iteration 84f)]`

version: 1.8.0
source-spec: v1.8.0 / specs/076-weather-forecast-history, specs/077-weather-agronomic-variables, specs/080-remove-generic-gdd, specs/084-weather-climatology, specs/085-crop-thermal-progress
status: stable

---

## 1. PURPOSE

This module defines the meteorological forecast and durable observation layer for growing sites in MiBancal.

It provides authenticated growers with:

1. Near-term daily forecasts (temperature min/max/mean and precipitation) to support irrigation and sowing decisions.
2. Durable historical weather observations derived from Copernicus ERA5 reanalysis via Open-Meteo to support seasonal retrospectives, degree-day tracking, and microclimate auditing.
3. Opt-in agronomic variables per day on both endpoints (see §6).
4. A per-cell table of typical daily minimum and maximum temperatures over the last five years, offered in-process to crop thermal progress (Iteration 84f, see §7).
5. An in-process weather outlook per site (past, forecast and typical days in one read) that crop thermal progress and the location anomaly outlook consume (Iterations 84f–84h, see §8).

---

## 2. ARCHITECTURAL BOUNDARIES & RE-SCOPE NOTES

### 2.1 Decoupled Coordinates vs Aggregates

The Weather context does not depend on `Bed` or `Location` aggregates. Callers (the API client or care engines) resolve a target growing site to a geographic coordinate pair (`latitude`, `longitude`) and pass it to the weather endpoints.

### 2.2 Roadmap Divergences Recorded

- **Public REST Resource**: Extends the internal reminders-only framing in Iteration 83 to a public, front-consumable API under `/api/v1/weather/*` documented in OpenAPI.
- **Durable History Layer**: Introduces a dedicated persistence collection (`weather_daily`) and lazy backfill worker (`weatherWorker`), extending the roadmap's original forecast-only scope via Iteration 84b.
- **Agronomic Variables**: 13 opt-in variables beyond temperature and precipitation (see §6). Iteration 84c introduced them; Iteration 84j removed the generic `gdd`.
- **Five-Year Climatology (Iteration 84k)**: four divergences from the roadmap text, all recorded in `specs/084-weather-climatology/spec.md`:
  - the spending budget covers **every** archive request of the worker, not only the five-year extension;
  - the four extra years carry **base measurements only** (temperature, precipitation and, since Iteration 84aa, humid hours); agronomic variables stay limited to the most recent year;
  - a measurement-set re-capture covers the **whole stored window**, walking backwards from the newest day (Iteration 84aa; it covered only the most recent 365 days before);
  - the table is **smoothed** (circular ±7-day mean over a fixed 366-day calendar) instead of a raw per-date mean.
- **Downstream Agro-Climatic Intelligence (Iterations 84d–84aa)**: Downstream crop phenology (Iteration 84f), pest emergence windows (Iteration 84g), and the weather risks of diseases and pests (risk season and infection events, Iteration 84aa) derive their specific metrics directly from the raw stored observations in `weather_daily`:
  - **Dynamic GDD Calculation**: The weather endpoints expose no degree-day figure. Downstream models (crop thermal progress, Iteration 84f) compute their own degree-days from the stored daily minimum and maximum temperatures, clamped with the plant or pest's specific $T_{base}$ and $T_{cutoff}$.
  - **Humid hours, the same measure for every day** (Iteration 84aa): the infection criteria of the weather risks read `humidHours`, the count of the local civil day's hourly `relative_humidity_2m` values at or above 90 %, archived for every stored day and counted the same way on recent and forecast days. It replaces the earlier decision to read the provider's leaf-wetness probability, which is never archived, so past and forecast days were judged on different measures. The forecast endpoint's public `leafWetness` variable is unchanged.

---

## 3. GEOGRAPHIC CELL & CACHING MODEL

### 3.1 Spatial Grouping via GeoHash

Coordinates are mapped into geographic cells encoded with GeoHash at precision 6 (approximately 1.2 km × 0.6 km). All requests within the same cell share cached forecast data, shielding upstream weather providers from rate-limit exhaustion.

### 3.2 Cache-Aside & Promise Deduplication

- **Cache key**: `weather:forecast:v5:{cell}` (`v5` since the cached days carry humid hours, Iteration 84aa). The provider is always asked for the full variable superset, so one cached snapshot per cell serves every selection; selections only filter at response time.
- **Recent past days**: every forecast request also asks for the 7 days before today (`past_days`, `FORECAST_RECENT_PAST_DAYS` = `ERA5_FINALIZATION_LAG_DAYS` + 2, so the days not yet in the archive are covered). The snapshot stores them as `recentDays` (date, min, max and mean temperature, humid hours and precipitation, each when the provider returns it); the forecast response is unchanged and never includes them.
- **Resolution**: `ResolveCellForecast` (cache read, coalesced provider fetch, stale fallback, cell registration for backfill) is shared by `GetForecast` and the weather outlook (§8), so both use the same snapshot and the same budget of provider calls.
- **Physical TTL**: 2 hours fresh + 24 hours stale grace window.
- **Promise Coalescing**: In-flight deduplication guarantees that concurrent requests for the same cold cell result in exactly one upstream HTTP call.
- **Degradation Policy**: If Open-Meteo is unavailable, cached entries within the grace window are served with `cache.stale = true`. If nothing is servable, a clean 503 `ServiceUnavailableError` is returned without leaking provider URLs or internal details.

---

## 4. DURABLE HISTORY & LAZY BACKFILL

### 4.1 Persistence Model

- **`weather_daily`**: Compound unique index `{ cell: 1, date: 1 }`. Stores civil daily records (`YYYY-MM-DD`) with temperature measurements, daily precipitation total, optional `humidHours` (a base measurement at the top level, never inside `agronomy`; see §8), optional `agronomy` (provider-sourced agronomic measurements, never `precipitationProbability` or `leafWetness`) and optional `timezone` (IANA zone reported by the archive). Absent measurements are omitted (never stored or returned as `null`). A record is an immutable captured snapshot: a re-capture replaces the whole document.
- **`weather_cells`**: Tracks requested cells with `_id = cell`, centroid coordinates and their coverage:
  - `coveredTo`: newest stored day;
  - `coveredFrom`: oldest day of the **agronomic window**, captured with the full measurement set;
  - `extendedFrom` (optional): oldest day stored by the five-year extension; absent means not started;
  - `recapturedFrom` (optional): oldest day already re-captured while a measurement-set re-capture is in progress; absent otherwise. The former forward cursor `recapturedTo` is removed on the next coverage save (Iteration 84aa);
  - `measurementSet`: version of the stored variable set (absent means `1`; `2` added the agronomic variables; current `3`, which adds humid hours to every day, Iteration 84aa);
  - `lastBackfillAt`: last time the worker saved progress.
- **`weather_archive_spending`**: one document per archive request (`{ _id, at, cost, cell, work }`), recorded **before** the request is sent. TTL index `weather_archive_spending_at_ttl` on `at` (`expireAfterSeconds: 90000`, 25 h).
- **`weather_climatology`**: one document per cell (`_id = cell`) holding `period`, `computedAt` and 366 `days` (§7). Replaced whole on each computation.

### 4.2 Lazy Asynchronous Backfill

Whenever a cell is requested via forecast or history, it is registered in `weather_cells`. A standalone background worker (`weatherWorker`) runs the backfill and then the climatology refresh (§7). It has two run modes:

- **Deployed: one-shot run** (`npm run start:weather:once`, Iteration 84o). A Railway cron service starts a process every 6 h (`0 */6 * * *`, UTC, restart policy Never). The process connects, runs the backfill then the climatology refresh once (the refresh runs even if the backfill failed), closes the connection and exits `0`, or `1` on invalid configuration, connection failure, a failed step, a failed close, a signal or the maximum run duration. Nothing is paid between runs.
- **Local: long-running** (`npm run weather:dev`, `npm run start:weather`, `npm run dev:services`). One run at start-up, then every `WEATHER_BACKFILL_INTERVAL_MS` (6 h). A run that is still going when the next tick fires makes that tick skip. `npm run weather:once` runs the one-shot mode locally.

A one-shot run ends at `WEATHER_RUN_MAX_DURATION_MS` (default 5 h, integer from 1 to 2147483647 ms, Node's timer limit, kept below the 6 h schedule), because Railway skips an execution while the previous one runs and does not kill a hung one. On that limit or on `SIGTERM`/`SIGINT` the run closes the connection at once without waiting for the step in progress: the chunk in flight is discarded and fetched again later, stored chunks and recorded spending are kept. The budget (§4.3) holds across separate runs because each run reads the last 24 h of `weather_archive_spending` before its first archive request. Only one weather execution may run at a time per database (operational rule, no lock). Operating guide: [weather-worker-one-shot runbook](../../runbooks/weather-worker-one-shot.md). The latest finalized day `L` is today (UTC) minus the 5-day ERA5 lag; the five-year window starts the day after the same calendar day five years before `L` (29 February → 28 February).

Each run serves four kinds of work in strict priority order, and cells in order of `firstRequestedAt`, then cell id. It drains one cell's chunks of a kind before moving to the next cell:

| Priority | Work                | Pending when                                                         | Direction                                               | Measurements |
| -------- | ------------------- | -------------------------------------------------------------------- | ------------------------------------------------------- | ------------ |
| 1        | New days            | `coveredTo` is before `L`                                            | forward from `coveredTo + 1`                            | agronomic    |
| 2        | First year          | never backfilled, or fewer than 365 agronomic days                   | backward from `L`, then from `coveredFrom − 1`          | agronomic    |
| 3        | Re-capture          | `measurementSet` older than the current set                          | backward from `coveredTo` to the oldest stored day      | per chunk    |
| 4        | Five-year extension | first year complete and `extendedFrom ?? coveredFrom` > window start | backward from the oldest stored day to the window start | base         |

Every request covers at most `WEATHER_ARCHIVE_CHUNK_DAYS` days (default 90). Coverage is saved after each completed chunk, so a stopped run resumes at the next chunk and never asks again for a stored day. Extension days are written with `$setOnInsert` (a stored day is never overwritten); the other kinds replace whole days. A re-capture chunk never straddles `coveredFrom`: chunks on or after it are re-captured with the agronomic measurements, chunks before it with the base ones, so every day keeps the scope it was first captured with; reaching the oldest stored day sets the current `measurementSet` and drops the cursor. The oldest gap is filled last, and new days are never delayed (priority 1). Cells stored before Iteration 84k need no data migration: an absent `extendedFrom` already means the extension is pending.

### 4.3 Spending Budget

- **Cost rule** (provider, kept in the Open-Meteo adapter): `max(1, days / 14) × max(1, variables / 10)`, fractions kept. The agronomic scope sends 27 variables (18 daily + 8 hourly soil series + hourly `relative_humidity_2m`, factor 2.7); the base scope sends 5 (`temperature_2m_max`, `temperature_2m_min`, `temperature_2m_mean`, `precipitation_sum` daily and `relative_humidity_2m` hourly, factor 1). Upkeep costs 2.7 per cell and day; the humid-hours catch-up of a cell stored before Iteration 84aa costs about 180 calls, inside one day's budget.
- **Windows**: sliding 60 s / 60 min / 24 h against `WEATHER_ARCHIVE_BUDGET_PER_MINUTE` / `_PER_HOUR` / `_PER_DAY` (defaults 300 / 2,500 / 5,000, half of the free tier). The configuration refuses non-positive limits and limits out of increasing order.
- **Decision before each request**: send; wait within the run when only the minute is short; end the run's archive work when the hour or the day is short, or when one request alone exceeds the minute limit.
- **Ledger**: the spending of the last 24 h is loaded from `weather_archive_spending` when a run opens, so restarts and failed requests still count.
- **Failures**: HTTP 429 → `WeatherProviderRateLimitedError` (a `WeatherProviderUnavailableError`), which ends the run's archive requests; any other failure skips that cell for the rest of the run and leaves the chunk for a later run. Completed chunks are always kept.
- **Run logs** (costs rounded to one decimal): `Weather backfill run started for <n> cells`; always `Weather backfill run spent <cost> calls; <remaining> left in the daily budget; pending cells: new days <a>, first year <b>, re-capture <c>, five-year extension <d>`; a warning when new days are still pending; warnings for a rate limit and for each skipped chunk. No log line carries the provider URL or query.
- **Free tier**: Open-Meteo's free tier is for non-commercial use. Monetising the application requires reviewing the plan and these budgets.

### 4.4 Five Years of History

The history endpoint serves extension days like any stored day: temperature and precipitation present, agronomic fields omitted, counted as covered. Responses within the most recent year are unchanged. The request span limit (`WEATHER_HISTORY_MAX_RANGE_DAYS`, 366) is unchanged; a range several years back is valid while its span fits.

---

## 5. API CONTRACTS

- `GET /api/v1/weather/forecast?latitude={lat}&longitude={lon}&days={1..16}` (Bearer auth required)
- `GET /api/v1/weather/history?latitude={lat}&longitude={lon}&from={YYYY-MM-DD}&to={YYYY-MM-DD}` (Bearer auth required)
- Both accept an optional `variables` list (comma-separated or repeated key). Unknown names → 400 `ValidationError`; absent or empty → the 84b response, unchanged.

---

## 6. AGRONOMIC VARIABLES

| Variable                   | Applies to | Day value                                                   | Units                       | History origin |
| -------------------------- | ---------- | ----------------------------------------------------------- | --------------------------- | -------------- |
| `et0`                      | both       | number                                                      | mm (FAO-56)                 | stored         |
| `vpd`                      | both       | `{ max }`                                                   | kPa                         | stored         |
| `soilTemperature`          | both       | soil layers                                                 | °C                          | stored         |
| `soilMoisture`             | both       | soil layers                                                 | m³/m³                       | stored         |
| `photoperiod`              | both       | `{ daylightSeconds?, sunshineSeconds?, sunrise?, sunset? }` | s, local time               | stored         |
| `relativeHumidity`         | both       | `{ min?, max?, mean? }`                                     | %                           | stored         |
| `precipitationProbability` | forecast   | `{ min?, max?, mean? }`                                     | %                           | —              |
| `precipitationHours`       | both       | number                                                      | h                           | stored         |
| `wind`                     | both       | `{ speedMax?, gustsMax? }`                                  | km/h                        | stored         |
| `solarRadiation`           | both       | `{ shortwaveSum }`                                          | MJ/m²                       | stored         |
| `weatherCode`              | both       | integer                                                     | WMO 4677                    | stored         |
| `leafWetness`              | forecast   | `{ probabilityMean }`                                       | %                           | —              |
| `moon`                     | both       | `{ phase, moonrise?, moonset? }`                            | phase in [0, 1), local time | computed       |

- **Applicability**: history accepts forecast-only names and simply omits them. The contract declares applicability on the `WeatherVariable` schema (`x-weather-applicability`).
- **Soil layers**: `{ fromCm, toCm, mean }`, ordered from the surface down; `mean` is the mean of the provider's valid hourly values of the local civil day. Forecast temperature uses point depths `0, 6, 18, 54 cm` (`fromCm == toCm`); forecast moisture uses bands `0–1, 1–3, 3–9, 9–27, 27–81 cm`; history uses bands `0–7, 7–28, 28–100, 100–255 cm` for both series.
- **Moon**: computed on both endpoints by the same function (port `LunarEphemeris`, adapter over `astronomy-engine`): `phase` is the normalized synodic position at 12:00 UTC of the date (0 new, 0.5 full), so it is identical on both endpoints for the same date. Moonrise/moonset are searched within the site's local day and omitted when they do not occur, or when a history record has no captured timezone.
- **Degree days**: not a weather variable. Iteration 84j removed the generic `gdd`; crop degree days come from each crop's thermal progress (Iteration 84f), computed with the plant's own base temperature and cut-off.
- **No nulls**: a field is present only when it is selected, applies to the endpoint and has a value that day.

---

## 7. TYPICAL TEMPERATURES (CLIMATOLOGY)

- **Module**: `Weather/Climatology`, parallel to `Forecast` and `History`.
- **Table**: for each cell with five complete years, 366 entries `{ month, day, min, max }` (typical minimum and maximum, °C) over the five years ending at `L`.
- **Calendar**: fixed 366 positions, the same in every year (1 January = 1, 29 February = 60, 31 December = 366). A year without 29 February adds nothing at position 60.
- **Smoothing**: entry `p` averages every stored value whose position `q` has circular distance `min(|p − q|, 366 − |p − q|) ≤ 7`; minimum and maximum are averaged separately, and a day without the value is left out. Computed in one pass with per-position sums; values are stored as computed, not rounded.
- **Completeness**: computed only when the cell has its five-year history and every entry has at least one minimum and one maximum; otherwise no table and a warning for the cell.
- **Lifecycle**: after the archive work of each run, `RefreshDueClimatologies` computes a table for cells that have none and recomputes tables 365 days old or more, reading only the stored temperatures of the window (no provider call). A due table whose window is incomplete stays as it was.
- **Read port**: `GetCellClimatology` (API container name `getCellClimatology`) takes `{ cell }` or `{ latitude, longitude }`, resolved with the same GeoHash rule as the forecast and the history, and returns the table or `undefined`. It reads one document by primary key, never calls the provider, never registers a cell and never writes. No HTTP endpoint exposes it.

---

## 8. WEATHER OUTLOOK (IN-PROCESS)

- **Module**: `Weather/Outlook`. Read service `GetWeatherOutlook` (API container name `getWeatherOutlook`; `GetTemperatureOutlook` until Iteration 84h); no HTTP endpoint exposes it. Its consumers are crop thermal progress and the location anomaly outlook (Iterations 84g and 84h, [location.md §3.1](location.md)), both through the Agro port `SiteWeatherReader` (see modules-map.md).
- **Agro site weather reader**: `OutlookSiteWeatherReader` (the `SiteWeatherReader` adapter) groups the requested sites by weather cell, with the same GeoHash precision as the outlook (`weatherGeohashPrecision`). It reads one weather outlook per cell, from the earliest past day any site of the cell needs, runs the cells concurrently, and gives every site of a cell the same weather (Iteration 84s). The anomaly alert summary and crop thermal progress both benefit when several sites share a cell.
- **Daily samples**: every past and forecast day is a `DailyWeatherSample`: `date`, `min`, `max`, `mean` (°C), `humidHours` (hours of the local day with relative humidity of at least 90 %) and `precipitation` (mm), each present only when known (Iteration 84aa; the mean relative humidity and the leaf-wetness probability before). Stored days are read with `WeatherHistoryRepository.findDailyWeather` (date, `temperature.{min,max,mean}`, `humidHours`, `precipitationTotal`); `findDailyTemperatures` stays for the climatology.
- **Humid hours**: counted by one helper (`hourlyDailyCount`) from the provider's hourly `relative_humidity_2m`, requested with `timezone=auto`, so the hours are grouped by their local date (a day with a daylight-saving change counts 23 or 25 hours). A day with any missing hour gets no count, never a partial one. The same rule serves archived days (both scopes), recent past days and forecast days. Humid hours are internal: neither the history nor the forecast response exposes them.
- **Input**: `{ latitude, longitude, from? }`, resolved to a cell with the same GeoHash rule as the forecast. Invalid coordinates are an `InvalidArgumentException`.
- **Output**: `{ cell, today, past, forecast, typical? }`.
  - `today` is the site's current day, in the forecast's time zone (the UTC day when no forecast can be served or its zone is invalid). The instant comes from the API's injected `clock`.
  - `past` covers `from` to the day before `today`, ascending, one entry per day, gaps left out. A stored `weather_daily` day wins; a missing day is filled from the snapshot's `recentDays`, then from forecast days dated before `today` (a snapshot cached before midnight). A stored day wins whole: nothing is copied onto it from the provider.
  - `forecast` holds the provider days from `today` on (up to 16); `[]` when the provider is unavailable and nothing is cached. A provider failure is logged as a warning and never makes the read fail.
  - `typical` is the cell's climatology (§7), absent until it exists.
- **Cost**: with a cached forecast, one cache read, one registration upsert, one indexed `weather_daily` range read and one climatology read by primary key. It never requests the archive and writes nothing beyond the cell registration a forecast request already makes.
