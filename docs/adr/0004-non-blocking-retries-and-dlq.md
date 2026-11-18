# ADR 0004: Retry failed events through delay topics and park poison pills in a terminal DLQ

- **Status**: Accepted (2026-11-17). Recorded retroactively on 2026-11-17.
- **Iteration**: [51](../roadmap.md#iteration-51-build-progressive-retry-and-dlq-consumer-flows)
- **Spec**: [event-bus.md §3.4](../spec/modules/event-bus.md)

## Context

Before Iteration 51, a failing consumer left the message unacknowledged, so Kafka redelivered it again and again on the same partition. A transient failure (MongoDB briefly unreachable) stalled every healthy message behind it, and a permanently broken message (a poison pill) blocked its partition forever.

## Decision

1. **Release the partition, never lose the message.** The worker consumes with `eachBatch` and manual offset resolution. When a dispatch fails, it republishes the whole message to the next retry topic, and resolves the original offset only after that publish is acknowledged.
2. **Progressive delay topics.** Failures climb a fixed ladder, `agro.domain.events.retry.5s → .retry.30s → .retry.5m` (3 retries by default, configurable). The attempt count and timing travel in Kafka headers (`x-retry-attempt`, `x-retry-enqueued-at`, `x-retry-first-failed-at`, `x-retry-last-error`, `x-retry-failing-consumers`), so retries need no MongoDB state.
3. **Wait without blocking.** While a retry level's delay has not elapsed, the worker pauses that topic partition, seeks back to the message and schedules a timed resume. It never sleeps inside the consume loop.
4. **Terminal dead-letter queue.** A message goes to `agro.domain.events.dlq` when it exhausts its retries, when every failing consumer threw a non-retryable domain error (a `DomainException` other than `DomainServiceUnavailableException`), or when its retry headers are corrupt. It carries the failure metadata in headers (`x-dlq-dead-lettered-at`, among others). Dead-lettering writes exactly one structured log, `event: "domain-event.dead-lettered"`, which is the signal alerting keys on. The worker never consumes the DLQ.

## Consequences

- A slow or broken message no longer blocks the healthy ones on its partition.
- Events can be applied out of order (a retried old event after a newer one), so state-overwriting consumers need version or timestamp guards ([ADR 0002](0002-kafka-distribution-and-consumer-topology.md)).
- Every dead-lettered event needs an alert and a reprocessing path. Replaying is safe because consumers are idempotent ([ADR 0003](0003-idempotent-consumers-ttl-claims.md)), but the administrative replay tool is deferred; until it exists, replays are manual (see the [crop cascade runbook](../runbooks/bed-deleted-crop-cascade.md)).
- Lag on the retry topics is intentional; only main-topic lag signals trouble.

## Alternatives considered

| Alternative                                                                                | Why it was rejected                                                                                                                              |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Leave failed messages unacknowledged and let Kafka redeliver them (the previous behaviour) | Blocks the partition (head-of-line blocking): one transient failure delays every healthy message behind it, and a poison pill blocks it forever. |
| Retry in place with a sleep in the consume loop                                            | Blocks the partition just the same, and a long sleep can exceed the consumer session and trigger a rebalance.                                    |
