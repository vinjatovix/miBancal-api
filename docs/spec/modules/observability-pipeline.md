# MODULE: OBSERVABILITY & TELEMETRY PIPELINE

version: 2.0.0
source-spec: v1.4.0
status: evolving

---

## 1. PURPOSE `[TARGET STATE (Pending [Phase 6](../../roadmap.md#phase-6-observability), Iterations 43–45)]`

Defines how MiBancal's processes report what they do (logs, metrics and traces) and where that data goes. Every process is instrumented with OpenTelemetry and exports over OTLP to the Grafana stack: Loki for logs, Prometheus for metrics, Tempo for traces, Grafana to query, chart and alert. The decision and the plan it replaces (Winston → Kafka → Vector → Loki) are recorded in [ADR 0006](../../adr/0006-opentelemetry-and-grafana-observability.md).

**Current state:** every environment except `test` writes Winston JSON entries to daily rotated files in `logs/` and to the `logs` collection in MongoDB (90-day TTL); development also logs to the console. Since Iteration 43, every process also exports its log entries over OTLP when `OTEL_EXPORTER_OTLP_ENDPOINT` is set (locally, to the `grafana/otel-lgtm` container; see the [runbook](../../runbooks/local-observability-logs.md)). Since Iteration 43b, the API, the outbox worker and the consumer worker also export metrics there (see the [metrics runbook](../../runbooks/local-observability-metrics.md)). No deployed environment sets an endpoint yet, and traces are not exported.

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

Each process sets the `service.name` resource attribute: `agro-api`, `outbox-worker`, `consumer-worker`, `weather-worker`. The console transport stays in every environment as the fallback that Railway's log viewer reads.

### 2.1 Environments `[TARGET STATE (Pending [Iteration 45](../../roadmap.md#iteration-45-export-telemetry-from-production-and-retire-the-file-and-mongodb-log-transports))]`

The exporters are configured only through the standard OpenTelemetry environment variables, so no code changes between environments.

| Environment       | `OTEL_EXPORTER_OTLP_ENDPOINT`     | `OTEL_EXPORTER_OTLP_HEADERS` | `deployment.environment.name` |
| ----------------- | --------------------------------- | ---------------------------- | ----------------------------- |
| `test`            | unset: nothing is exported        | —                            | —                             |
| Local development | the `grafana/otel-lgtm` container | —                            | `local`                       |
| Railway `dev`     | the managed stack's OTLP endpoint | the dev access token         | `dev`                         |
| Railway `prod`    | the same endpoint                 | the prod access token        | `prod`                        |

- `deployment.environment.name` is set through `OTEL_RESOURCE_ATTRIBUTES`, as a Railway shared variable of each environment. `NODE_ENV` never tells the environments apart: it describes how Node runs, not where it is deployed.
- Both Railway environments share one managed stack. Each has its own access token, so one can be revoked without touching the other.
- Dashboards filter by environment; alert rules fire for `prod` only; the trace sampling rate is set per environment.

---

## 3. SIGNALS

### 3.1 Logs `[CURRENT STATE (Done in [Iteration 43](../../roadmap.md#iteration-43-ship-structured-logs-to-loki-through-opentelemetry), local stack only)]`

- Code keeps logging through `buildLogger` (Winston). Each process loads its `src/apps/<app>/instrumentation.ts` with `--import` before its entry point; when an endpoint is set and `NODE_ENV` is not `test`, it starts the OpenTelemetry Node SDK for logs only, and the root logger gains an OpenTelemetry transport that turns each entry into an OTLP log record (`http/protobuf`, batched, queue bounded at 2048 records). Without an endpoint the SDK is not loaded.
- Record shape: severity from the Winston level (`debug` 5, `info` 9, `warn` 13, `error` 17) and `severity_text` with the level; body = the message; the logger name becomes the `component` attribute; the error passed to `warn`/`error` becomes `exception.type`, `exception.message` and `exception.stacktrace`; meta keys keep their names. The Winston `service`, `timestamp` and `error` fields are not sent as attributes.
- Request logs carry `http.request.method`, `http.route` (the route template, or `unmatched`), `http.response.status_code`, `http.server.request.duration_ms` (milliseconds, two decimals), `request.id` (only when `x-request-id` arrives) and `http.request.aborted`. The message is fixed text (`Request completed`, or `Request aborted` at level `warn`). The request data travels in fields: `url.path` (the path asked for, not the template, without its query), `client.address`, and `user_agent.original`, `origin` and `referer` (without its query) when the header arrives. No field holds the query string.
- Messages are fixed text; the data of each entry (ids, cells, counts, reasons) goes in meta fields, so it can be filtered in Loki and reached by masking rules, and the error goes in the error parameter, never in the meta. Entries written while handling a request (authentication rejections, unexpected errors) carry `http.request.method`, `http.route`, `url.path` (no query), `client.address` (Express's `req.ip`, which only trusts the configured proxy hops) and `request.id` when it arrives. The development console prints the fields after the message and the error stack below it.
- The raw error for the export and the console-only text of a simulated email travel under symbol keys of the Winston entry, which the file and MongoDB formats never read.
- **Labels:** Loki indexes only the labels it sets by default for OTLP: `service_name` (`agro-api`, `outbox-worker`, `consumer-worker`, `weather-worker`) and `deployment_environment_name` when `OTEL_RESOURCE_ATTRIBUTES` sets it, with no custom Loki configuration. The resource carries no `service.instance.id`, so restarts add no label values. The level is structured metadata (`detected_level`), not a label, and so are every record attribute (dots become underscores: `http_route`, `request_id`, `exception_message`…) and the `host.*`/`process.*` resource attributes.
- When the endpoint is unreachable, each process writes one console warning per outage and one when it recovers, keeps serving, and drops new records once the queue is full. On a normal stop it waits at most 5 s to flush the queue.
- A process that fails to start, or stops on an uncaught exception or an unhandled rejection, logs the error through its logger (so it reaches the files, MongoDB and the export), writes it to standard error as well, waits at most 5 s to flush the export and exits with 1.
- The `Agro · Logs` dashboard (`docker/grafana/dashboards/agro-logs.json`) is provisioned on start; the [runbook](../../runbooks/local-observability-logs.md) lists the queries.
- Every log record exported from inside a span carries its `trace_id` and `span_id` ([Iteration 43c](../../roadmap.md#iteration-43c-trace-a-request-through-the-outbox-and-kafka-to-its-consumers), §3.3); files, console and MongoDB keep their shape.

### 3.2 Metrics `[CURRENT STATE (Done in [Iteration 43b](../../roadmap.md#iteration-43b-expose-request-and-outbox-metrics-to-prometheus), local stack only)]`

- The same Node SDK start-up adds a periodic metric reader (OTLP `http/protobuf`) in the API, the outbox worker and the consumer worker; the weather worker exports none. Metrics are on when `NODE_ENV` is not `test`, `OTEL_SDK_DISABLED` is not `true` and `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` or `OTEL_EXPORTER_OTLP_ENDPOINT` is set; the interval and timeout come from `OTEL_METRIC_EXPORT_INTERVAL` (`15000` locally) and `OTEL_METRIC_EXPORT_TIMEOUT`. Without a provider the instruments are no-ops and nothing is measured for export. Instruments live under the scope `agro-back`.
- **API:** the histogram `http.server.request.duration` (seconds, buckets with edges at the 100 ms and 150 ms budgets) is recorded once per request by a middleware mounted before CORS, the global rate limiter and the body parsers, so `429`, `400` and `413` answers count too. Its only attributes are `http.request.method` (`_OTHER` for non-standard methods), `http.route` (the route template, or `unmatched`), `http.response.status_code`, and `error.type = aborted` instead of the status when the client cut the request. The request count is the histogram's count. Raw URLs, query strings, ids and IPs are never attributes.
- **Outbox lag:** the observable gauge `agro.outbox.lag` (seconds, no attributes) reads, at each export, the `createdAt` of the oldest pending outbox event through the `outbox_processedAt_id` index (`maxTimeMS` 2 s); `0` with nothing pending. When MongoDB does not answer it observes nothing, so the series shows no data instead of a stale value, and the worker logs one warning per failure and one line on recovery. Gauges are exported with only their latest observation; sums and histograms stay cumulative. It measures the health of the change-stream relay ([event-bus.md](event-bus.md)).
- **Consumer failures:** `RetryRouter` counts, after the broker acknowledged the message, each send to a retry level (`agro.consumer.retry.messages` by `agro.event.name` and `agro.retry.level`) and to the DLQ (`agro.consumer.dlq.messages` by `agro.event.name` and `agro.dlq.reason`: `exhausted`, `non-retryable`, `corrupt`), through an application port. Event names are bounded to those the worker consumes (`_OTHER` otherwise), and every known series starts at `0`.
- An unreachable endpoint gives one console warning per outage and one on recovery, separate from the logs ones; a failed export is not queued, and a normal stop sends the last values within the same 5 s.
- **Alerts (Grafana):** provisioned from `docker/grafana/alerting/agro-alerts.yaml`: the outbox lag above 300 s for 30 s (no data is `NoData`, not firing), any message reaching the DLQ in the last 24 hours, and more than 5 % of 5xx over at least 10 requests in 5 minutes. No contact point is configured. An alert for MongoDB or Kafka unreachable moves to [Iteration 45](../../roadmap.md#iteration-45-export-telemetry-from-production-and-retire-the-file-and-mongodb-log-transports).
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
  - **Covered outputs:** every Winston transport (the root format masks before them; a masking failure withholds the entry), span, event and link attributes, and the output that bypasses Winston (fatal errors, start-up failures, export notices, the MongoDB client and `kafkajs`). Metric attributes are bounded enumerations.
  - **Only exception:** the development console shows each simulated email in full.
  - A withheld entry keeps only its level, service, timestamp and the message `Log entry withheld: masking failed`.
  - **Known gap:** a connection URI with credentials in free text is not matched by a rule of its own.
- **Retention:** local data lives as long as the container. Production retention is the managed endpoint's, fixed in [Iteration 45](../../roadmap.md#iteration-45-export-telemetry-from-production-and-retire-the-file-and-mongodb-log-transports); the file and MongoDB transports, with their 90-day retention, are retired there.
