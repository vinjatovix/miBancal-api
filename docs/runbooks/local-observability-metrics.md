# Runbook: local metrics in Grafana

The API, the outbox worker and the consumer worker send metrics over OTLP to the same local Grafana stack as the logs ([logs runbook](local-observability-logs.md), [ADR 0006](../adr/0006-opentelemetry-and-grafana-observability.md); traces are in the [traces runbook](local-observability-traces.md)). Prometheus inside the stack stores them; Grafana shows them in the **Agro · Metrics** dashboard and evaluates the [alert rules](#alert-rules). The weather worker sends no metrics.

## Start the stack and turn the export on

```bash
npm run docker:infra
```

The stack, its ports and its volume are those of the [logs runbook](local-observability-logs.md#start-the-stack). The dashboard and the alert rules load from the repository on start; nothing has to be imported.

| Variable (in `.env`)                                                   | Effect                                                                                                         |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`                    | Logs and metrics on. Unset or empty (and no metrics endpoint): metrics off.                                    |
| `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=http://localhost:4318/v1/metrics` | Optional: metrics only, takes precedence over the base endpoint.                                               |
| `OTEL_METRIC_EXPORT_INTERVAL=15000`                                    | Milliseconds between exports. The SDK default, 60000, brings the outbox lag and the alerts close to 2 minutes. |
| `OTEL_METRIC_EXPORT_TIMEOUT` (default 30000)                           | Most milliseconds an export may take; cut down to the interval when longer.                                    |
| `OTEL_SDK_DISABLED=true`                                               | Logs and metrics off, even with an endpoint.                                                                   |

Tests (`NODE_ENV=test`) never export: the instruments exist but measure nothing. Restart the processes after changing these variables.

When the stack is down, each process prints **one** JSON `telemetry` line `Metric export to the OTLP endpoint is failing` and keeps serving and processing; when it comes back, one `…has recovered` line. These notices are independent of the logs ones. A failed export is not queued for later: the next export sends the current totals, so memory does not grow while the stack is down. On a normal stop, the last values are sent within the same 5 seconds as the logs.

## Metrics

Prometheus names: dots become underscores, `s` adds `_seconds`, counters add `_total`. Every series carries `job` (the process name), `service_name`, `deployment_environment_name` (`local` here) and `otel_scope_name="agro-back"`. On Railway, series also carry `instance` from the replica id (`RAILWAY_REPLICA_ID`); locally they have none.

| Metric (OTLP)                   | Series in Prometheus                                            | Process                                        | Labels                                                                         | Meaning                                                                                                                         |
| ------------------------------- | --------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `http.server.request.duration`  | `http_server_request_duration_seconds_bucket`, `_sum`, `_count` | `agro-api`                                     | `http_request_method`, `http_route`, `http_response_status_code`, `error_type` | Duration of each request, from the first middleware to the response. `_count` is the number of requests.                        |
| `agro.outbox.lag`               | `agro_outbox_lag_seconds`                                       | `outbox-worker`                                | —                                                                              | Seconds the oldest pending outbox event has waited; `0` with nothing pending; no sample when not measured.                      |
| `agro.consumer.retry.messages`  | `agro_consumer_retry_messages_total`                            | `consumer-worker`                              | `agro_event_name`, `agro_retry_level`                                          | Messages sent to a retry topic, counted once the broker acknowledged them.                                                      |
| `agro.consumer.dlq.messages`    | `agro_consumer_dlq_messages_total`                              | `consumer-worker`                              | `agro_event_name`, `agro_dlq_reason`                                           | Messages sent to the dead letter topic, counted once the broker acknowledged them.                                              |
| `agro.consumer.group.joins`     | `agro_consumer_group_joins_total`                               | `consumer-worker`                              | —                                                                              | Times the consumer worker joined its consumer group (each start and each rebalance).                                            |
| `agro.dependency.heartbeat.age` | `agro_dependency_heartbeat_age_seconds`                         | `agro-api`, `outbox-worker`, `consumer-worker` | `agro_dependency` (`mongodb`; also `kafka` in `consumer-worker`)               | Seconds since the last successful MongoDB driver heartbeat or Kafka consumer group heartbeat; since start before the first one. |

| Label                       | Values                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `http_request_method`       | `GET` `HEAD` `POST` `PUT` `DELETE` `CONNECT` `OPTIONS` `TRACE` `PATCH`, or `_OTHER` for any other method                       |
| `http_route`                | the route template (`/api/v1/beds/:id`), or `unmatched` for requests no route took: rate limiter, body parser, unknown paths   |
| `http_response_status_code` | the status sent; absent when the client cut the request                                                                        |
| `error_type`                | `aborted` when the client cut the request before the response ended; absent otherwise                                          |
| `agro_event_name`           | an event the consumer worker subscribes to, or `_OTHER`                                                                        |
| `agro_retry_level`          | the retry level label (`5s`, `30s`, `5m` by default)                                                                           |
| `agro_dlq_reason`           | `exhausted` (no retry level left), `non-retryable` (every failing consumer rejected it for good), `corrupt` (bad retry header) |

No label holds a URL, a path the client sent, a query string, a token, an IP, a user, or a request, resource or event id. Histogram buckets (seconds): `0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.15, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10`; the latency budgets (100 ms reads, 150 ms writes) are bucket edges.

## Dashboard "Agro · Metrics"

Grafana → Dashboards → **Agro · Metrics**. **Metrics** and **Traces** pick the datasources (default `prometheus` and `tempo`), **Environment** one environment at a time (default `local`), and **Route** filters the API panels (several routes, or All). Every query also filters `deployment_environment_name="$environment"` (TraceQL: `resource.deployment.environment.name`); the table below leaves that filter out. Queries are in `docker/grafana/dashboards/agro-metrics.json`; each is a PromQL query you can paste into Explore → Prometheus, replacing `$__rate_interval` with a range such as `[5m]` and `$route` with a route or `.+`.

| Panel                                      | Query                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requests per second by route               | `sum by (http_route) (rate(http_server_request_duration_seconds_count{job="agro-api",http_route=~"$route"}[$__rate_interval]))`                                                                                                                                                                                         |
| 5xx ratio by route                         | `sum by (http_route) (rate(http_server_request_duration_seconds_count{job="agro-api",http_route=~"$route",http_response_status_code=~"5.."}[$__rate_interval])) / sum by (http_route) (rate(http_server_request_duration_seconds_count{job="agro-api",http_route=~"$route"}[$__rate_interval]))`                        |
| 4xx ratio by route                         | the same with `http_response_status_code=~"4.."`                                                                                                                                                                                                                                                                        |
| Duration p95 by route, p50 and p99 overall | `histogram_quantile(0.95, sum by (le, http_route) (rate(http_server_request_duration_seconds_bucket{job="agro-api",http_route=~"$route"}[$__rate_interval])))`, and with `0.5` and `0.99` grouped only by `le`, over all the selected routes — lines at 100 ms and 150 ms                                               |
| Reads over 100 ms / writes over 150 ms     | `1 - sum(rate(http_server_request_duration_seconds_bucket{job="agro-api",http_request_method=~"GET\|HEAD",le="0.1"}[$__rate_interval])) / sum(rate(http_server_request_duration_seconds_count{job="agro-api",http_request_method=~"GET\|HEAD"}[$__rate_interval]))`; writes: `POST\|PUT\|PATCH\|DELETE` and `le="0.15"` |
| Rejected before the router, by status      | `sum by (http_response_status_code) (rate(http_server_request_duration_seconds_count{job="agro-api",http_route="unmatched"}[$__rate_interval]))`                                                                                                                                                                        |
| Outbox lag                                 | `max(agro_outbox_lag_seconds{job="outbox-worker"})` — orange from 60 s, red from 300 s; "Outbox worker not reporting" when the worker is not exporting or cannot measure                                                                                                                                                |
| Retries by level and event                 | `sum by (agro_retry_level, agro_event_name) (increase(agro_consumer_retry_messages_total{job="consumer-worker"}[$__rate_interval]))`                                                                                                                                                                                    |
| DLQ messages by event and reason           | `sum by (agro_event_name, agro_dlq_reason) (increase(agro_consumer_dlq_messages_total{job="consumer-worker"}[$__rate_interval]))`                                                                                                                                                                                       |
| Consumer group joins                       | `sum(increase(agro_consumer_group_joins_total{job="consumer-worker"}[$__rate_interval]))` — a burst means the group is rebalancing                                                                                                                                                                                      |
| Failed traces (Tempo, TraceQL)             | `{status=error}`, any process; the Route control does not apply                                                                                                                                                                                                                                                         |
| Slow requests: traces (Tempo, TraceQL)     | `{resource.service.name="agro-api" && kind=server && span.http.route=~"$route" && ((span.http.request.method=~"GET\|HEAD" && duration>100ms) \|\| (span.http.request.method=~"POST\|PUT\|PATCH\|DELETE" && duration>150ms))}`                                                                                           |

**Reads over 100 ms / writes over 150 ms** turns orange at 5 % and red at 10 %; both values are provisional.

Retries, DLQ messages and consumer group joins draw one bar per 5 minutes or more, so an event shows about once. The count is an estimate, because `increase` extrapolates to its window.

The last two panels list up to 20 traces of the selected time range; a trace id opens the trace ([traces runbook](local-observability-traces.md)).

## Alert rules

Grafana → **Alerting** → **Alert rules**, folder **Agro**, groups `agro`, evaluated every 30 s, `agro-backups`, every 5 minutes, and `agro-email-quota`, every 10 minutes. They are loaded from `docker/grafana/alerting/agro-alerts.yaml`. No contact point is configured: state changes stay in the local Grafana, and nothing leaves the machine.

`No database copy in 26 hours` always fires in the local stack, because no copy is scheduled there. That is correct, and it notifies nobody.

Every rule except the reminder `Restore check of every 3 months` filters `deployment_environment_name="local"`. Every rule reads its datasource from `${AGRO_PROMETHEUS_UID}` or `${AGRO_LOKI_UID}`, which `docker/docker-compose.yml` sets to `prometheus` and `loki`. The environment is written literally because Grafana fills in `${…}` in a rule's `datasourceUid` but not inside its query. `npm run grafana:upload` rewrites the matcher to `prod` and the UIDs to `grafanacloud-prom` and `grafanacloud-logs` for Grafana Cloud ([production runbook](production-observability.md)). Processes tagged `dev` or `prod` never fire the local rules. The Prometheus queries below leave the environment filter out.

### Outbox events waiting over 5 minutes

- **Query**: `max(agro_outbox_lag_seconds{job="outbox-worker"})`, fires above `300` for `30s` (two evaluations in a row). Severity `critical`.
- **No data**: state `NoData`, not `Alerting`: the outbox worker is stopped, not exporting, or cannot reach MongoDB (it then logs one `Outbox lag measurement failed` warning).
- **When it fires**: check that the outbox worker is running and its logs (`{service_name="outbox-worker"} | detected_level=~"warn|error"`); check that Kafka is up (`docker ps`, Kafka UI). An event that the broker refuses also keeps the rule active and can hide others: look for `Outbox event refused by the broker`, written once per event and process, and see [event-delivery-recovery.md](event-delivery-recovery.md). Once events flow again, the lag drops to `0` and the rule resolves within about 45 s.

### Domain event sent to the DLQ

- **Query**: `sum(increase(agro_consumer_dlq_messages_total{job="consumer-worker"}[24h]))`, fires above `0` at once. Severity `critical`.
- **No data**: `Normal` (consumer worker not running, or no failure yet).
- **When it fires**: the panel "DLQ messages by event and reason" names the event and the reason; the consumer worker logs `Domain event dead-lettered` with the event id and last error (`{service_name="consumer-worker"} | event="domain-event.dead-lettered"`). The rule keeps firing for 24 hours after the last dead letter, so one that nobody saw happen still shows; it then resolves on its own.

### 3 API 5xx responses in 15 minutes

- **Query** (Loki): `sum(count_over_time({service_name="agro-api"} |= "Request completed" | http_response_status_code >= 500 [15m]))`, fires above `2` at once. Severity `warning`.
- **No data**: `Normal`: the query returns nothing while no request fails.
- **Threshold**: 3 answers, over all routes and whatever the traffic. Provisional; review it by 2027-02-28.
- **When it fires**: the steps are in the [production runbook](production-observability.md#3-api-5xx-responses-in-15-minutes); use `local` in its queries.

### MongoDB unreachable

- **Query**: `max by (job) (agro_dependency_heartbeat_age_seconds{agro_dependency="mongodb"})`, fires above `60` for `2m`. Severity `critical`.
- **No data**: `Normal`: a stopped or scaled-down process sends nothing.
- **When it fires**: the `job` label names the process. The MongoDB driver heartbeats every 10 s, so a minute without one means the process lost the database. Check MongoDB (`docker ps`) and the process's warnings.

### Kafka unreachable

- **Query**: `max by (job) (max_over_time(agro_dependency_heartbeat_age_seconds{agro_dependency="kafka"}[10m]))`, fires above `120` for `1m`. Severity `critical`.
- **Resolves** up to 10 minutes after the recovery: the highest age of the last 10 minutes counts, also from a process that ended, so a restart during an outage does not resolve it.
- **Covers** the consumer worker only, whose consumer group heartbeats every 3 s. The outbox worker's producer has no idle heartbeat; the outbox lag rule covers it.
- **When it fires**: check Kafka (`docker ps`, Kafka UI) and the consumer worker's warnings. The steps are in the [production runbook](production-observability.md#kafka-unreachable).

### MongoDB connection failed at start

- **Query** (Loki): `count_over_time({deployment_environment_name="local"} |= "MongoDB connection failed after all attempts" [5m])`, fires above `0`. Severity `critical`.
- **Covers** a process that gives up after its 3 connection attempts and exits: its heartbeat age never reaches 60 s. The rule matches the fixed message of `MongoClientFactory`; changing that text means changing the rule.

### Consumer group keeps rebalancing

- **Query**: `sum(increase(agro_consumer_group_joins_total{job="consumer-worker"}[15m]))`, fires above `10` at once. Severity `critical`.
- **Threshold**: `increase` extrapolates to the window, so it compares an estimate rather than an exact count; five redeploys in a row measured 6.07 for 5 real joins, which is why the threshold is `10`. The value is provisional until it is reviewed against real redeploys.
- **No data**: `Normal` (consumer worker not running or exporting).
- **Covers** a worker that keeps leaving and rejoining its group and so barely consumes. It does not cover a worker that crashes and restarts in a loop: its counter restarts at `0` with each process. When the cause is the broker, [Kafka unreachable](#kafka-unreachable) covers that worker.
- **When it fires**: the panel "Consumer group joins" shows when the burst began; check the consumer worker's warnings (`{service_name="consumer-worker"} | detected_level="warn"`), a slow message holding the batch past the session timeout, and the broker (`docker ps`, Kafka UI). The rule resolves on its own 15 minutes after the last join.

### Failed sign-ins above 50 in 15 minutes

- **Query**: `sum(increase(http_server_request_duration_seconds_count{job="agro-api",http_request_method="POST",http_route=~"/api/v1/auth/(login|google|github)",http_response_status_code="401"}[15m]))`, fires above `50` at once (`for: 0s`). Severity `warning`.
- **Threshold**: `50` is provisional until it is reviewed against real failed sign-ins.
- **No data**: `Normal` (no sign-in has failed since the API started).
- **Covers** `401` answers of `POST /api/v1/auth/login`, `/api/v1/auth/google` and `/api/v1/auth/github`, summed over all clients. It sees credential stuffing spread over many addresses, each under the per-address `authentication` limiter.
- **Does not cover** the `429` refusals of the `authentication` limiter, or the `400` answers of `activate` and `password/reset` (invalid or expired token).
- **Limit**: `increase` misses the increment that creates a series. Where Prometheus does not ingest created timestamps (see [Limitations](#limitations)), the `401` answers of the first export interval after each process start stay invisible to the rule.
- **When it fires**: run the probing query of the [Security row](local-observability-logs.md#security-row), narrowed to the sign-in routes, to see which addresses fail and where. The rule resolves on its own once 15 minutes pass at or below the threshold.

### Consumer worker stopped sending data

- **Query**: `absent_over_time(agro_dependency_heartbeat_age_seconds{job="consumer-worker",agro_dependency="mongodb"}[15m])`, fires above `0`. Severity `critical`.
- **No data**: `Normal`: the query returns nothing while the worker sends data.
- **In the local stack it fires whenever the consumer worker is not running.** That is expected, and it notifies nobody.
- **When it fires** in production: the steps are in the [production runbook](production-observability.md#consumer-worker-stopped-sending-data).

### API stopped sending data

- **Query**: `absent_over_time(agro_dependency_heartbeat_age_seconds{job="agro-api",agro_dependency="mongodb"}[15m])`, fires above `0`. Severity `critical`.
- **No data**: `Normal`: the query returns nothing while the API sends data.
- **In the local stack it fires whenever the API is stopped** for 15 minutes, or has not sent data yet. That is expected, and it notifies nobody.
- **When it fires** in production: the steps are in the [production runbook](production-observability.md#api-stopped-sending-data).

### Sensitive account changes

These three rules of the group `agro` read Loki, not Prometheus. Their meaning, threshold and steps are in the production runbook: [Administrator role granted](production-observability.md#administrator-role-granted), [Registrations above 20 in 15 minutes](production-observability.md#registrations-above-20-in-15-minutes) and [Password reset requests above 20 in 15 minutes](production-observability.md#password-reset-requests-above-20-in-15-minutes).

The rule of the group `agro-email-quota` also reads Loki: [Emails sent above 50 in 24 hours](production-observability.md#emails-sent-above-50-in-24-hours).

## Everyday queries

Run them in Grafana → Explore → Prometheus.

| Question                                       | PromQL                                                                                                                                                                            | Returns                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Errors of one route, by status                 | `sum by (http_response_status_code) (increase(http_server_request_duration_seconds_count{job="agro-api",http_route="/api/v1/beds/:id",http_response_status_code=~"[45].."}[1h]))` | one value per 4xx/5xx status in the last hour        |
| Requests rejected before the router, last hour | `sum by (http_response_status_code) (increase(http_server_request_duration_seconds_count{job="agro-api",http_route="unmatched"}[1h]))`                                            | `429`, `400`, `413`, `415`, `404`… with their counts |
| Ten slowest routes (p95, last hour)            | `topk(10, histogram_quantile(0.95, sum by (le, http_route) (rate(http_server_request_duration_seconds_bucket{job="agro-api"}[1h]))))`                                             | ten routes with their p95 in seconds                 |
| Events with the most retries (last 24 h)       | `topk(5, sum by (agro_event_name) (increase(agro_consumer_retry_messages_total{job="consumer-worker"}[24h])))`                                                                    | five event names with their retries                  |
| Aborted requests by route                      | `sum by (http_route) (increase(http_server_request_duration_seconds_count{job="agro-api",error_type="aborted"}[1h]))`                                                             | routes whose clients cut the request                 |
| Number of route groups (cardinality check)     | `count(count by (http_route) (http_server_request_duration_seconds_count{job="agro-api"}))`                                                                                       | at most the registered routes plus `unmatched`       |
| Total requests counted since start             | `sum(http_server_request_duration_seconds_count{job="agro-api"})`                                                                                                                 | the requests the API answered since it started       |

## Keep a change made in Grafana

The files are the source of truth.

- **Dashboard**: edit it in Grafana, then Dashboard → **Export** → **Export as JSON** with "Export the dashboard to use in another instance" **off**. Keep `"uid": "agro-metrics"` and every datasource as the dashboard variable (`${prometheus}`, `${tempo}`), not a concrete uid, overwrite `docker/grafana/dashboards/agro-metrics.json`, and reload as in the [logs runbook](local-observability-logs.md#keep-a-dashboard-change).
- **Alert rules**: Grafana refuses or forgets on restart a change to a provisioned rule. Copy it to a new rule in the UI, or edit the YAML directly. To bring a rule from the UI into the repo: **Alerting** → **Alert rules** → **Export** (YAML), replace the `agro` group in `docker/grafana/alerting/agro-alerts.yaml` (keep the `uid`s, put back the `${AGRO_…}` placeholders and write no other `$`), then restart the container (`docker restart agro-api-lgtm`). A rule removed from the file stays in the volume of the local Grafana and keeps firing: add its `uid` to `deleteRules`, at the top of the file.

## Limitations

- Counters live in the process: a restart starts them again from `0`. `rate` and `increase` handle the reset.
- A counter series that appears with its first increment hides that increment from `increase`. The retry, DLQ and group join series start at `0` when the consumer worker starts, so the first dead letter fires the alert. HTTP series are new for each route and status: the stack passes `--enable-feature=created-timestamp-zero-ingestion` to Prometheus so that the first failures of a route count too. The rule `3 API 5xx responses in 15 minutes` reads the log and does not depend on that option.
- Locally, two copies of the same process would write the same series: there is no replica id outside Railway. The outbox lag uses `max` for that reason.
- No notification leaves the machine.
