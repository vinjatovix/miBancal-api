# ADR 0005: Retire a deleted bed's crops asynchronously

- **Status**: Accepted (2026-11-17)
- **Iteration**: [51b](../roadmap.md#iteration-51b-migrate-bed-deletion-crop-cascade-to-async-kafka-consumer)
- **Builds on**: [ADR 0001](0001-transactional-outbox-relay.md), [ADR 0003](0003-idempotent-consumers-ttl-claims.md), [ADR 0004](0004-non-blocking-retries-and-dlq.md)
- **Supersedes**: the in-process `bed.deleted` subscription wired in Iteration 45d

## Context

`DeleteBed` soft-deletes the bed and publishes `bed.deleted` inside one `unitOfWork.run`. Until now the API's in-process subscription (`removeCropsOnBedDeleted`) reacted to that event inside the **same Mongo transaction**, retiring every crop of the bed with `markAllInBedAsRemoved`. The bed and its crops changed together or not at all.

That design had three costs:

- The deletion request did work proportional to the number of crops in the bed, inside its latency budget.
- Any failure of the crop removal rolled back the bed deletion, so the user saw an error caused by a different aggregate.
- One transaction spanned two aggregates (Bed and PlantInstance), which goes against "one transaction, one aggregate".

The event pipeline from Iterations 46–51 is now in place: the transactional outbox ([ADR 0001](0001-transactional-outbox-relay.md)), the Kafka stream and the standalone `consumerWorker` ([ADR 0002](0002-kafka-distribution-and-consumer-topology.md)), the per-consumer `processed_events` claim ([ADR 0003](0003-idempotent-consumers-ttl-claims.md)), and the progressive retry and dead-letter flow ([ADR 0004](0004-non-blocking-retries-and-dlq.md)).

## Decision

The crop cascade moves out of the request and into the consumer worker, and the consistency between a bed and its crops becomes **eventual**:

1. `DeleteBed` is unchanged. It soft-deletes the bed and stages `bed.deleted` in the outbox in one transaction. That keeps the only atomicity that still matters: **the event is persisted if and only if the bed is deleted**.
2. `RemoveCropsOnBedDeletedConsumer` (consumer `bed-deleted-crop-cascade`) consumes `bed.deleted` in the worker. It parses the payload with `bedDeletedPayloadSchema` (owner and deleter are required), takes the bed id from `aggregateId` and the removal instant from `occurredAt`, and runs the `processed_events` claim and `markAllInBedAsRemoved` in one transaction. A malformed payload is rejected and dead-lettered, never applied.
3. `OrphanedCropSweeper` runs periodically in the same worker (`CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS`, default 5 minutes). It retires crops still active under a bed soft-deleted more than 10 minutes ago, using the bed's deleter (`metadata.updatedBy`) and `deletedAt`. That grace period outlasts the consumer's retry ladder (5 s + 30 s + 5 min by default; the worker refuses to start when `CONSUMER_RETRY_DELAYS_MS` adds up to 10 minutes or more), so the sweep never takes over a bed whose event is still being retried. It can still reach a bed before the consumer when the outbox relay or the consumer lags past the grace period; both write the same state, so that race is harmless, and the sweep only reports beds whose crops it actually retired. A sweep retiring crops therefore means the primary path gave up or fell behind. A crop retired by the sweep looks exactly like one retired by the consumer.
4. The API's in-process subscription, its registration, the `BedDeleted` import in the container, the `EXPLICIT_NAMES` entry and the `RemoveCropsOnBedDeleted` handler are removed in one change.
5. Operators learn about a stuck cascade from the dead-letter signal, and the [runbook](../runbooks/bed-deleted-crop-cascade.md) explains how to reprocess it. Before this change, the user's error made the failure visible.

Every write path calls the same set-to-state `markAllInBedAsRemoved`. Applying it to crops that are already removed changes nothing and raises no error. That makes re-delivery, the double execution during the rollout and repeated sweeps all safe.

### Consequences

- **Accepted**: between the soft delete and the consumer's commit, the bed is gone but its crops are still active. The target is p99 under 30 seconds, consumer lag is the operational proxy, and the sweep is the backstop. New crops cannot enter that window, because placement looks the bed up through `findOwnedActiveById`, which ignores soft-deleted beds.
- **Gained**: deleting a bed takes the same time whatever its crop count, and a failing crop cascade no longer fails or rolls back the deletion.
- **Gained**: crops left orphaned by a dead-lettered event, or by a consumer that is down, are retired by the first sweep after the grace period (at most 10 minutes plus one sweep interval after the deletion) without an operator.
- **Cost**: two more moving parts in the worker (a consumer and a periodic sweep) and a partial index, `beds_soft_deleted_deletedAt`, so the sweep never scans `beds`.

## Alternatives considered

| Alternative                                                                         | Why it was rejected                                                                                                                                                |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Keep the synchronous in-process cascade                                             | Keeps cross-aggregate atomicity, but the deletion request still scales with crop count and fails because of another aggregate.                                     |
| Async consumer without a sweep                                                      | A dead-lettered or lost event would leave crops orphaned until someone noticed. The cascade protects data integrity, so silent indefinite drift is not acceptable. |
| Sweep only, no consumer                                                             | Every deletion would wait up to a full sweep interval, far above the 30 s target, and the event-driven pipeline would go unused.                                   |
| Big-bang cutover (add the consumer and remove the in-process subscription together) | Loses the safe observation window. The rollout is expand-contract by deploy order instead (see [Rollout](#rollout)).                                               |
| Type the bed fields in the shared Kafka envelope schema                             | It would couple the shared envelope to every aggregate's payload. A dedicated schema next to `BedDeleted` keeps the typing local.                                  |

## Rollout

The consumer and the removal of the in-process subscription ship in one change, so the order of the deploys provides the expand-contract window:

1. Deploy the consumer worker first. It retires crops alongside the API's idempotent in-process subscription, which still runs.
2. Deploy the API once the worker is healthy. That removes the subscription.

Do not deploy the API first. The previous worker has no consumer for `bed.deleted`, so it acknowledges and skips every one it receives, and it has no sweep either. Those crops would stay active until the new worker's first sweep.

## Rollback

Restore the in-process subscription (registration, `EVENT_SUBSCRIPTIONS` row, `EXPLICIT_NAMES` entry and handler). The consumer can stay deployed alongside it, because both paths are idempotent.
