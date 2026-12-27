# ADR 0001: Publish domain events through a transactional outbox and a change-stream relay

- **Status**: Accepted (2026-11-14; stall watchdog added in Iteration 48b). Recorded retroactively on 2026-11-17.
- **Iterations**: [46](../roadmap.md#iteration-46-create-transactional-outbox-collection), [47](../roadmap.md#iteration-47-write-domain-events-to-outbox-within-transactions), [48](../roadmap.md#iteration-48-implement-mongodb-change-stream-tailer-for-outbox), [48b](../roadmap.md#iteration-48b-recover-a-stalled-outbox-worker-via-watchdog-self-exit); recovery ordering and confirmation completed in [49](../roadmap.md#iteration-49-route-events-to-kafka-domain-topic-by-partition-key)
- **Spec**: [event-bus.md §3.1](../spec/modules/event-bus.md)

## Context

Aggregates record domain events and use cases publish them through the `EventBus` port (Iterations 45b–45d). Until then that port was an in-process bus. Distributing events to a broker raises a classic problem: the aggregate write goes to MongoDB and the event goes to Kafka, and no transaction spans both.

- If the event is published before the commit and the transaction rolls back, consumers see a **ghost event** for a change that never happened.
- If it is published after the commit and the process crashes in between, the event is **lost**.

## Decision

1. **Stage in the same transaction.** `OutboxEventBusAdapter` decorates the in-process bus: on `publish` it writes every event to the `outbox` collection through `OutboxRepository`, joining the active unit-of-work session, and only then dispatches in process. The event is persisted if and only if the aggregate change commits, with no per-use-case wiring. Each record stores `_id` (the UUIDv7 `eventId`, so `_id` order is commit order), `eventName`, `aggregateId`, `occurredAt`, the full `payload` and `createdAt`. `processedAt` is omitted, never `null`.
2. **Relay from a separate singleton worker.** `src/apps/outboxWorker` is its own composition root and runs as exactly one replica. It watches `outbox` with a Change Stream filtered to inserts, forwards each record through the `EventForwarder` seam, and after each forward persists the resume token and the `_id` high-water mark in `outbox_progress`.
3. **Fall back when the oplog rotates.** If the resume token is lost (`ChangeStreamHistoryLost` 286 or `CappedPositionLost` 136, classified by code), the worker opens a fresh live watch first (since Iteration 49). It then drains `_id > lastForwardedId` with an index-served query (`outbox_processedAt_id`, verified by `explain`). Opening the live watch before draining leaves no gap: the overlap may re-forward a few records, never skip one.
4. **Confirm only on acknowledgement.** Since Iteration 49, `processedAt` is set by `OutboxDispatchRepository` only after the broker acknowledges (`acks: all`). An unacknowledged record stays pending.
5. **Turn "stuck" into "crash".** A watchdog exits the process (`process.exit(1)`) when the tailer stops, or makes no progress while work is pending (`OUTBOX_WORKER_STALL_TIMEOUT_MS`). The platform's restart policy recovers it, and the resume token means nothing is lost.

## Consequences

- Delivery is **at least once**: duplicates are possible and loss is not, so every consumer must be idempotent ([ADR 0003](0003-idempotent-consumers-ttl-claims.md)).
- Each write that publishes events pays one extra insert inside its transaction.
- The single-replica guarantee for the relay is operational, enforced at deploy time rather than in code.
- The `outbox` collection grows until the planned cleanup sweep exists (still target state in the spec).

## Alternatives considered

| Alternative                                      | Why it was rejected                                                                                                                                                                                                                                                      |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Publish to the broker directly from the use case | Produces ghost events on rollback and lost events on a crash after commit.                                                                                                                                                                                               |
| Run the relay inside the API process             | Every API replica would tail the outbox, multiplying the forwarded events as the API scales horizontally.                                                                                                                                                                |
| A native TTL index on `outbox` for cleanup       | A broker or relay outage longer than the TTL would delete events that were never forwarded. Cleanup must only remove records with `processedAt` set.                                                                                                                     |
| A `/health` endpoint for relay liveness          | The hosting platform (Railway) restarts a running service only when it exits. It also calls the health path of a running service (seen in the API on 2026-12-27), but nothing shows that a failed check restarts it, so an endpoint could not be relied on for recovery. |

## Amendment (2026-12-24): a periodic search of pending events

[Iteration 51f](../roadmap.md#iteration-51f-never-lose-a-domain-event-in-silence) found that events could be lost with no error. These points replace parts of the decision above; the current rules are in [event-bus.md §3.1](../spec/modules/event-bus.md).

- **`_id` order is not commit order** (decision 1). The id is created before its transaction commits, so an event can be stored after another one with a higher id. The old recovery read (`_id > lastForwardedId`) skipped it for ever.
- **The search replaces the recovery read** (decision 3). An event is pending while it has no `processedAt`. A search sends every pending event at start, after each reconnection and every 30 s. When the resume token is lost, the live watch still opens first and the search runs after it.
- **A refused event does not stop the others** (decisions 2 and 4). When a reachable broker refuses one event, the event stays pending, the worker continues with the next one, and the search tries it again.
- **The watchdog looks at overdue events** (decision 5), whatever their id is, and at sends that end, not at the last id. It also exits when the live reader is silent: the search sent an event that a working stream would have received.
- The `outbox` collection no longer grows without bound: events expire after 90 days since Iteration 91, delivered or not.

| Alternative                                | Why it was rejected                                       |
| ------------------------------------------ | --------------------------------------------------------- |
| A time margin behind the progress mark     | An event outside the margin is still lost                 |
| Delete each event when it is sent          | The 90-day history is lost                                |
| Strict numbering of the events             | Discarded with the owner in favour of the delivery record |
| An external change data capture (CDC) tool | Discarded with the owner in favour of the delivery record |
