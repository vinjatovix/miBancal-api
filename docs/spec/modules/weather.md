# MODULE: WEATHER FORECAST & DURABLE HISTORY `[TARGET STATE (Iteration 83 / Iteration 84b)]`

version: 1.4.0
source-spec: v1.4.0 / specs/076-weather-forecast-history
status: stable

---

## 1. PURPOSE

This module defines the meteorological forecast and durable observation layer for growing sites in MiBancal.

It provides authenticated growers with:

1. Near-term daily forecasts (temperature min/max/mean and precipitation) to support irrigation and sowing decisions.
2. Durable historical weather observations derived from Copernicus ERA5 reanalysis via Open-Meteo to support seasonal retrospectives, degree-day tracking, and microclimate auditing.

---

## 2. ARCHITECTURAL BOUNDARIES & RE-SCOPE NOTES

### 2.1 Decoupled Coordinates vs Aggregates

The Weather context does not depend on `Bed` or `Location` aggregates. Callers (the API client or care engines) resolve a target growing site to a geographic coordinate pair (`latitude`, `longitude`) and pass it to the weather endpoints.

### 2.2 Roadmap Divergences Recorded

- **Public REST Resource**: Extends the internal reminders-only framing in Iteration 83 to a public, front-consumable API under `/api/v1/weather/*` documented in OpenAPI.
- **Durable History Layer**: Introduces a dedicated persistence collection (`weather_daily`) and lazy backfill worker (`weatherWorker`), extending the roadmap's original forecast-only scope via Iteration 84b.

---

## 3. GEOGRAPHIC CELL & CACHING MODEL

### 3.1 Spatial Grouping via GeoHash

Coordinates are mapped into geographic cells encoded with GeoHash at precision 6 (approximately 1.2 km × 0.6 km). All requests within the same cell share cached forecast data, shielding upstream weather providers from rate-limit exhaustion.

### 3.2 Cache-Aside & Promise Deduplication

- **Physical TTL**: 2 hours fresh + 24 hours stale grace window.
- **Promise Coalescing**: In-flight deduplication guarantees that concurrent requests for the same cold cell result in exactly one upstream HTTP call.
- **Degradation Policy**: If Open-Meteo is unavailable, cached entries within the grace window are served with `cache.stale = true`. If nothing is servable, a clean 503 `ServiceUnavailableError` is returned without leaking provider URLs or internal details.

---

## 4. DURABLE HISTORY & LAZY BACKFILL

### 4.1 Persistence Model

- **`weather_daily`**: Compound unique index `{ cell: 1, date: 1 }`. Stores civil daily records (`YYYY-MM-DD`) with temperature measurements and daily precipitation total. Absent measurements are omitted (never stored or returned as `null`).
- **`weather_cells`**: Tracks requested cells with `_id = cell`, centroid coordinates, and backfill progress (`coveredFrom`, `coveredTo`, `lastBackfillAt`).

### 4.2 Lazy Asynchronous Backfill

Whenever a cell is requested via forecast or history, it is registered in `weather_cells`. A standalone background worker (`weatherWorker`) periodically queries Open-Meteo's ERA5 historical archive for due cells up to the 5-day ERA5 finalization lag, advancing coverage idempotently.

---

## 5. API CONTRACTS

- `GET /api/v1/weather/forecast?latitude={lat}&longitude={lon}&days={1..16}` (Bearer auth required)
- `GET /api/v1/weather/history?latitude={lat}&longitude={lon}&from={YYYY-MM-DD}&to={YYYY-MM-DD}` (Bearer auth required)
