# Runbook: bed-deletion crop cascade

When a bed is deleted, the consumer worker retires its crops asynchronously (see [ADR 0005](../adr/0005-async-bed-deletion-crop-cascade.md)). Two components do the work, both in `src/apps/consumerWorker`:

| Component                                                               | What it does                                                                                                                                        | Where it reports                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `RemoveCropsOnBedDeletedConsumer` (consumer `bed-deleted-crop-cascade`) | Consumes `bed.deleted` and retires the bed's crops. The `processed_events` claim and the removal commit in one transaction.                         | `Domain event applied` (info, carries `removedCrops`); failures go through the retry and dead-letter flow                                                                                                                                                                                        |
| `OrphanedCropSweeper`                                                   | Every `CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS` (default 5 minutes), retires crops still active under a bed soft-deleted more than 10 minutes ago | `Orphaned crops retired by reconciliation sweep` (warn, one per bed whose crops it retired), `Orphaned crops could not be retired by reconciliation sweep` (error, one per bed it could not clean, with `bedId`), `Reconciliation sweep completed` (info), `Reconciliation sweep failed` (error) |

Both sign the removal with the author of the deletion stored in the bed (`metadata.updatedBy`). The consumer uses the `deletedBy` of the event only if the bed is gone. A replayed event therefore never writes the name of an account that was erased in the meantime: the bed holds the mark `deleted-account-holder` instead.

Both call the same set-to-state `markAllInBedAsRemoved`. Running it again on crops that are already removed changes nothing and raises no error.

## Alerts

Since the cascade left the request, a failure no longer shows up as an error to the user. These alerts replace that signal. They all use signals the retry and dead-letter flow already produces, so no new application metric is needed. Configure them in the log and Kafka monitoring platform.

| Signal                      | Source                                                                                                               | Rule                                                                                                                                                                                                                     | Severity        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| Dead-lettered cascade event | Structured log `event: "domain-event.dead-lettered"` (`RetryRouter`, written exactly once per dead-lettered message) | `eventName = "bed.deleted"`, or `failingConsumers` contains `bed-deleted-crop-cascade`. Fire on **1 or more within 5 minutes**. Every dead-lettered cascade needs action.                                                | Page            |
| Dead-letter topic depth     | Kafka topic `agro.domain.events.dlq` (`CONSUMER_DLQ_TOPIC`)                                                          | Fire when the sum of partition end offsets grows within the window. Use it as a cross-check of the log alert in case logs are lost.                                                                                      | Page            |
| Main-topic consumer lag     | Consumer group `agro-domain-events-consumer` (`KAFKA_CONSUMER_GROUP_ID`) on `agro.domain.events`                     | Warn when lag stays **above 0 for more than 30 s**. Escalate when it stays above 0 for more than 2 minutes. Ignore lag on the `.retry.*` topics: their delays are intentional.                                           | Warn, then Page |
| Sweep is retiring crops     | Log `Orphaned crops retired by reconciliation sweep`                                                                 | More than 0 in an hour. The backstop is working, but the primary path missed beds, so look for dead-lettered events or worker downtime.                                                                                  | Ticket          |
| Sweep failing               | Log `Reconciliation sweep failed`                                                                                    | 2 or more in a row. A failing tick may mean a single bed cannot be cleaned while the others were retired, and the per-bed error log names it by `bedId` (known cause: corrupted data such as an unreadable `deletedAt`). | Page            |

### Lag and the 30-second target

The target is that 99% of a deleted bed's crops are retired within 30 s of the deletion. Consumer lag on the main topic is the operational proxy for that target: if lag stays at 0, every `bed.deleted` is consumed as soon as the outbox worker forwards it. That is why the lag threshold above equals the 30 s budget. The topic is shared with `plant.liked` / `plant.unliked`, so lag is a group-wide signal. Lag on the main topic is still a fair proxy, because a stuck cascade event moves to the retry topics and stops holding the partition.

Measuring end-to-end latency directly (event `occurredAt` to crop `removedAt`) would need a dedicated histogram. That histogram is out of scope for this iteration and is tracked as future observability work.

## Reprocessing a dead-lettered `bed.deleted`

### 1. Identify the event

From the alert, take `eventId` and `lastError`. Find the message in `agro.domain.events.dlq`. Locally, use the Kafka UI at `http://localhost:8080` (Topics → `agro.domain.events.dlq` → Messages). Its value is the original envelope. Its key is the bed id. Its headers include `x-retry-last-error`, `x-retry-failing-consumers` and `x-dlq-dead-lettered-at`.

### 2. Classify the failure

| `lastError` looks like                                                                                                                                                                                                          | Meaning                                                                                                                       | Action                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Malformed bed.deleted payload for event …`                                                                                                                                                                                     | The payload has no valid `ownerId` or `deletedBy`. This failure cannot be retried and went straight to the dead-letter topic. | **Do not replay**: it would be dead-lettered again. The sweep retires the crops from the bed's own audit data once the 10-minute grace period has passed, within one more interval. Check that it did (step 4), then open a bug against the producer of the event. |
| A database or network failure (timeouts, `MongoServerSelectionError`, transaction aborts) or `DomainConcurrentModificationException: The resource was modified concurrently, try again` (concurrent writes on the same records) | Transient. Retried through the retry ladder (`5s → 30s → 5m`) before it is dead-lettered.                                     | Fix the cause, then replay (step 3), or wait for the next sweep.                                                                                                                                                                                                   |

### 3. Replay

Produce the dead-lettered message again to the **main** topic `agro.domain.events`:

- **Value**: the envelope copied unchanged, with the same `eventId`.
- **Key**: the bed id (the envelope's `aggregateId`), so the event keeps its partition.
- **Headers**: leave out the `x-retry-*` and `x-dlq-*` headers. The worker ignores retry headers on the main topic, but dropping them keeps the trail clear.

In the Kafka UI, use Topics → `agro.domain.events` → Produce Message. With the Kafka CLI, use `kafka-console-producer.sh --bootstrap-server <broker> --topic agro.domain.events --property parse.key=true --property key.separator='|'`, with the input line `<bedId>|<envelope JSON>`.

Replaying is **safe to repeat**:

- If the original attempt never committed, there is no claim `bed-deleted-crop-cascade#<eventId>` in `processed_events`, so the consumer applies the removal now.
- If it did commit, the claim is found and the event is skipped.
- Even after the claim expires (35 days, through the TTL index of `processed_events`), the removal is set-to-state and changes nothing on crops that are already removed.
- The other consumers on the topic ignore `bed.deleted`.

The effect of this event does not repeat even after its claim expires. For any other event, respect the [replay limit](event-delivery-recovery.md#replay-an-event-by-hand): 21 days after it was first handled.

### 4. Verify

In `mongosh`, against the service database:

```js
db.plant_instances.countDocuments({
  bedId: UUID('<bedId>'),
  instanceStatus: 'active'
}); // expect 0
db.processed_events.findOne({ _id: 'bed-deleted-crop-cascade#<eventId>' }); // present after a replay
```

The retired crops carry `removedAt` and `metadata.updatedAt` equal to the bed's `deletedAt`, and `metadata.updatedBy` equal to the user who deleted the bed, whether the consumer or the sweep retired them.

### When not to act

If nothing is urgent, waiting is a valid choice: the sweep converges the bed without any replay, at most 10 minutes (its grace period, which outlasts the retry ladder) plus one `CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS` after the deletion. Replaying only shortens that window. Act on the dead-letter alert anyway, because it points to a cause that will hit the next deletion too.

### Note on Location Deletions

In addition to user-initiated bed deletions from the API, `bed.deleted` events are also staged by the worker during an asynchronous location deletion cascade (see [location-deleted-cascade.md](./location-deleted-cascade.md)). When a location was soft-deleted in the past or cleaned up by the location reconciliation sweep, its cascaded `bed.deleted` events carry the location's backdated `deletedAt` timestamp. Consequently, the crop sweep may log an expected `Orphaned crops retired by reconciliation sweep` warning for those beds as it converges their crops.
