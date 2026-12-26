# Architecture Decision Records

Short records of the decisions that shape the system: the context, what was decided, its consequences and the alternatives that were rejected. Each record is immutable once accepted. A later decision that changes it gets a new record that supersedes it.

Records 0001–0004 were written retroactively, from the roadmap and the module specs, for decisions taken before this log existed.

| ADR                                                             | Decision                                                                                    | Status                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------- |
| [0001](0001-transactional-outbox-relay.md)                      | Publish domain events through a transactional outbox and a change-stream relay              | Accepted (2026-11-14) |
| [0002](0002-kafka-distribution-and-consumer-topology.md)        | One domain topic keyed by aggregate scope, consumed by one group with in-process fan-out    | Accepted (2026-11-15) |
| [0003](0003-idempotent-consumers-ttl-claims.md)                 | Make consumers idempotent with a transactional claim in a TTL store                         | Accepted (2026-11-16) |
| [0004](0004-non-blocking-retries-and-dlq.md)                    | Retry failed events through delay topics and park poison pills in a terminal DLQ            | Accepted (2026-11-17) |
| [0005](0005-async-bed-deletion-crop-cascade.md)                 | Retire a deleted bed's crops asynchronously                                                 | Accepted (2026-11-17) |
| [0006](0006-opentelemetry-and-grafana-observability.md)         | Send logs, metrics and traces through OpenTelemetry to the Grafana stack, not through Kafka | Accepted (2026-12-11) |
| [0007](0007-consumers-record-domain-events.md)                  | Consumers may record domain events                                                          | Accepted (2026-12-17) |
| [0008](0008-location-access-rule.md)                            | One component decides who can open a garden record                                          | Accepted (2026-12-23) |
| [0009](0009-encrypted-backups-outside-the-database-provider.md) | Back up the database every day, encrypted, outside its provider                             | Accepted (2026-12-25) |
| [0010](0010-sessions-in-the-database.md)                        | Store each session and check it, with the stored roles, on every request                    | Accepted (2026-12-25) |
