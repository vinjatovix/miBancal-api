# MODULE: OBSERVABILITY & TELEMETRY PIPELINE

version: 2.0.0
source-spec: v1.4.0
status: evolving

---

## 1. PURPOSE `[TARGET STATE (Pending [Phase 6](../../roadmap.md#phase-6-observability), Iterations 43–45)]`

Defines how MiBancal's processes report what they do (logs, metrics and traces) and where that data goes. Every process is instrumented with OpenTelemetry and exports over OTLP to the Grafana stack: Loki for logs, Prometheus for metrics, Tempo for traces, Grafana to query, chart and alert. The decision and the plan it replaces (Winston → Kafka → Vector → Loki) are recorded in [ADR 0006](../../adr/0006-opentelemetry-and-grafana-observability.md).

**Current state:** since [Iteration 45](../../roadmap.md#iteration-45-export-telemetry-from-production-and-retire-the-file-and-mongodb-log-transports) (release A), Railway's `dev` and `prod` environments both export logs, metrics and traces to one Grafana Cloud free-tier stack in the EU region, told apart by `deployment_environment_name` (see the [production runbook](../../runbooks/production-observability.md)). Locally, every process exports to the `grafana/otel-lgtm` container under `local` ([logs](../../runbooks/local-observability-logs.md), [metrics](../../runbooks/local-observability-metrics.md), [traces](../../runbooks/local-observability-traces.md)). No process writes log files or MongoDB log entries any more: logs go to the console and to the export only. Release B dropped the old `logs` collection (migration `20261215230000-drop-logs-collection`).

---

## 2. PIPELINE

```
[ API · outbox worker · consumer worker · weather worker ]
   Winston logs + OpenTelemetry SDK (metrics, traces)
            │
            │ OTLP (batched, bounded queue)
            ▼
[ OTLP endpoint ]  local: grafana/otel-lgtm container · production: managed Grafana endpoint
            │
   ┌────────┼─────────┐
   ▼        ▼         ▼
 Loki   Prometheus  Tempo  ◄──── [ Grafana (dashboards, alerts, trace ↔ log links) ]
```

Each process sets the `service.name` resource attribute: `agro-api`, `outbox-worker`, `consumer-worker`, `weather-worker`. The console stays in every environment: it is what Railway's log viewer reads. With `NODE_ENV=production` it writes one masked JSON object per line to standard output (`level`, `service`, `timestamp`, `message`, `error` when given, and the entry's fields); development keeps the colored line format; `test` stays silent unless `TEST_LOGS` is set.

### 2.1 Environments `[CURRENT STATE (Done in [Iteration 45](../../roadmap.md#iteration-45-export-telemetry-from-production-and-retire-the-file-and-mongodb-log-transports), release A)]`

The exporters are configured only through the standard OpenTelemetry environment variables, so no code changes between environments.

| Environment       | `OTEL_EXPORTER_OTLP_ENDPOINT`     | `OTEL_EXPORTER_OTLP_HEADERS` | `deployment.environment.name` |
| ----------------- | --------------------------------- | ---------------------------- | ----------------------------- |
| `test`            | unset: nothing is exported        | —                            | —                             |
| Local development | the `grafana/otel-lgtm` container | —                            | `local` (code default)        |
| Railway `dev`     | the managed stack's OTLP endpoint | the dev access token         | `dev`                         |
| Railway `prod`    | the same endpoint                 | the prod access token        | `prod`                        |

- `deployment.environment.name` is set through `OTEL_RESOURCE_ATTRIBUTES`, as a Railway shared variable of each environment. `NODE_ENV` never tells the environments apart: it describes how Node runs, not where it is deployed.
- Both Railway environments share one managed stack. Each has its own access token, so one can be revoked without touching the other.
- The code sets `deployment.environment.name=local` when `OTEL_RESOURCE_ATTRIBUTES` names none.
- **Gate for deployed processes:** with `NODE_ENV=production` and an endpoint set, the environment must be `dev` or `prod`. Otherwise every signal stays off, one `telemetry` error line says why, and the process keeps serving. `startTelemetry` and the logger's OTLP transport read the same rule.
- **Instrumentation check:** each `instrumentation.ts` sets a global marker; each entry point writes one `telemetry` error line when an endpoint is set and the marker is missing (a start command without `--import`), and keeps starting. The start commands are listed in the [production runbook](../../runbooks/production-observability.md#start-commands).
- **Replica identity:** the metrics, and only the metrics, carry `service.instance.id` from `RAILWAY_REPLICA_ID`, so two replicas write distinct series; logs and traces leave it out, so Loki indexes no new label. The host detector is not used: Railway's container id would start new series at each deploy.
- Telemetry notices (export outage and recovery, start failure, the two errors above) are JSON lines with `service: "telemetry"` on the console only; they never enter the export they report on.
- Dashboards have one selector per datasource and a single-select `environment` selector; alert rules filter `deployment_environment_name="local"` literally (Grafana does not fill in placeholders inside a query) and read their datasource UIDs from `${AGRO_PROMETHEUS_UID}` and `${AGRO_LOKI_UID}`, set by `docker-compose.yml`; `npm run grafana:upload` rewrites the matcher to `prod` and renders the Cloud UIDs. The trace sampling rate is set per environment.

---

## 3. SIGNALS

### 3.1 Logs `[CURRENT STATE (Done in [Iteration 43](../../roadmap.md#iteration-43-ship-structured-logs-to-loki-through-opentelemetry), local stack only)]`

- Code keeps logging through `buildLogger` (Winston). Each process loads its `src/apps/<app>/instrumentation.ts` with `--import` before its entry point; when an endpoint is set and `NODE_ENV` is not `test`, it starts the OpenTelemetry Node SDK for logs only, and the root logger gains an OpenTelemetry transport that turns each entry into an OTLP log record (`http/protobuf`, batched, queue bounded at 2048 records). Without an endpoint the SDK is not loaded.
- Record shape: severity from the Winston level (`debug` 5, `info` 9, `warn` 13, `error` 17) and `severity_text` with the level; body = the message; the logger name becomes the `component` attribute; the error passed to `warn`/`error` becomes `exception.type`, `exception.message` and `exception.stacktrace`; meta keys keep their names. The Winston `service`, `timestamp` and `error` fields are not sent as attributes.
- Request logs carry `http.request.method`, `http.route` (the route template, or `unmatched`), `http.response.status_code`, `http.server.request.duration_ms` (milliseconds, two decimals), `request.id` (only when `x-request-id` arrives) and `http.request.aborted`. The message is fixed text (`Request completed`, or `Request aborted` at level `warn`). The request data travels in fields: `url.path` (the path asked for, not the template, without its query), `client.address`, and `user_agent.original`, `origin`, `referer` (without its query) and `cloudflare.worker` (the `CF-Worker` header: the Cloudflare zone whose Worker sent the request, forgeable by anyone who reaches the origin directly) when the header arrives. `client.address` trusts Railway's proxy and, past it, only Cloudflare's published ranges, so it is the real client whether the Cloudflare proxy is on or off; a request sent from a Cloudflare Worker shows the Worker's Cloudflare address and can forge the entries to its left. No field holds the query string.
- Rate limit entries: each mounted limiter (`global`, `authentication`, `registration`, `forgotPassword`, `user`) writes one `warn` entry with the fixed message `Rate limit reached` (component `rateLimiter`) at the first refusal of a client key in a window, so there is one entry per limiter, client key and window in each replica. Each limiter remembers the windows it already reported (one reset time per refused key, dropped once the window ends): the count alone is not enough, because the `authentication` limiter takes a late successful sign-in off it and a client can land exactly one over the limit twice in one window. An IPv6 client key is its /56 range. The `429` answer does not change. The entry carries `agro.rate_limiter` (the limiter name), `client.address`, `http.request.method`, `http.route` (`unmatched` for `global`, which runs before the router), `url.path`, `request.id` when `x-request-id` arrives, `user_agent.original` and `cloudflare.worker` when the header arrives, and `userId` only for the `user` limiter with a signed-in client. A `global` refusal writes no request log, so this entry is its only trace with an address. No metric counts these entries, and `strictLimiter`, which is not mounted, writes none.
- Messages are fixed text; the data of each entry (ids, cells, counts, reasons) goes in meta fields, so it can be filtered in Loki and reached by masking rules, and the error goes in the error parameter, never in the meta. Entries written while handling a request (authentication rejections, unexpected errors) carry `http.request.method`, `http.route`, `url.path` (no query), `client.address` (Express's `req.ip`, resolved through Railway's proxy and Cloudflare's ranges only) and `request.id` when it arrives. The development console prints the fields after the message and the error stack below it.
- The raw error for the export and the console-only text of a simulated email travel under symbol keys of the Winston entry, which the JSON console line never carries.
- **Labels:** Loki indexes only the labels it sets by default for OTLP: `service_name` (`agro-api`, `outbox-worker`, `consumer-worker`, `weather-worker`) and `deployment_environment_name` when `OTEL_RESOURCE_ATTRIBUTES` sets it, with no custom Loki configuration. The log resource carries no `service.instance.id`, so restarts and replicas add no label values. The level is structured metadata (`detected_level`), not a label, and so are every record attribute (dots become underscores: `http_route`, `request_id`, `exception_message`…) and the `process.*` resource attributes.
- When the endpoint is unreachable, each process writes one console warning per outage and one when it recovers, keeps serving, and drops new records once the queue is full. On a normal stop it waits at most 5 s to flush the queue.
- A process that fails to start, or stops on an uncaught exception or an unhandled rejection, logs the error once through its logger (console and export), waits at most 5 s to flush the export and exits with 1. Only when the logger itself throws does it write one masked JSON line to standard error instead.
- The MongoDB client factory (`MongoDB client connected`, `MongoDB connection failed, retrying`, `MongoDB connection failed after all attempts`), `kafkajs` (through the process logger, with `namespace` as a field; a broker error reply that its connection logs and rethrows, such as a heartbeat answered during a rebalance, is written as a warning, because the client retries it and the consumer or producer logs as an error the failure it cannot recover from) and a route file that fails to load (`Failed to load route file`) all log through the logger. ESLint `no-console` guards `src/`; the notice writer and the fatal-error fallback are its only exceptions.
- The `Agro · Logs` dashboard (`docker/grafana/dashboards/agro-logs.json`) is provisioned on start; its Security row covers scanning, probing, rate limits reached, top failed requests, top successful requests, self-declared bots, and catalog detail reads; the [runbook](../../runbooks/local-observability-logs.md) lists the queries.
- Every log record exported from inside a span carries its `trace_id` and `span_id` ([Iteration 43c](../../roadmap.md#iteration-43c-trace-a-request-through-the-outbox-and-kafka-to-its-consumers), §3.3); the console keeps its shape.

### 3.2 Metrics `[CURRENT STATE (Done in [Iteration 43b](../../roadmap.md#iteration-43b-expose-request-and-outbox-metrics-to-prometheus), local stack only)]`

- The same Node SDK start-up adds a periodic metric reader (OTLP `http/protobuf`) in the API, the outbox worker and the consumer worker; the weather worker exports none. Metrics are on when `NODE_ENV` is not `test`, `OTEL_SDK_DISABLED` is not `true` and `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` or `OTEL_EXPORTER_OTLP_ENDPOINT` is set; the interval and timeout come from `OTEL_METRIC_EXPORT_INTERVAL` (`15000` locally) and `OTEL_METRIC_EXPORT_TIMEOUT`. Without a provider the instruments are no-ops and nothing is measured for export. Instruments live under the scope `agro-back`.
- **API:** the histogram `http.server.request.duration` (seconds, buckets with edges at the 100 ms and 150 ms budgets) is recorded once per request by a middleware mounted before CORS, the global rate limiter and the body parsers, so `429`, `400` and `413` answers count too. Its only attributes are `http.request.method` (`_OTHER` for non-standard methods), `http.route` (the route template, or `unmatched`), `http.response.status_code`, and `error.type = aborted` instead of the status when the client cut the request. The request count is the histogram's count. Raw URLs, query strings, ids and IPs are never attributes.
- **Outbox lag:** the observable gauge `agro.outbox.lag` (seconds, no attributes) reads, at each export, the `createdAt` of the oldest pending outbox event through the `outbox_processedAt_id` index (`maxTimeMS` 2 s); `0` with nothing pending. When MongoDB does not answer it observes nothing, so the series shows no data instead of a stale value, and the worker logs one warning per failure and one line on recovery. Gauges are exported with only their latest observation; sums and histograms stay cumulative. It measures the health of the change-stream relay ([event-bus.md](event-bus.md)).
- **Consumer failures:** `RetryRouter` counts, after the broker acknowledged the message, each send to a retry level (`agro.consumer.retry.messages` by `agro.event.name` and `agro.retry.level`) and to the DLQ (`agro.consumer.dlq.messages` by `agro.event.name` and `agro.dlq.reason`: `exhausted`, `non-retryable`, `corrupt`), through an application port. Event names are bounded to those the worker consumes (`_OTHER` otherwise), and every known series starts at `0`.
- **Consumer group joins:** the consumer worker counts each `consumer.events.GROUP_JOIN` of kafkajs in `agro.consumer.group.joins` (`agro_consumer_group_joins_total`, consumer worker only, no attributes, so each replica is one series), through an application port. The series starts at `0` when the worker starts, so the first join of a process is visible to `increase`.
- An unreachable endpoint gives one console warning per outage and one on recovery, separate from the logs ones; a failed export is not queued, and a normal stop sends the last values within the same 5 s.
- **Dependency heartbeats ([Iteration 45](../../roadmap.md#iteration-45-export-telemetry-from-production-and-retire-the-file-and-mongodb-log-transports)):** the observable gauge `agro.dependency.heartbeat.age` (seconds, attribute `agro.dependency` = `mongodb` or `kafka`) gives the time since the last successful heartbeat, or since start before the first one. The API, the outbox worker and the consumer worker record the MongoDB driver's `serverHeartbeatSucceeded` events; the consumer worker also records its Kafka consumer group `HEARTBEAT` events. Both are passive: no extra connection or probe.
- **Alerts (Grafana):** provisioned from `docker/grafana/alerting/agro-alerts.yaml`, nine rules, each filtered on `deployment_environment_name` (`local` in the local stack, `prod` in Grafana Cloud): the outbox lag above 300 s for 30 s (no data is `NoData`, not firing), any message reaching the DLQ in the last 24 hours, more than 5 % of 5xx over at least 10 requests in 5 minutes (provisional threshold), a MongoDB heartbeat older than 60 s for 2 minutes, a Kafka consumer heartbeat older than 60 s for 2 minutes (consumer worker only; the outbox lag rule covers the outbox worker's producer), any `MongoDB connection failed after all attempts` entry in 5 minutes (Loki), more than 10 consumer group joins in 15 minutes (a worker stuck rejoining its group; a redeploy stays below it, a crash-restart loop is not covered), more than 50 `401` answers of local, Google and GitHub sign-in over all clients in 15 minutes (provisional threshold, severity `warning`; `429` refusals and `400` on activation or reset do not count), and more than 150 distinct catalog detail pages read by one client in one hour (provisional threshold, severity `warning`, Loki; counts distinct `url.path` per `client.address` on `/plants/:id`, `/families/:id`, `/anomalies/:id` and `/garden-inputs/:id`, so legitimate sheet reloads do not trip it). In Grafana Cloud the default notification policy sends them to a Telegram contact point created by hand, outside the repository ([production runbook](../../runbooks/production-observability.md#alert-notifications)); the local stack has no contact point.
- The `Agro · Metrics` dashboard (`docker/grafana/dashboards/agro-metrics.json`) is provisioned on start; the [metrics runbook](../../runbooks/local-observability-metrics.md) lists its panels, the rules and the PromQL queries.

### 3.3 Traces `[CURRENT STATE (Done in [Iteration 43c](../../roadmap.md#iteration-43c-trace-a-request-through-the-outbox-and-kafka-to-its-consumers), local stack only)]`

- The same Node SDK start-up adds a batch span processor (OTLP `http/protobuf`) in the API, the outbox worker and the consumer worker; the weather worker exports none. Traces are on when `NODE_ENV` is not `test`, `OTEL_SDK_DISABLED` is not `true` and `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` or `OTEL_EXPORTER_OTLP_ENDPOINT` is set; the queue and batching come from `OTEL_BSP_*`.
- HTTP requests (API only) and the MongoDB driver are traced by the OpenTelemetry instrumentations; the route template names the server span. MongoDB operations are recorded only inside another span, so background polling creates no trace. `/api/v1/health` and outgoing HTTP requests are not traced, and the instrumentations' own metrics are dropped.
- Kafka publication (`send <topic>`) and consumption (`process <topic>`) get manual spans, including the sends to the retry and dead-letter topics.
- **Across the outbox:** the change stream breaks automatic context propagation, so the trace context (`traceparent`, `tracestate`) is stored with each outbox event, injected into the Kafka message headers by the relay and forwarded by the retry topics. The consumer's spans join the trace of the request that staged the event.
- The trace context in the outbox document is technical metadata: no domain code reads it.
- The API ignores a client's `traceparent`: every request starts its own trace.
- **Sampling:** every trace is recorded by default (`parentbased_always_on`); `OTEL_TRACES_SAMPLER` and `OTEL_TRACES_SAMPLER_ARG` change it, and the decision travels with the event.
- **Excluded data:** spans carry no query string or full URL, client address, user agent, error message or exception event; MongoDB statements have their values replaced by `?`. The masking rules of §4 apply to what is left in span, event and link attributes. A failed span carries status `ERROR` and `error.type`.
- **Dashboard:** `Agro · Metrics` lists the failed traces and the requests over their latency budget (100 ms reads, 150 ms writes).
- **Grafana:** a log entry links to its trace, and a span to the entries of all services with its trace id (`docker/grafana/datasources/grafana-datasources.yaml`). See the [traces runbook](../../runbooks/local-observability-traces.md).

---

## 4. BOUNDARY RULES (CRITICAL)

- **Fail-Silent Rule:** an unreachable OTLP endpoint must never block start-up or degrade a request. The SDK's batch processors keep a bounded queue and drop data when it is full; the console transport keeps writing.
- **Off in tests:** no exporter runs in `test`, and none runs when no endpoint is configured.
- **No telemetry through Kafka:** Kafka carries domain events only ([architecture-boundaries.md §7.2](architecture-boundaries.md#72-telemetry-and-business-events-boundary)).
- **No business logic:** this module never holds agronomic rules and never reads or writes MongoDB collections, except the outbox lag query in the outbox worker.
- **Absolute Data Privacy (GDPR & IP Protection) `[CURRENT STATE (Done in [Iteration 44](../../roadmap.md#iteration-44-add-pii-masking-formatters-for-telemetry))]`:**
  - Personally identifiable information, passwords, authorization JWTs, one-time tokens and exact crop coordinates never leave the process in a log record, a span attribute or a metric. One rule set (`src/Contexts/shared/plugins/masking/`) governs logs and spans.
  - **By field name**, at any depth: a name that contains `password`, `token`, `authorization`, `cookie`, `secret`, `apikey`, `email`, `latitude`, `longitude`, `position`, `coordinates` or `username` (ignoring case, `-` and `_`) has its whole value replaced by `[REDACTED]`. `resumeToken` and `emailValidated` are exceptions.
  - **Truncation:** `cell` keeps its first 5 characters (about 5 km). `client.address` is kept in full, for abuse diagnosis and to match the exact rate-limit key.
  - **By text**, in every string (messages, error messages, stacks, any field): emails, JWTs and the value of any query or fragment parameter ending in `token` (activation and reset links carry `#token=`).
  - **Covered outputs:** every Winston transport (the root format masks before them; a masking failure withholds the entry), span, event and link attributes, and the two outputs that bypass Winston (telemetry notices and the fatal-error fallback). Metric attributes are bounded enumerations.
  - **Only exception:** the development console shows each simulated email in full.
  - A withheld entry keeps only its level, service, timestamp and the message `Log entry withheld: masking failed`.
  - **Known gap:** a connection URI with credentials in free text is not matched by a rule of its own.
- **Retention:** local data lives as long as the container. Grafana Cloud's free tier keeps logs, metrics and traces 14 days, within the 90-day erasure promise (a maximum, not a minimum). Revisit the tier when a problem cannot be investigated because its data is older than 14 days; long-lived needs (audit, usage statistics) belong in application data, not in logs. The file and MongoDB log outputs, with their 90-day retention, are retired.
- **Free tier:** 50 GB of logs and 50 GB of traces per month, 10k active metric series, shared by `dev` and `prod`. Metrics export every 60 s on Railway and every 15 s locally.
