# Runbook: one-shot weather run (Railway cron)

The deployed weather worker is a scheduled **one-shot run**: a process starts, runs the ERA5 history backfill and then the climatology refresh once, closes its database connection and exits. Compute is paid only while a run lasts. The long-running mode (`npm run weather:dev`, `npm run start:weather`, `npm run dev:services`) stays for local development. See [weather.md §4.2](../spec/modules/weather.md#42-lazy-asynchronous-backfill).

## What one run does

1. Connects to MongoDB.
2. Runs the backfill: reads the spending of the last 24 h from `weather_archive_spending`, then fetches pending ERA5 chunks within the per-minute, per-hour and per-day budget.
3. Runs the climatology refresh, even if the backfill failed.
4. Closes the connection and exits.

| Exit | When                                                                                                                                                                                                  |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | Both steps completed without an unexpected error and the connection closed. This includes: no tracked cells, provider rate limit, daily budget used up.                                               |
| `1`  | Invalid configuration · connection failed · backfill or climatology refresh failed · closing the connection failed · `SIGTERM`/`SIGINT` received · maximum run duration reached · uncaught exception. |

## Railway cron service setup

| Setting        | Value                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Start command  | `npm run start:weather:once` (built output, `node ./dist/src/apps/weatherWorker/runOnce.js`)                                                |
| Cron schedule  | `0 */6 * * *` (every 6 h; Railway evaluates cron schedules in UTC)                                                                          |
| Restart policy | **Never**. The next scheduled execution is the retry. A restart loop on a failing run would spend the archive budget again and again.       |
| Variables      | Same as the weather worker: Mongo connection, `OPEN_METEO_ARCHIVE_URL`, `WEATHER_HTTP_TIMEOUT_MS`, `WEATHER_ARCHIVE_*`, plus the one below. |

| Variable                      | Default          | Meaning                                                                                                                                     |
| ----------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `WEATHER_RUN_MAX_DURATION_MS` | `18000000` (5 h) | Maximum duration of one run. Integer from 1 to 2147483647 (Node's timer limit), otherwise the run exits `1` at start-up without connecting. |

`WEATHER_BACKFILL_INTERVAL_MS` only applies to the long-running mode; the cron schedule replaces it.

### Why the maximum run duration matters

Railway skips a scheduled execution while the previous one is still running, and it does not kill a hung deployment. Without a limit, one hung run would block every later execution. `WEATHER_RUN_MAX_DURATION_MS` ends the run instead. Keep it **below the 6 h schedule**, or executions are skipped while a long run lasts. Per-minute throttling can legitimately stretch a run to hours, so do not set it much lower than the default either.

### Switching from the long-running service

1. Remove (or stop) the long-running weather service first.
2. Create the cron service with the settings above.
3. Check the first execution's logs (below).

Only **one weather execution at a time per database**. There is no lock: a manual run while the cron one is running may fetch the same chunk twice. The budget still holds, because both processes record their spending in `weather_archive_spending` before each request.

## What a stop does

On `SIGTERM`, `SIGINT` or the maximum run duration, the run closes the database connection at once without waiting for the step in progress, and exits `1`. The chunk in flight is discarded and fetched again by a later run; chunks already stored and the spending already recorded are kept. A second signal while stopping is ignored.

## Log lines (logger `weatherWorker`)

| Level        | Message                                                                                      |
| ------------ | -------------------------------------------------------------------------------------------- |
| info         | `Weather one-shot run started`                                                               |
| error        | `Weather backfill tick failed` + error                                                       |
| error        | `Weather climatology refresh failed` + error                                                 |
| error        | `Weather one-shot run could not connect to the database` + error                             |
| error        | `Weather one-shot run could not start: invalid configuration` + error                        |
| error        | `Weather one-shot run failed unexpectedly` + error (building the run's components failed)    |
| warn         | `Weather one-shot run stopped: received <signal>`                                            |
| warn         | `Weather one-shot run stopped: reached the maximum run duration of <ms> ms`                  |
| error        | `Weather one-shot run could not close the database connection` + error                       |
| info / error | `Weather one-shot run ended: <succeeded \| failed> in <seconds> s` (error level when failed) |

The backfill's own lines (`Weather backfill run started for <n> cells`, the spending summary with the pending cells, rate-limit and skipped-chunk warnings) appear inside the run unchanged.

### Reading a run

- `ended: succeeded` with `pending cells: … 0` → nothing left to fetch.
- `ended: succeeded` with pending cells and `0.0 left in the daily budget` → the budget is used up; later runs continue.
- `stopped: reached the maximum run duration` repeatedly → the run is hung or throttled for hours; check provider latency (`WEATHER_HTTP_TIMEOUT_MS`) and the budget limits.
- `could not connect to the database` → check the Mongo variables and network; the next schedule retries.

## Running it by hand

- Local, against the Docker Mongo: `npm run weather:once; echo "exit=$?"`.
- Built output: `npm run build && npm run start:weather:once`.
