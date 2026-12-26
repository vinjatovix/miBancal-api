# Runbook: Database Backups and Recovery

How the production database is copied every day, how each copy is proved to work and how to recover from a loss. [ADR 0009](../adr/0009-encrypted-backups-outside-the-database-provider.md) explains the decisions.

```mermaid
flowchart LR
  db[(MongoDB)] -->|"one snapshot, read-only user"| job[Daily job]
  job -->|"encrypted with a public key"| store[(Object storage,<br/>another provider)]
  job -->|"logs"| alerts[Grafana alerts]
  store -->|"private key"| check[Local restore,<br/>every 3 months]
  store -->|"private key"| recovery[(New empty<br/>database)]
```

## What it guarantees

| Question                             | Answer                                                                                                          |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| How much can be lost?                | The changes since the last copy: up to about 24 hours                                                           |
| How long does a recovery take?       | The target is 2 hours with a new cluster, not rehearsed yet. In the same cluster, the service stopped 8 minutes |
| Who can read a copy?                 | Only the holder of the private key. Neither the job nor the storage provider can                                |
| Can a stolen credential destroy it?  | No: the storage refuses to delete or overwrite a copy during 14 days. It deletes it at about 30                 |
| What if the job stops working?       | An alert arrives after 26 hours without a copy                                                                  |
| How do we know that a copy is valid? | It is verified before anything is written, and one is restored every 3 months with the real private key         |

**Rehearsed in production on 2026-12-25**: the database was deleted and loaded again from a copy. Its 28 collections, 6,082 documents and every index matched.

## Commands

They run from a checkout of this repository and read `.env` ([`.env_example`](../../.env_example) describes the variables). A value exported in the shell wins over the file.

| Command                                           | What it does                                                                      |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `npm run backup:once -- --dry-run`                | Reads, packs and encrypts a copy, and stores nothing                              |
| `npm run backup:restore -- [copy] [--as <label>]` | Restores a copy in the local MongoDB, in `agro_restore` or `agro_restore_<label>` |
| `npm run backup:delete-restored`                  | Deletes every local restored copy                                                 |
| `npm run recovery:load -- [copy]`                 | Loads a copy into the empty database of `RECOVERY_MONGO_URI`                      |
| `npm run recovery:mark-deletions -- <id> [id…]`   | Records again the deletion request of each account                                |
| `npm run recovery:cancel-passwords -- <id> [id…]` | Cancels the password of each account                                              |

- **Without `[copy]`, a command takes the most recent one.**
- The commands that write in production refuse a server that the operator did not type by hand, and `recovery:load` refuses a database that already holds data.

## First setup

1. Create a key pair with [`age`](https://age-encryption.org) (`age-keygen -pq`). Keep the private key out of every server and of this repository, in two separate places.
2. Create a database user that can only read the production database.
3. Create a bucket in another provider, with a lock of 14 days and a deletion at 30. Create two credentials: one that writes, for the job, and one that only reads, for the operator.
4. Deploy the job `src/apps/databaseBackup` once a day, in production only, with the `BACKUP_*` variables. Start it first with `--dry-run`.
5. Store a first copy, [restore it](#check-every-3-months) and only then upload the alerts. The dry run does not reach the storage, so a wrong endpoint or credential appears only with the first real copy.

## Recover from a loss

**Before you start**, choose the case:

- **The cluster is lost**: load the most recent copy into a new cluster.
- **Most of the data is wrong**: load the last copy made before the damage into another empty database. Keep the damaged one until the end, because it has the most recent changes.
- **Only some records are wrong**: [rescue only that part](#rescue-a-part-of-the-data). A full recovery would take from everybody what they did after the copy.

### 1. Stop

Stop the backup job first, so that a half-loaded database never becomes the most recent copy. Then stop the API, the outbox worker, the consumer worker and the weather worker.

### 2. Load

1. Prepare an empty database, with the user of the application, on the same major version of MongoDB or a later one.
2. Give its URI, with the name of the database, without leaving the password in the history of the shell. Then load the copy:

   ```bash
   read -rs RECOVERY_MONGO_URI && export RECOVERY_MONGO_URI
   npm run recovery:load -- <copy>
   ```

3. Compare the printed target with the panel of the provider before you type it.
4. Every collection MUST show the same number of documents and indexes as the copy. If the load stops half way, empty the database and repeat it.

### 3. Repeat what the copy does not have

**Do not open the application before this step.** An older copy brings back erased accounts, old passwords and accesses that had ended. The load prints the log queries that find those changes, and the logs last 14 days.

| Change after the copy         | How to repeat it                                                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Deletion requests             | `npm run recovery:mark-deletions -- <userId>…`                                                                                               |
| Password changes              | `npm run recovery:cancel-passwords -- <userId>…`. It also closes the sessions of those accounts. Each person sets a new one through an email |
| Administrator roles           | By hand in the database, from the oldest entry to the newest                                                                                 |
| Accesses to shared gardens    | By hand: the last entry of each pair of garden and editor decides                                                                            |
| Invitations withdrawn         | Not possible, they leave no log. They expire 7 days after they were sent                                                                     |
| Accounts created after a copy | Not possible, they must register again                                                                                                       |

If the copy is older than the logs, compare its accounts and accesses with a later undamaged copy.

A copy made by a backup job older than the API can hold sessions. They expire 2 hours after their last renewal, at most.

### 4. Start

1. With both workers stopped, look at the lag of the consumer group. Move it to the end of its topics if there are unread messages, because they describe changes that the loaded database may not have.
2. Point every service to the new database. The copy holds no session, so everybody signs in again, without a manual step. Change `JWT_SECRET` only if it leaked.
3. Start the services **one by one**: the API, which applies the missing migrations, then the outbox worker, the consumer worker and the weather worker. One entry `Outbox saved position discarded` is [normal](event-delivery-recovery.md#read-the-log-entries-of-the-outbox-worker).
4. Check a garden, change something small and see that its event arrives.
5. Start the backup job **with the new database** and wait for `Database backup stored`.
6. Tell the users which hours were lost.

## Rescue a part of the data

The rescue MUST NOT change any record outside the damage, or bring back data of an account that was erased or waits to be.

1. Correct the cause, and store a copy of the current state: it is the way back.
2. Restore locally the last good copy and the new one, with `--as before` and `--as now`. Compare them to list the damaged records and those related to them: a bed without its crops is half a rescue.
3. Write a script for this case only, and have it reviewed. It works only on the listed ids, checks the account and the `version` of each record before each write, and has a trial mode on by default.
4. Try it on the local copy, then in trial mode in production. If the number of changes is not the expected one, stop.

## Open a copy without this repository

A copy is a `tar.gz` with the folder layout of `mongodump`, encrypted with `age`. Standard tools open it. Work outside the repository, because the result is personal data without encryption:

```bash
age -d -i <key file> <copy> | tar xz -C <folder>
rm <folder>/manifest.json
mongorestore --config <file with the uri> --dir <folder>
```

The URI goes in a file, so that the password is not in the list of processes, and **without the name of the database**: with it, `mongorestore` skips every record and does not fail.

## Alerts

### No database copy in 26 hours

Look at the storage first. **If there is a recent copy**, only the telemetry fails. **If there is none**, the last run says why:

| Log entry                                                | Cause                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| None                                                     | The job did not start: look at its schedule                                          |
| `Database backup could not start: invalid configuration` | The entry names the variable                                                         |
| `Database backup failed`, `stage` `connect`              | The user, the network access or the cluster                                          |
| `stage` `read`                                           | The read took more than a minute, or the collections kept changing                   |
| `stage` `check`                                          | The database has no accounts or no catalog. **It may be a loss: look at production** |
| `stage` `pack` or `encrypt`                              | A defect, or a wrong public key                                                      |
| `stage` `store`                                          | The storage. `Access Denied` is a credential, or an endpoint of another jurisdiction |

Correct the cause and start a copy by hand. The alert resolves by itself.

### Database copy with far fewer records

The last copy has at least 20 % fewer accounts, locations, beds or crops than the previous one. If nobody deleted them on purpose, treat it as damage **now**: the good copies are deleted at about 30 days. The alert resolves after 1 hour, which does not mean that the data returned.

### Database copy could not be compared

The copy is stored, but the counts of the previous one could not be read, so a loss would not be seen. Restore both locally (`--as previous`, `--as last`) and compare the lines of `users`, `locations`, `beds` and `plant_instances`.

## Check every 3 months

An alert reminds it on day 15 of March, June, September and December. It is the only proof that the private key still opens the copies.

1. Take the private key from where it is kept, not from a file that you already had.
2. Run `npm run backup:restore`. The line `Total` MUST show the same `collections` and `documents` as the entry `Database backup stored` of that copy.
3. Look at a few known records, delete the restored data and delete the key file.

## If a credential leaks

| Leaked                      | What to do                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Storage credential, writing | Replace it. Its holder cannot open the copies, but could store false ones: from that date, use only copies that match the log of a real run   |
| Storage credential, reading | Replace it. The copies stay encrypted                                                                                                         |
| Database user of the job    | Change its password, and treat it as a breach of personal data                                                                                |
| Private key                 | Replace the pair and both storage credentials. [Restore a new copy](#check-every-3-months) at once, and keep the old key until its copies end |
