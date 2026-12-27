# ADR 0009: Encrypted backups outside the database provider

- **Status**: Accepted (2026-12-25)
- **Iteration**: [51g](../roadmap.md#iteration-51g-back-up-the-production-database-and-recover-it)
- **Module**: [persistence.md §5.10](../spec/modules/persistence.md#510-backups-and-recovery)

## Context

The database provider makes no backups for a cluster of this size. A mistake, a defect or the loss of the account would destroy every garden for ever.

A shared cluster sets limits on the solution. `mongodump` cannot give a copy of one single moment there, because `--oplog` is not available. The copies hold personal data, so whoever stores them must not be able to read them. The cost must be in proportion to a small application.

## Decision

1. A scheduled process of this repository reads the whole database once a day in one snapshot transaction, and discards the read if the collections or indexes changed meanwhile.
2. The copy keeps the folder layout of `mongodump` inside a tar, with a manifest, then gzip, then [age](https://age-encryption.org). It opens with standard tools, without this repository.
3. The process holds only the public key and a database user that can only read. The private key is never on a server, and it is kept in two separate places.
4. The copies go to Cloudflare R2, another provider, in the EU. The bucket keeps each copy at least 14 days and deletes it at about 30.
5. Domain events already delivered stay out of the copy, because their payload can name a deleted account.
6. A copy is restored with the driver, only into an empty database, after the whole copy is verified. This load is the only code outside a migration that creates collections and indexes.
7. The outbox worker discards by itself a saved position that belongs to another `outbox` collection.
8. A copy with far fewer records than the previous one is stored, and an alert tells the owner.

## Consequences

- **Gained**: A loss costs at most about 24 hours of changes, plus the time of the recovery.
- **Gained**: Neither the storage provider nor a stolen storage credential opens a copy.
- **Cost**: Without the private key, no copy can be opened, and nothing repairs that. A reminder every 3 months asks the owner to prove that it works.
- **Cost**: The data of an erased account stays in the encrypted copies for up to about 30 days. A recovery brings back what changed after the copy, so the [runbook](../runbooks/database-backup-and-recovery.md) repeats the deletions, the password changes, the roles and the ended accesses before opening.
- **Cost**: age proves that a copy is complete, not who made it. Someone with the storage credential of the process could store a false one.
- **Limit**: The read must end in less than one minute and the copy is built in memory. The design needs a review when the data passes 200 MB.

## Alternatives considered

| Alternative                                    | Why it was rejected                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **The backups of the database provider**       | The copies would be lost with the account of the same provider, and they need a larger cluster than the application does. |
| **`mongodump` in the scheduled process**       | On a shared cluster it does not reflect one single moment. It is also one more program to keep aligned with the server.   |
| **Only the encryption at rest of the storage** | The provider, or a stolen credential, could read the data.                                                                |
| **GPG, or an own format with `node:crypto`**   | GPG needs a program in the image. An own format has no external tool that opens it.                                       |
| **Restore over the damaged database**          | It destroys the only evidence and the most recent data.                                                                   |
| **An automatic daily restore as proof**        | It would need the private key on a server.                                                                                |
