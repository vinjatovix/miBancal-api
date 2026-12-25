# ADR 0003: Make consumers idempotent with a transactional claim in a TTL store

- **Status**: Accepted (2026-11-16). Recorded retroactively on 2026-11-17.
- **Iteration**: [50](../roadmap.md#iteration-50-implement-consumer-idempotence-with-ttl-store)
- **Spec**: [event-bus.md §3.3](../spec/modules/event-bus.md)

## Context

The outbox relay delivers at least once ([ADR 0001](0001-transactional-outbox-relay.md)), and Kafka redelivers after consumer crashes or rebalances, so every consumer will see duplicates. Some side effects tolerate that, but many do not. The first consumer migrated to Kafka, the plant likes counter, increments a number: applying it twice corrupts the count.

## Decision

1. **Claim per consumer and event.** Before applying an event, a consumer claims it in the `processed_events` collection with `_id = "<consumer>#<eventId>"`. Different consumers can therefore process the same event independently.
2. **Claim and effect in one transaction.** `claim(...)` and the side effect run inside one `MongoUnitOfWork`. The event cannot be recorded as processed without its effect, and the effect cannot happen without the record. If the unit of work aborts, both roll back, and the redelivery tries again.
3. **Duplicates are a no-op.** A cheap `has(...)` check skips known events before opening the transaction. A claim that loses a race fails with a duplicate key, which the store signals as `EventAlreadyClaimedException`. Only this exception is recognised as a lost claim and acknowledged as already processed. Any other failure inside the unit of work (a business conflict raised by the effect, a conflict raised when the unit of work gives up on concurrent writes, any infrastructure error) rolls back both the claim and the effect, is logged as a processing failure, and is rethrown to the retry and dead-letter flow.
4. **Expire claims, but outlive the topic.** A TTL index on `processedAt`, created by the `20261116120000-create-processed-events-collection` migration, removes claims after 14 days. A claim is stamped when the consumer processes the event, not with the event's `occurredAt`, so its TTL never starts before the retention of the broker's copy, which starts when the outbox relay publishes it. At startup the worker reads that TTL from the index itself and refuses to run if it is shorter than the topic retention. The broker owns that retention, so the operator declares it in `KAFKA_TOPIC_RETENTION_SECONDS` (7 days by default). Any message the broker can still redeliver is therefore still recognised. Without the index yet (the API runs the migrations and may start after the worker), claims simply do not expire, so the worker only warns.

## Consequences

- Redelivery, replays from the dead-letter queue and rebalances are safe within the retention window.
- A consumer's side effect must be a MongoDB write that can join the unit of work. An external call (an email, an HTTP request) cannot be covered by the claim this way.
- Past the TTL, only side effects that are idempotent by nature tolerate a replay. The bed-deletion crop cascade is one of them ([ADR 0005](0005-async-bed-deletion-crop-cascade.md)).

## Alternatives considered

| Alternative                                                            | Why it was rejected                                                                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| A Redis store for processed ids (the roadmap allowed Redis or MongoDB) | Redis cannot join the MongoDB transaction, so a crash between the claim and the effect could leave one without the other. |
| Keep processed ids forever                                             | The registry would grow without bound. A TTL at least as long as the topic retention covers every possible redelivery.    |
| Rely on naturally idempotent side effects                              | Not every effect is: a counter increment applied twice is wrong.                                                          |

## Amendment (2026-12-24): claims last 35 days

[Iteration 51f](../roadmap.md#iteration-51f-never-lose-a-domain-event-in-silence) changes the times of decision 4. The current rules are in [event-bus.md §3.3](../spec/modules/event-bus.md).

- **A copy stays in the broker for between 7 and about 14 days, not 7.** Kafka deletes whole segments, only when the newest message of the segment is older than `retention.ms`, and a segment stays open for up to `segment.ms`. Both are 7 days. With claims of 14 days there was no margin.
- **Claims last 35 days** (migration `20261224120000-extend-processed-events-claims`): 14 days of the first copy in the broker, 14 of a copy replayed from the dead-letter topic on its last day, and 7 of margin. The limit for a manual replay is 21 days after the event was first handled.
- The default of `KAFKA_TOPIC_RETENTION_SECONDS` is 1209600 (14 days), the real maximum of one copy.
- The consumers now read a partition with no saved position from its oldest message, so they rely more on the claims.
- The like counter no longer increments: it stores the number of likes that exist, so a repetition cannot corrupt it. The other effects still need the claim.
- **Rejected:** a `segment.ms` of 1 day, which would bring the time in the broker close to 8 days. The owner prefers not to change Kafka and to document the real times. Claims of 90 days: the store would grow almost three times more, and no path needs it.
