# ADR 0002: One domain topic keyed by aggregate scope, consumed by one group with in-process fan-out

- **Status**: Accepted (2026-11-15; consumer topology recorded 2026-11-17). Recorded retroactively on 2026-11-17.
- **Iterations**: [49](../roadmap.md#iteration-49-route-events-to-kafka-domain-topic-by-partition-key), [50b](../roadmap.md#iteration-50b-consumer-dispatch-registry-and-event-fan-out)
- **Spec**: [event-bus.md §3.2](../spec/modules/event-bus.md)

## Context

The outbox relay ([ADR 0001](0001-transactional-outbox-relay.md)) needs a broker behind its `EventForwarder` seam. Events about the same crop or bed must be processed in order: a "watering" must not be handled before the "transplant" that preceded it. On the consuming side, the worker first hard-wired a single handler, so every new reaction would have meant editing the worker's lifecycle code.

## Decision

**Producing.** The relay publishes every event to a single Apache Kafka topic, `agro.domain.events` (6 partitions by default), through `KafkaEventBusAdapter` with `acks: all`. The message key comes from `derivePartitionKey`, with strict precedence `payload.plantInstanceId → payload.bedId → aggregateId`, so all events of one crop, bed or aggregate land on one partition in commit order. The value is the stored record, unchanged. The topic is ensured idempotently at startup; this step is non-fatal, so a managed broker can provision the topic itself.

**Consuming.** A standalone `consumerWorker` runs a single domain-level consumer group, `agro-domain-events-consumer`. A `ConsumerDispatcher` fans each envelope out to every consumer registered in `CONSUMER_REGISTRATIONS` whose declared `eventNames` match. Adding a reaction means writing a consumer and registering one key; the worker's lifecycle does not change. The dispatcher does not fail fast: it runs every matching consumer, then reports all failures together.

## Consequences

- Order is guaranteed per partition key, not globally. Bed-scoped and crop-scoped events travel on different partitions and can interleave by milliseconds. That is accepted as agronomically trivial; a consumer that needs a combined timeline merges by `occurredAt`.
- Because retries are non-blocking ([ADR 0004](0004-non-blocking-retries-and-dlq.md)), an older event can be applied after a newer one. Consumers that overwrite state must guard with the event's version or timestamp.
- All handlers share one offset: a slow or failing handler holds back the others. Since Iteration 51 a failure moves to the retry topics instead of holding the partition, which limits the blast radius.
- Services must use distinct group and client ids. A shared id briefly let the outbox worker join this group on 2026-11-17 and take half of its partitions.

## Alternatives considered

| Alternative                        | Why it was rejected                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| One consumer group per reaction    | Gives offset and fault isolation and independent scaling, at the cost of one more consumer per reaction. Deferred: used only when a reaction needs that isolation. |
| A hard-wired handler in the worker | Every new reaction would edit the worker's start and stop code, coupling the app shell to each domain reaction.                                                    |
