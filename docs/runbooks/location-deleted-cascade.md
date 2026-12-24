# Runbook: location-deletion contents cascade

When a location is deleted, the consumer worker cascades the deletion to its greenhouses and beds asynchronously (see [ADR 0007](../adr/0007-consumers-record-domain-events.md)). Several components collaborate, across the API and the consumer worker (`src/apps/consumerWorker`):

| Component                                                                                | What it does                                                                                                                                             | Where it reports                                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DeleteLocation` (API use case)                                                          | Marks the location deleted, writes it, and stages `location.deleted` in the outbox in one MongoDB transaction.                                           | HTTP 204 No Content response; logs error on transaction failure.                                                                                                                                                                                                                                               |
| `DeleteContentsOnLocationDeletedConsumer` (consumer `location-deleted-contents-cascade`) | Consumes `location.deleted`, marks active greenhouses and beds deleted, and stages `bed.deleted` events in the outbox in one transaction with its claim. | `Domain event applied` (info, carries `deletedGreenhouses` and `deletedBeds`); failures go through the retry and dead-letter flow.                                                                                                                                                                             |
| `LocationContentsCascade`                                                                | Core service that loads active greenhouses and beds inside a unit of work, marks them deleted, writes diffs, and stages `bed.deleted` events.            | Operates inside `DeleteContentsOnLocationDeletedConsumer` and `DeletedLocationSweeper`.                                                                                                                                                                                                                        |
| `DeletedLocationSweeper`                                                                 | Every `CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS` (default 5 min), sweeps locations soft-deleted more than 10 minutes ago with active contents.          | `Deleted location contents removed by reconciliation sweep` (warn, with `locationId`, `deletedGreenhouses`, `deletedBeds`), `Deleted location contents could not be removed by reconciliation sweep` (error, one per location with `locationId`), throws `DeletedLocationSweepFailure` if any location failed. |
| `ReconciliationSweeps`                                                                   | Orchestrates periodic background sweeps: runs `OrphanedCropSweeper` first, then `DeletedLocationSweeper`, merges their metrics, and rethrows failure.    | `Reconciliation sweep completed` (info, carries `{ beds, crops, locations, deletedGreenhouses, deletedBeds }`), `Reconciliation sweep failed` (error, rethrows first encountered sweep failure), `Reconciliation sweep still running; skipping this tick` (warn).                                              |

Both the primary cascade consumer and the periodic reconciliation sweep rely on `LocationContentsCascade.deleteContentsOf`. Calling it again on already-deleted items is a no-op that leaves their audit fields and versions untouched.

## Alerts

Since the contents cascade executes out of the HTTP request band, user requests do not fail if the cascade is delayed or retried. These alerts surface operational issues using signals already produced by Kafka and outbox consumers.

| Signal                      | Source                                                                                                               | Rule                                                                                                                                                                                                                    | Severity        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Dead-lettered cascade event | Structured log `event: "domain-event.dead-lettered"` (`RetryRouter`, written exactly once per dead-lettered message) | `eventName = "location.deleted"`, or `failingConsumers` contains `location-deleted-contents-cascade`. Fire on **1 or more within 5 minutes**. Every dead-lettered cascade needs operator review.                        | Page            |
| Dead-letter topic depth     | Kafka topic `agro.domain.events.dlq` (`CONSUMER_DLQ_TOPIC`)                                                          | Fire when the sum of partition end offsets grows within the window. Cross-checks the log alert in case logs are dropped.                                                                                                | Page            |
| Main-topic consumer lag     | Consumer group `agro-domain-events-consumer` (`KAFKA_CONSUMER_GROUP_ID`) on `agro.domain.events`                     | Warn when lag stays **above 0 for more than 30 s**. Escalate when it stays above 0 for more than 2 minutes. Ignore lag on `.retry.*` topics.                                                                            | Warn, then Page |
| Sweep is cleaning locations | Log `Deleted location contents removed by reconciliation sweep`                                                      | More than 0 in an hour. The backstop sweep recovered stranded items, but indicates the primary cascade failed or the worker was down. Check dead-letter topic and worker health.                                        | Ticket          |
| Sweep failing               | Log `Reconciliation sweep failed`                                                                                    | 2 or more in a row. A failing tick indicates a bed or location could not be cleaned (e.g. database connectivity, concurrent lock contention, or malformed data). Per-location error log indicates failing `locationId`. | Page            |

## Reprocessing a dead-lettered `location.deleted`

### 1. Identify the event

From the alert, take `eventId` and `lastError`. Find the message in `agro.domain.events.dlq`.
Locally, use Kafka UI at `http://localhost:8080` (Topics → `agro.domain.events.dlq` → Messages).
The message payload is the original envelope. Its key is the location id (`aggregateId`). Its headers include `x-retry-last-error`, `x-retry-failing-consumers`, and `x-dlq-dead-lettered-at`.

### 2. Classify the failure

| `lastError` looks like                                                                                                                                                                                                          | Meaning                                                                                                              | Action                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Malformed location.deleted payload for event …`                                                                                                                                                                                | The payload has no valid `ownerId` or non-empty `deletedBy`. This failure is non-retryable and went directly to DLQ. | **Do not replay**: it would dead-letter again. The reconciliation sweep cleans the location's greenhouses and beds after the 10-minute grace period from the location's audit metadata. Verify via DB queries (step 4), and report a bug against the event producer. |
| A database or network failure (timeouts, `MongoServerSelectionError`, transaction aborts) or `DomainConcurrentModificationException: The resource was modified concurrently, try again` (concurrent writes on the same records) | Transient. Retried through the retry ladder (`5s → 30s → 5m`) before dead-lettering.                                 | Resolve the root database/network cause, then replay (step 3), or let the next reconciliation sweep handle it.                                                                                                                                                       |

### 3. Replay

Produce the dead-lettered message again to the **main** topic `agro.domain.events`:

- **Value**: the envelope copied unchanged, with the original `eventId` and payload.
- **Key**: the location id (the envelope's `aggregateId`), preserving partition ordering.
- **Headers**: omit `x-retry-*` and `x-dlq-*` headers.

Replaying is **safe and idempotent**:

- If the cascade previously did not commit, no claim `location-deleted-contents-cascade#<eventId>` exists in `processed_events`, so the consumer applies the cascade now.
- If it already committed, the claim is present and the consumer skips execution.
- Even if the claim TTL expired (35 days), the cascade is idempotent and avoids rewriting already-deleted beds or greenhouses.
- Downstream `bed.deleted` events staged by the replay will follow their own independent idempotency checks (see [bed-deleted-crop-cascade.md](./bed-deleted-crop-cascade.md)).

The effect of this event does not repeat even after its claim expires. For any other event, respect the [replay limit](event-delivery-recovery.md#replay-an-event-by-hand): 21 days after it was first handled.

### 4. Verify

In `mongosh`, against the service database:

```js
const locationId = UUID('<locationId>');
db.greenhouses.countDocuments({ locationId, status: 'active' }); // expect 0
db.beds.countDocuments({ locationId, deleted: false }); // expect 0
db.processed_events.findOne({
  _id: 'location-deleted-contents-cascade#<eventId>'
}); // present after successful consumer run
```

### Note on Expected Downstream Orphaned-Crops Warnings

When a location's beds are deleted via `LocationContentsCascade` (either by the consumer or by `DeletedLocationSweeper`), the staged `bed.deleted` events carry the location's backdated `deletedAt` instant. If the sweep cleans up a location deleted more than 10 minutes ago, the beds' deletion instant is already older than the crop sweep's 10-minute grace period. Therefore, the subsequent `OrphanedCropSweeper` tick may log:
`Orphaned crops retired by reconciliation sweep` for those beds.
This is **expected and harmless**: the crop sweep simply completes retirement of crops under the backdated deleted beds.

### Deployment & Rollback Order

- **Deployment**: Deploy the consumer worker first, ensuring the new consumer and sweeper understand `location.deleted` events before the API begins producing them. Then deploy the API.
- **Rollback**: Roll back the API first, so `DELETE /locations/{id}` stops emitting `location.deleted` events, then roll back the consumer worker.
