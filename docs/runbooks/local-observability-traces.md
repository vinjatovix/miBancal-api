# Runbook: local traces in Grafana

The API, the outbox worker and the consumer worker send traces over OTLP to the same local Grafana stack as the logs ([logs runbook](local-observability-logs.md), [ADR 0006](../adr/0006-opentelemetry-and-grafana-observability.md)). Tempo inside the stack stores them. The weather worker sends no traces.

One trace holds a request, its MongoDB operations, the publication of each event it stored and every consumer that handled it, retries and dead letters included.

## Start the stack and turn the export on

```bash
npm run docker:infra
npm run dev:services
```

The stack, its ports and its volume are those of the [logs runbook](local-observability-logs.md#start-the-stack).

| Variable (in `.env`)                                                 | Effect                                                                 |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`                  | Traces, logs and metrics on. Unset or empty (and no own endpoint): off |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://localhost:4318/v1/traces` | Optional: traces only, takes precedence over the base endpoint         |
| `OTEL_TRACES_SAMPLER` (default `parentbased_always_on`)              | Which traces are recorded                                              |
| `OTEL_TRACES_SAMPLER_ARG`                                            | The ratio of a ratio sampler, from 0 to 1                              |
| `OTEL_BSP_MAX_QUEUE_SIZE` (default 2048)                             | Most spans waiting to be sent; once full, new ones are dropped         |
| `OTEL_BSP_MAX_EXPORT_BATCH_SIZE` (default 512)                       | Most spans in one export                                               |
| `OTEL_BSP_SCHEDULE_DELAY` (default 5000)                             | Milliseconds between exports                                           |
| `OTEL_BSP_EXPORT_TIMEOUT` (default 30000)                            | Most milliseconds an export may take                                   |
| `OTEL_SDK_DISABLED=true`                                             | Traces, logs and metrics off, even with an endpoint                    |

Tests (`NODE_ENV=test`) never export. Restart the processes after changing these variables.

To record one trace in ten, set `OTEL_TRACES_SAMPLER=parentbased_traceidratio` and `OTEL_TRACES_SAMPLER_ARG=0.1`. The decision is taken where the trace starts and travels with the event, so a trace is recorded whole or not at all. Log entries of a discarded trace still carry a `trace_id`, with no trace behind it.

When the stack is down, each process prints **one** JSON `telemetry` line `Trace export to the OTLP endpoint is failing` and keeps serving and processing; when it comes back, one `…has recovered` line. Spans that could not be sent are lost.

## Find a trace

The **Agro · Metrics** dashboard lists the failed traces and the requests over their latency budget at the bottom. To search for others: Grafana → Explore → **Tempo**. In **Search** pick the service and the span name, or paste a TraceQL query:

```traceql
{resource.service.name="agro-api" && name="DELETE /api/v1/beds/:id"}
```

```traceql
{resource.service.name="consumer-worker" && status=error}
```

```traceql
{span.agro.event.name="<event name>"}
```

| Span                     | Service                            | What it is                                            |
| ------------------------ | ---------------------------------- | ----------------------------------------------------- |
| `<method> <route>`       | `agro-api`                         | The request (`GET /api/v1/beds/:id`)                  |
| `<command> <collection>` | any of the three                   | A MongoDB operation (`find beds`) inside a traced one |
| `send <topic>`           | `outbox-worker`, `consumer-worker` | A publication, to a retry or DLQ topic too            |
| `process <topic>`        | `consumer-worker`                  | One handling of one message                           |

The API starts a new trace for every request and ignores a `traceparent` sent by the client. `/api/v1/health` is not traced, and neither is background polling.

The search API can return a trace id without its leading zero (31 characters). Opening the trace works, but a log query needs all 32: add the zero when you copy such an id by hand. The links below already use the full id.

## From a log entry to its trace, and back

- **Log → trace:** in Explore → Loki, expand an entry written while handling a request or an event and follow the **Trace** link next to its `trace_id`.
- **Span → logs:** in a trace, open a span and select **Logs for this span**. Loki lists the entries of every service that carry the trace id, up to one hour before and after the span.

The query behind the second link is `{service_name=~".+"} | trace_id = "<trace id>"`. The datasources come from `docker/grafana/datasources/grafana-datasources.yaml`, a copy of the image's file with that query: compare both when the image version changes.

## Follow a retry

A retry keeps the trace of the request. The trace shows one `process <topic>` span per attempt, numbered in `agro.retry.attempt`: a failed one has status `ERROR` and `error.type`, followed by the `send` span to the retry topic and, after its delay, the next `process` span below it. A message that exhausts its attempts ends with a `send` to the dead-letter topic.

The span holds no error message: follow it to its logs for that.

## What spans never hold

No tokens, request or response bodies, query strings or query values (MongoDB statements keep their shape with the values replaced by `?`), client addresses, user agents, error messages or exception events. A failed span has status `ERROR` and `error.type` only.
