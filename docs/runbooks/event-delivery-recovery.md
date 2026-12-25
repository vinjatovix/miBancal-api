# Runbook: Delivery and Recovery of Domain Events

How to check that every domain event reaches its consumers, and what to do when one does not. The rules are in [event-bus.md §3](../spec/modules/event-bus.md).

A change in the API stores its event in the `outbox` collection. The **outbox worker** sends it to Kafka, and the **consumer worker** applies its effects. An event is **pending** while it has no `processedAt`.

## Deploy

Deploy as always: one release, no stopped service, no order and no count of events. This section is only to understand what you see.

### What to expect at the first start

- The outbox worker sends every pending event that is still stored, up to 90 days old. If there were any, it logs `Outbox search delivered the events that waited at start`. This is normal after any stop.
- The consumer worker reads the messages of the last days that it skipped before. It does not repeat those that it already handled (`Duplicate domain event skipped`).
- A pending event **older than 14 days** can repeat its effect, because the record that it was handled had expired:

  | Event                                                             | Effect of a repetition                                                      |
  | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
  | `plant.liked`, `plant.unliked`, `location.deleted`, `bed.deleted` | None on data that is already right                                          |
  | `plant-instance.removed`, `plant-instance.transplanted`           | Can dismiss again a bed reminder that the grower reopened                   |
  | `cultivation-log-entry.recorded`                                  | Can complete a reopened reminder or plan one more watering                  |
  | Payload in the old format (the whole event inside `payload`)      | Goes to the dead-letter topic and fires its alert. Check the effect by hand |

### The order of the two workers, in the deployment of Iteration 51f only

Both workers deploy at about the same time, and nobody controls which one starts first. **This is not a rule for later deployments**: each one needs its own review of the order.

| What runs first                             | What can happen                                                                                                                                    | Correction                                                                               |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| New outbox worker, old consumer worker      | The old consumer handles a late event with the old rules. It can dismiss a reminder created after the bed was emptied, or leave a wrong like count | The grower reopens the reminder. The next like or unlike of the plant corrects the count |
| New consumer worker, migration not finished | It starts with records that last 14 days, or with a warning if the index is missing for a moment                                                   | None: they last 35 days when the migration ends                                          |
| Old outbox worker, new consumer worker      | Nothing new                                                                                                                                        | None                                                                                     |

### An interrupted migration

`20261224120000-extend-processed-events-claims` drops the index `processed_events_processedAt_ttl` and creates it again with 35 days. It runs when the API starts.

- If it stops half way, no record is lost: without the index they do not expire.
- `migrate-mongo` can keep its lock for up to 300 s, and the API does not start while the lock exists. The first start after that runs the migration again.
- If Railway stopped restarting the API, restart it by hand after those 300 s.

### Go back to the previous version

Deploy the previous version and **do not run `down`**: its check at start accepts records of 35 days. The old outbox worker does not send the events that it used to skip. They stay pending until the new version runs again.

## Diagnose

None of these checks is a condition to deploy.

### Find the pending events

```js
db.outbox.aggregate([
  { $match: { processedAt: null } },
  {
    $group: {
      _id: '$eventName',
      count: { $sum: 1 },
      oldest: { $min: '$createdAt' }
    }
  }
]);
```

An event waits a few seconds, or up to about 40 s if the change stream missed it. Some minutes after a start the result is empty. If it is not:

- The outbox worker does not run, or Kafka is not available: all the events wait. See [Outbox events waiting over 5 minutes](production-observability.md#outbox-events-waiting-over-5-minutes).
- Kafka refused some events: only those wait. Look for `Outbox event refused by the broker` in the logs of the outbox worker.

### Read the log entries of the outbox worker

| Entry                                                         | Meaning                                                                                                                |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `Outbox search delivered the events that waited at start`     | Normal after a stop                                                                                                    |
| `Outbox search delivered events the live reader had not sent` | The change stream missed them. One from time to time does no harm; many mean that the stream does not work well        |
| `Outbox event refused by the broker`                          | The broker answers but does not accept this event. Written once per event and process                                  |
| `Outbox search interrupted`                                   | Kafka or MongoDB was not available. The next pass tries again                                                          |
| `Outbox worker forwarding stalled with pending work`          | The worker sent nothing for 30 s with overdue events, and exits so that the platform restarts it                       |
| `Outbox live reader stopped receiving events`                 | The change stream stopped with no error. The worker exits so that the platform restarts it                             |
| `Outbox saved position discarded`                             | The worker forgot its place in the change stream and continues from now. See [below](#the-saved-position-is-discarded) |
| `Outbox tailer could not delete its saved position`           | The place was discarded in memory but stays in MongoDB. The worker continues, and discards it again at the next load   |
| `Outbox watchdog could not discard the saved position`        | The same, before an exit. The next start tries again                                                                   |

### The saved position is discarded

The worker saves in `outbox_progress` its place in the change stream. A place that is no longer valid is discarded, **and no event is lost**: the search sends those that the change stream skips, up to about 40 s late. The field `reason` says why:

| `reason`            | Meaning                                                                                                             | What to do                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| `otherCollection`   | The place belongs to another `outbox` collection. Normal once after [a recovery](database-backup-and-recovery.md)   | Nothing                     |
| `refusedByDatabase` | MongoDB does not accept the place: another cluster, or the worker was stopped longer than MongoDB keeps its history | Nothing, if it happens once |
| `silentSinceOpened` | The stream was opened from the place and received nothing, although there were events. The worker restarts once     | Nothing, if it happens once |

A normal deployment does not discard the place. If the entry repeats, look for the cause: something creates the collection again, or MongoDB rejects each new place.

### The live reader is blocked

This case was deduced from the code and never reproduced. If MongoDB does not answer when the live reader saves its position, and gives no error, the live reader waits and the worker does not restart by itself.

- **Symptom**: `Outbox search delivered events the live reader had not sent` appears again and again while new events arrive, and `Outbox live reader stopped receiving events` does not follow. The events arrive up to about 40 s late. No alert fires, because the search sends them before the 5 minutes.
- **Correction**: restart the outbox worker in Railway. It continues from its saved position and does not send again the events that have a delivery record. No event is lost.

### Check the times

- The records of the handled events: `db.processed_events.getIndexes()` shows `expireAfterSeconds: 3024000` in `processed_events_processedAt_ttl`.
- The retention of the broker, on a machine with the Kafka command-line tools:

  ```bash
  kafka-configs.sh --bootstrap-server <broker> --describe --all \
    --entity-type topics --entity-name agro.domain.events \
    | grep -E ' (retention.ms|retention.bytes|segment.ms|max.message.bytes)='
  kafka-configs.sh --bootstrap-server <broker> --describe --all \
    --entity-type brokers --entity-name <broker id> | grep offsets.retention.minutes
  ```

  Repeat the first command for each retry topic and the dead-letter topic. `retention.bytes` must be `-1`: a size limit deletes messages earlier than 7 days. If `retention.ms` plus `segment.ms` is above 14 days, the records may have to last longer than 35 days.

- `KAFKA_TOPIC_RETENTION_SECONDS` of the consumer worker. Unset, it is 1209600 (14 days). A value **above 1209600** stops the worker at start while the index still has 14 days, and one above 3024000 stops it always. A lower one, such as the old 604800, does not stop it, but makes the check weaker.
- The restart policy of the API and of both workers in Railway. The outbox worker recovers from a stall by exiting, so it needs a policy that restarts it.

## Let a new consumer catch up

All the consumers share one Kafka group, which already has a position. A new consumer therefore receives only the new events. To give it the messages that Kafka still keeps:

1. Stop the consumer worker.
2. Move the group to the oldest message:

   ```bash
   kafka-consumer-groups.sh --bootstrap-server <broker> \
     --group agro-domain-events-consumer --topic agro.domain.events \
     --reset-offsets --to-earliest --execute
   ```

3. Start the consumer worker.

The records are per consumer, so the others skip what they already handled. Check first that the new consumer gives the correct result with old events.

## Replay an event by hand

The steps to produce a dead-lettered message again are in [bed-deleted-crop-cascade.md](bed-deleted-crop-cascade.md#3-replay). Keep the same `eventId`.

- **Limit: 21 days after the event was first handled.** The records last 35 days, and the new copy can stay in Kafka for about 14. Later, a consumer that already handled the event can repeat its effect.
- **Stricter limit for old events.** An event first handled more than 14 days before the migration of Iteration 51f has no record any more. Do not replay it without a review of its effect, with the table of [What to expect at the first start](#what-to-expect-at-the-first-start).
- Each replay adds a copy that Kafka keeps for about 14 days. If the event names a user who deleted the account, that name stays for that time too ([auth.md §7.1](../spec/modules/auth.md)).
