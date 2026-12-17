# ADR 0007: Consumers may record domain events

- **Status**: Accepted (2026-12-17)
- **Iteration**: [51d](../roadmap.md#iteration-51d-cascade-location-deletion-to-its-greenhouses-and-beds)
- **Builds on**: [ADR 0001](0001-transactional-outbox-relay.md), [ADR 0002](0002-kafka-distribution-and-consumer-topology.md), [ADR 0003](0003-idempotent-consumers-ttl-claims.md), [ADR 0005](0005-async-bed-deletion-crop-cascade.md)

## Context

Until now, only API use cases recorded domain events. Consumers in `consumerWorker` were purely terminal write sinks: they updated target aggregates (such as retiring crops or dismissing reminders) and committed their `processed_events` claim in the same transaction, without recording subsequent domain events.

Deleting a location (`DeleteLocation`) introduces an asynchronous cascade with multiple tiers:

1. Deleting a location deletes its greenhouses and beds.
2. Deleting those beds must in turn retire their crops and dismiss their reminders.

Duplicating the crop-retirement and reminder-dismissal logic inside the location cascade consumer would violate single-responsibility and duplicate complex domain logic. Conversely, calling downstream use cases synchronously across aggregates would re-introduce the exact cross-aggregate coupling and transaction-budget violations resolved by ADR 0005.

The natural design is for the location cascade to soft-delete the location's beds through the `Bed` aggregate, which records `bed.deleted` events. These `bed.deleted` events then trigger the existing `RemoveCropsOnBedDeletedConsumer` and `DismissRemindersOnBedDeletedConsumer`.

This requires consumer workers to stage domain events into the transactional outbox during event consumption.

## Decision

Consumers in `consumerWorker` may record and stage domain events under all of the following conditions:

1. **Transactional atomicity with the claim**: The aggregate mutations, the outbox staging (`outboxRepository.stage`), and the consumer claim (`processed_events`) commit within the exact same MongoDB transaction managed by `unitOfWork.run`. Either all effects commit or none do.
2. **Recorded only through aggregates**: Consumers never build or stage synthetic events directly. They invoke domain mutation methods on aggregates (`bed.markAsDeleted(...)`), which record their own domain events (`bed.pullDomainEvents()`).
3. **Strictly acyclic event chains**: An event chain must be a directed acyclic graph (DAG). In this feature, `location.deleted` → `bed.deleted` → (`plant-instance.removed`, reminder dismissals). No cycle is permitted.
4. **Infrastructure-managed causation and trace propagation**:
   - The worker infrastructure wraps message dispatch in an ambient `runWithCausation(envelope.eventId, ...)`.
   - `MongoOutboxRepository` captures both the ambient W3C trace context (`traceparent`) and the ambient `causationId`.
   - The resulting staged records inherit the original trace ID and explicitly store the causal parent event ID (`causationId`).
   - Sweeper tasks and API entry points run outside any causation scope and therefore emit no `causationId`.

## Consequences

- **Gained**: Complete reuse of existing event consumers (`bed.deleted` cascades to crops and reminders without duplicating logic).
- **Gained**: Clean end-to-end event lineage and auditability through `causationId` and distributed trace propagation.
- **Gained**: Event-driven decoupling remains preserved; the location deletion cascade remains asynchronous and does not block HTTP requests.
- **Cost**: `OutboxRecord`, outbox change stream tailing, and Kafka event envelopes now carry optional `causationId` metadata.

## Alternatives considered

| Alternative                                          | Why it was rejected                                                                                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **In-process event bus inside the worker**           | Running in-process event handlers inside the worker would bypass Kafka partition ordering, defeat independent consumer retries, and skip individual consumer dead-letter queues.                                                     |
| **`causationId` on `DomainEvent` base class**        | Contaminates the domain layer with infrastructure transport metadata. Keeping causation ambient in `AsyncLocalStorage` and attaching it during `OutboxRepository.stage` preserves pure domain events.                                |
| **Direct synchronous cascade across all aggregates** | Mutating locations, greenhouses, beds, crops, and reminders in one giant transaction would exceed database lock budgets, increase contention, and fail the entire deletion if any single sub-item experienced concurrency conflicts. |
