# MODULE: WEATHER FORECAST & DURABLE HISTORY `[TARGET STATE (Iteration 83 / Iteration 84b / Iteration 84c)]`

version: 1.5.0
source-spec: v1.5.0 / specs/076-weather-forecast-history, specs/077-weather-agronomic-variables
status: stable

---

## 1. PURPOSE

This module defines the meteorological forecast and durable observation layer for growing sites in MiBancal.

It provides authenticated growers with:

1. Near-term daily forecasts (temperature min/max/mean and precipitation) to support irrigation and sowing decisions.
2. Durable historical weather observations derived from Copernicus ERA5 reanalysis via Open-Meteo to support seasonal retrospectives, degree-day tracking, and microclimate auditing.
3. Opt-in agronomic variables per day on both endpoints (see §6).

---

## 2. ARCHITECTURAL BOUNDARIES & RE-SCOPE NOTES

### 2.1 Decoupled Coordinates vs Aggregates

The Weather context does not depend on `Bed` or `Location` aggregates. Callers (the API client or care engines) resolve a target growing site to a geographic coordinate pair (`latitude`, `longitude`) and pass it to the weather endpoints.

### 2.2 Roadmap Divergences Recorded

- **Public REST Resource**: Extends the internal reminders-only framing in Iteration 83 to a public, front-consumable API under `/api/v1/weather/*` documented in OpenAPI.
- **Durable History Layer**: Introduces a dedicated persistence collection (`weather_daily`) and lazy backfill worker (`weatherWorker`), extending the roadmap's original forecast-only scope via Iteration 84b.
- **Agronomic Variables**: Iteration 84c adds 14 opt-in variables beyond temperature and precipitation (see §6).
- **Downstream Agro-Climatic Intelligence (Iterations 84d–84i)**: Downstream crop phenology (Iteration 84f), pest phenology (Iteration 84g), and disease infection risk (Iteration 84h) derive their specific metrics directly from the raw stored observations in `weather_daily`:
  - **Dynamic GDD Calculation**: Downstream models calculate degree-days using the plant or pest's specific $T_{base}$ and $T_{cutoff}$ clamped against stored daily minimum and maximum temperatures, deliberately bypassing the generic base-0 °C `gdd`.
  - **Historical Moisture Proxy**: Because `leafWetness` is available only in the forecast, retrospective pathogen infection evaluation uses an empirical relative humidity and precipitation duration proxy on historical observations.

---

## 3. GEOGRAPHIC CELL & CACHING MODEL

### 3.1 Spatial Grouping via GeoHash

Coordinates are mapped into geographic cells encoded with GeoHash at precision 6 (approximately 1.2 km × 0.6 km). All requests within the same cell share cached forecast data, shielding upstream weather providers from rate-limit exhaustion.

### 3.2 Cache-Aside & Promise Deduplication

- **Cache key**: `weather:forecast:v2:{cell}`. The provider is always asked for the full variable superset, so one cached snapshot per cell serves every selection; selections only filter at response time.
- **Physical TTL**: 2 hours fresh + 24 hours stale grace window.
- **Promise Coalescing**: In-flight deduplication guarantees that concurrent requests for the same cold cell result in exactly one upstream HTTP call.
- **Degradation Policy**: If Open-Meteo is unavailable, cached entries within the grace window are served with `cache.stale = true`. If nothing is servable, a clean 503 `ServiceUnavailableError` is returned without leaking provider URLs or internal details.

---

## 4. DURABLE HISTORY & LAZY BACKFILL

### 4.1 Persistence Model

- **`weather_daily`**: Compound unique index `{ cell: 1, date: 1 }`. Stores civil daily records (`YYYY-MM-DD`) with temperature measurements, daily precipitation total, optional `agronomy` (provider-sourced agronomic measurements, never `gdd`, `precipitationProbability` or `leafWetness`) and optional `timezone` (IANA zone reported by the archive). Absent measurements are omitted (never stored or returned as `null`). A record is an immutable captured snapshot: a re-capture replaces the whole document.
- **`weather_cells`**: Tracks requested cells with `_id = cell`, centroid coordinates, backfill progress (`coveredFrom`, `coveredTo`, `lastBackfillAt`) and `measurementSet` (version of the captured variable set; absent means `1`).

### 4.2 Lazy Asynchronous Backfill

Whenever a cell is requested via forecast or history, it is registered in `weather_cells`. A standalone background worker (`weatherWorker`) periodically queries Open-Meteo's ERA5 historical archive for due cells up to the 5-day ERA5 finalization lag, advancing coverage idempotently. A covered cell whose `measurementSet` is lower than the current set (`2`) is re-captured over its whole covered window once and then stamped with the current set; afterwards only the incremental window is fetched. No migration is involved.

---

## 5. API CONTRACTS

- `GET /api/v1/weather/forecast?latitude={lat}&longitude={lon}&days={1..16}` (Bearer auth required)
- `GET /api/v1/weather/history?latitude={lat}&longitude={lon}&from={YYYY-MM-DD}&to={YYYY-MM-DD}` (Bearer auth required)
- Both accept an optional `variables` list (comma-separated or repeated key). Unknown names → 400 `ValidationError`; absent or empty → the 84b response, unchanged.

---

## 6. AGRONOMIC VARIABLES

| Variable                   | Applies to | Day value                                                   | Units                       | History origin       |
| -------------------------- | ---------- | ----------------------------------------------------------- | --------------------------- | -------------------- |
| `et0`                      | both       | number                                                      | mm (FAO-56)                 | stored               |
| `vpd`                      | both       | `{ max }`                                                   | kPa                         | stored               |
| `soilTemperature`          | both       | soil layers                                                 | °C                          | stored               |
| `soilMoisture`             | both       | soil layers                                                 | m³/m³                       | stored               |
| `photoperiod`              | both       | `{ daylightSeconds?, sunshineSeconds?, sunrise?, sunset? }` | s, local time               | stored               |
| `gdd`                      | both       | number                                                      | °C·day, base 0, cap 50      | derived at read time |
| `relativeHumidity`         | both       | `{ min?, max?, mean? }`                                     | %                           | stored               |
| `precipitationProbability` | forecast   | `{ min?, max?, mean? }`                                     | %                           | —                    |
| `precipitationHours`       | both       | number                                                      | h                           | stored               |
| `wind`                     | both       | `{ speedMax?, gustsMax? }`                                  | km/h                        | stored               |
| `solarRadiation`           | both       | `{ shortwaveSum }`                                          | MJ/m²                       | stored               |
| `weatherCode`              | both       | integer                                                     | WMO 4677                    | stored               |
| `leafWetness`              | forecast   | `{ probabilityMean }`                                       | %                           | —                    |
| `moon`                     | both       | `{ phase, moonrise?, moonset? }`                            | phase in [0, 1), local time | computed             |

- **Applicability**: history accepts forecast-only names and simply omits them. The contract declares applicability on the `WeatherVariable` schema (`x-weather-applicability`).
- **Soil layers**: `{ fromCm, toCm, mean }`, ordered from the surface down; `mean` is the mean of the provider's valid hourly values of the local civil day. Forecast temperature uses point depths `0, 6, 18, 54 cm` (`fromCm == toCm`); forecast moisture uses bands `0–1, 1–3, 3–9, 9–27, 27–81 cm`; history uses bands `0–7, 7–28, 28–100, 100–255 cm` for both series.
- **Moon**: computed on both endpoints by the same function (port `LunarEphemeris`, adapter over `astronomy-engine`): `phase` is the normalized synodic position at 12:00 UTC of the date (0 new, 0.5 full), so it is identical on both endpoints for the same date. Moonrise/moonset are searched within the site's local day and omitted when they do not occur, or when a history record has no captured timezone.
- **Growing degree days**: forecast passes the provider value through unchanged; history derives `max(0, (min(tmax, 50) + max(tmin, 0)) / 2)` rounded to one decimal.
- **No nulls**: a field is present only when it is selected, applies to the endpoint and has a value that day.
