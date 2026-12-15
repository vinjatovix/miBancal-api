# ADR 0006: Send logs, metrics and traces through OpenTelemetry to the Grafana stack, not through Kafka

- **Status**: Accepted (2026-12-11).
- **Iterations**: [Phase 6](../roadmap.md#phase-6-observability), Iterations 43–45.
- **Spec**: [observability-pipeline.md](../spec/modules/observability-pipeline.md)

## Context

The spec v1.3.0 (2026-09-20) planned the telemetry pipeline as Winston → Kafka topic `agro.app.logs` → Vector → Loki → Grafana. It arrived inside a rewrite of every spec module, and no record explains why Kafka was put in front of Loki. The reasons the spec gives are to keep log writing off the request path, to absorb traffic spikes and to let Vector send to Loki in batches.

None of that was built: logs still go to daily rotated files, to the `logs` collection in MongoDB and, in development, to the console. Kafka has carried domain events since Iteration 49, so nothing blocks the original plan any longer. Before building it, the plan was reviewed:

- A Kafka transport has to drop logs when Kafka is unreachable, so the logs are lost exactly when the system is failing.
- Writing to stdout or to an OpenTelemetry exporter is already asynchronous, and agents and exporters already batch, retry and bound their queues. Kafka in front of Loki pays off only at volumes far above this system's, or when several consumers read the same log stream.
- Logs alone show neither request rates and latencies (metrics) nor the path of one request through the API, the outbox, Kafka and the consumer (traces). The outbox lag metric the spec requires has no home in a log pipeline.
- OpenTelemetry is the vendor-neutral standard for instrumentation. Its data goes to Grafana, Datadog, New Relic or Elastic alike, and Grafana with Loki, Prometheus and Tempo is the most common open-source stack that receives it.

## Decision

1. **Instrument with OpenTelemetry.** Every process (API, outbox worker, consumer worker, weather worker) runs the OpenTelemetry Node SDK and exports logs, metrics and traces over OTLP. Each process is identified by the `service.name` resource attribute.
2. **The Grafana stack receives the data.** Loki stores logs, Prometheus stores metrics and Tempo stores traces, all queried from Grafana. Locally, one `grafana/otel-lgtm` container in `docker/docker-compose.yml` provides all four and an OTLP endpoint. In production, the exporters point at a managed OTLP endpoint (Grafana Cloud), chosen in Iteration 45.
3. **Logs stay on Winston.** An OpenTelemetry transport sends each Winston entry as an OTLP log record carrying the active `trace_id` and `span_id`, so Grafana jumps from a trace to its logs and back. Console output stays as the fallback that Railway's log viewer reads.
4. **Telemetry never travels through Kafka.** The `agro.app.logs` topic is dropped from the design; Kafka carries domain events only.
5. **One trace crosses the outbox and Kafka.** The trace context is stored with each outbox event and injected into the Kafka message headers by the relay, and the retry topics forward it, so the consumer's work joins the trace of the request that caused it.
6. **Fail-silent stays.** The exporters' batch processors keep a bounded queue and drop data when the endpoint is unreachable; telemetry never blocks start-up or a request.

## Consequences

- The work in Phase 6 is instrumentation, not a custom transport. Iterations 43–45 are rewritten: logs to Loki, sensitive-field masking, metrics, traces and production export.
- The file and MongoDB log transports retire once production exports to the managed endpoint (Iteration 45); `winston-mongodb` and its `overrides` entry then go.
- The outbox document gains the trace context. It is technical metadata, never read by domain code.
- New runtime dependencies (`@opentelemetry/*` packages) load before the app's modules through the SDK's preload, which changes how each process starts.
- Loki indexes only the labels it sets by default for OTLP (`service_name` and fixed resource attributes such as the environment), with no custom Loki configuration. The level goes as structured metadata (`detected_level`), as Loki 3 does by default and Grafana recommends; request ids, user ids, routes and any per-start value such as an instance id go as structured metadata or log fields, never as labels, so the label set stays small.
- **Note, 2026-12-15 (Iteration 45, release A):** Railway's `dev` and `prod` environments both export to one Grafana Cloud free-tier stack in the EU region, told apart by `deployment_environment_name`. No log goes to files or to the database any more: `winston-mongodb`, `winston-daily-rotate-file` and the `overrides` entry are removed, and a later release drops the `logs` collection.

## Alternatives considered

| Alternative                                                       | Why it was rejected                                                                                                                                                     |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Winston → Kafka `agro.app.logs` → Vector → Loki (the v1.3.0 plan) | Loses logs when Kafka fails, adds a custom transport and two services to run, and covers logs only. Its buffering pays off only at volumes far above this system's.     |
| Keep logs in files and in MongoDB, query them with Mongo tools    | Writes diagnostic data into the transactional database, offers no dashboards or alerting, and does not connect logs with metrics or traces.                             |
| Grafana Alloy tailing the log files, no OpenTelemetry SDK         | Gets logs into Loki without code changes, but leaves metrics and traces out and gives logs no trace ids. Kept as a fallback if the SDK's start-up cost proves too high. |
| A vendor agent (Datadog, New Relic) instead of OpenTelemetry      | Ties the instrumentation to one vendor and its pricing; OpenTelemetry sends the same data to any of them later.                                                         |
