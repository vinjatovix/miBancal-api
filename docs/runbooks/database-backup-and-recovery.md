# Runbook: Database Backups and Recovery

How the production database is copied, how to check a copy and how to recover from a loss. The reasons are in [ADR 0009](../adr/0009-encrypted-backups-outside-the-database-provider.md).

**In an emergency**, choose the case:

| What happened                                                       | Go to                                                   |
| ------------------------------------------------------------------- | ------------------------------------------------------- |
| The production cluster is lost or cannot be reached any more        | [Recover a lost cluster](#recover-a-lost-cluster)       |
| The cluster works, but most of its data is wrong or missing         | [Recover damaged data](#recover-damaged-data)           |
| The cluster works, and only some records are wrong or missing       | [Rescue a part of the data](#rescue-a-part-of-the-data) |
| An alert about the copies arrived                                   | [Alerts](#alerts)                                       |
| A credential or the private key may be in the hands of someone else | [A credential leaked](#a-credential-leaked)             |

## How it works

- Each day at 03:15 UTC, the Railway service `database-backup` reads the whole database at one single moment, encrypts it and stores one object in the Cloudflare R2 bucket `agro-backups-prod` (EU).
- A copy is named `agro-<date>T<time>Z-<random>.tar.gz.age`. The date and time are UTC. To see the list, open the bucket in the panel of Cloudflare.
- The bucket refuses to delete or overwrite a copy during 14 days and deletes it at about 30 days.
- A copy holds every collection. Of the domain events, it holds only those not yet delivered.
- Only the **private key** opens a copy. The service holds only the public key. **Without the private key, no copy can be opened, and nobody can repair that.**
- A recovery loses the changes made after the copy: up to about 24 hours with the most recent one.

The commands run from a checkout of this repository after `npm ci`. They read `.env`; a value exported in the shell wins over the file.

| Command                                           | What it does                                                                      |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| `npm run backup:restore -- [copy] [--as <label>]` | Restores a copy in the local MongoDB, in `agro_restore` or `agro_restore_<label>` |
| `npm run backup:delete-restored`                  | Deletes every local restored copy, also one that stopped half way                 |
| `npm run recovery:load -- [copy]`                 | Loads a copy into the empty database of `RECOVERY_MONGO_URI`                      |
| `npm run recovery:mark-deletions -- <id> [id…]`   | Records again the deletion request of each account, in that same database         |
| `npm run recovery:cancel-passwords -- <id> [id…]` | Cancels the password of each account, in that same database                       |

- `[copy]` is the full name of the object. **Without it, the command takes the most recent copy.** `<label>` is 1 to 20 lowercase letters or digits.
- The whole copy is decrypted and checked before anything is written.
- The errors of the database show only a class or a code and the collection, because the full text can hold an email.

## What a recovery needs

Check today that you can reach all of these:

| What                                                   | Where it is                                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| The private key                                        | Password manager, and one offline place                           |
| Read-only token of the bucket, for your computer       | Password manager. Set it in the `BACKUP_S3_*` variables of `.env` |
| Accounts of Atlas, Cloudflare, Railway, Grafana Cloud  | Password manager, with their second factor                        |
| Access to this repository, Docker, Node 24 and `age`   | Your computer                                                     |
| `mongosh` (`brew install mongosh`) and the Railway CLI | Your computer                                                     |
| The Kafka command-line tools                           | A machine that reaches the production broker                      |

Variables of `.env` for the recovery commands: `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_AGE_IDENTITY_FILE` (full path of the key file, outside the repository) and `BACKUP_LOCAL_MONGO_URI`. Their format is in `.env_example`.

Variables of Railway to change when the cluster **or the name of the database** changes:

| Service                                             | Variables                                                                                                                 |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| API, outbox worker, consumer worker, weather worker | `MONGO_URL`, `MONGO_USERNAME`, `MONGO_PASSWORD`, `MONGO_DB`, and `MONGO_CONNECTION` or `MONGO_REPLICA_SET` if they differ |
| API, and any other service that has it              | `JWT_SECRET`                                                                                                              |
| `database-backup`                                   | `BACKUP_MONGO_URI`                                                                                                        |

## First setup

Once, in this order. Later deployments need no manual step.

1. **Key.** Install `age` (`brew install age`). Run `age-keygen -pq -o "$HOME/agro-backup-key.txt"`, never inside the repository, which is public. It prints the public key, `age1pq1…`. Save the file in the password manager **and** in one offline place. Read it back from both. Never paste it in Railway, in a chat or in the repository.
2. **Atlas.** Create the user `backup-reader` with the specific privilege `read` on the production database only, restricted to that cluster. Note the version of the server.
3. **Cloudflare R2.** The bucket `agro-backups-prod` has EU jurisdiction, a lock rule of 14 days and a lifecycle rule that deletes objects after 30 days. Create two tokens limited to it: Object Read & Write for Railway, and Object Read only for your computer.
4. **Release.** Merge the release to `main` and wait for the deployment.
5. **Railway.** In the environment `production` **only**, create the service `database-backup` from the same repository and branch `main`. In `dev` it would store copies of development in the same bucket, and one of them could become the most recent copy.

   | Setting        | Value                                                                                                                                                                                   |
   | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | Build          | The same as the weather worker                                                                                                                                                          |
   | Start command  | `node --import ./dist/src/apps/databaseBackup/instrumentation.js ./dist/src/apps/databaseBackup/runOnce.js`, for the first run with `--dry-run` at the end                              |
   | Cron schedule  | `15 3 * * *` (UTC)                                                                                                                                                                      |
   | Restart policy | Never                                                                                                                                                                                   |
   | Watch Paths    | `/src/apps/databaseBackup/**`, `/src/apps/shared/**`, `/src/Contexts/Backups/**`, `/src/Contexts/shared/**`, `/src/shared/**`, `/package.json`, `/package-lock.json`, `/tsconfig*.json` |

   | Variable                      | Value                                                                  |
   | ----------------------------- | ---------------------------------------------------------------------- |
   | `BACKUP_MONGO_URI`            | Full URI of `backup-reader`, **with the name of the database**. Sealed |
   | `BACKUP_AGE_RECIPIENT`        | The public key                                                         |
   | `BACKUP_S3_ENDPOINT`          | `https://<account>.eu.r2.cloudflarestorage.com`                        |
   | `BACKUP_S3_BUCKET`            | `agro-backups-prod`                                                    |
   | `BACKUP_S3_ACCESS_KEY_ID`     | Token of Railway                                                       |
   | `BACKUP_S3_SECRET_ACCESS_KEY` | Token of Railway. Sealed                                               |
   | `BACKUP_RUN_MAX_DURATION_MS`  | Optional. `900000` (15 min) by default                                 |
   | `NODE_ENV` and `OTEL_*`       | The shared ones ([variables](production-observability.md#variables))   |

   **Do not add** `MONGO_*`, `JWT_SECRET` or the private key.

6. **Dry run.** `railway cron run --service database-backup`. Expected in Grafana: `Database backup dry run ended`. Nothing is stored.
7. **First copy.** Remove `--dry-run` from the start command and run it again. Expected: `Database backup stored`, and one object in the bucket.
8. **Restore it.** Do the [check of every 3 months](#check-every-3-months) now. The line `Total` MUST show the same `collections` and `documents` as the log entry.
9. **Alerts.** Only now, run `npm run grafana:upload`. Before the first copy, the alert of 26 hours would fire at once.
10. **Next day.** Check that the scheduled run stored its copy.

## Daily operation

Nothing to do while no alert arrives.

- **Start a copy by hand**: `railway cron run --service database-backup`. Do it before any risky work on the data. It ends with `Database backup stored`.
- **Never store a copy of development in the production bucket.** It would become the most recent copy.

### Replace the key pair

1. Create a new pair with another file name, and save it in both places, as in step 1 of [First setup](#first-setup).
2. Change `BACKUP_AGE_RECIPIENT` in Railway to the new public key.
3. Start a copy by hand and **restore it with the new private key**. With a wrong public key, the copies count as correct and nobody can open them.
4. Keep the old private key until the last copy made with it is deleted, about 30 days later. The older copies open only with it.

### A credential leaked

| Leaked                    | What to do                                                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R2 token of Railway       | Revoke it in Cloudflare, create another one, set it in Railway and start a copy by hand. Its holder could download copies, but not open them. It could also **store false copies**: from the date of the leak, name in each command a copy whose date and size you find in the log of a real run |
| R2 token of your computer | Revoke it and create another one. It can only read, and the copies are encrypted                                                                                                                                                                                                                 |
| `backup-reader` of Atlas  | Change its password in Atlas and in `BACKUP_MONGO_URI`. Its holder could read the whole database: treat it as a breach of personal data                                                                                                                                                          |
| The private key           | [Replace the key pair](#replace-the-key-pair). Revoke both R2 tokens. If someone could also have downloaded a copy, treat it as a breach of personal data. The bucket does not allow deleting a copy before 14 days                                                                              |

## Recover a lost cluster

About 2 hours. **Do not open the application before step 9**: until then, erased accounts, old passwords and ended accesses are back.

### 1. Confirm the loss

1. The alert `MongoDB unreachable` or `MongoDB connection failed at start` fires, or the API answers `500`.
2. Look at the cluster in the panel of Atlas and at the status page of Atlas. A paused cluster, a change of the network access list or an outage of the provider is **not** a loss: correct it or wait.
3. Write down the time. The changes after the last copy will be lost.

### 2. Stop everything

1. Stop the merges to `main`: a deployment would start the services again.
2. In Railway, use **Remove** on the active deployment of `database-backup` first, then of the API, the outbox worker, the consumer worker and the weather worker. A copy of a half-loaded database would become the most recent one.

### 3. Create the new cluster

1. In Atlas, create a cluster with the same major version of MongoDB as the lost one, or a later one. The copy states its version when it is loaded. A project accepts only one free cluster: if the lost one still exists, create another project.
2. Create the user of the application, with the same role as before, and a new `backup-reader` with `read` on the database only.
3. Allow the network access of Railway, as before, and of your computer.
4. Do not create any collection. The load refuses a database that has one.

### 4. Load the copy

1. Choose the copy. With a lost cluster, the most recent one is normally correct.
2. In a terminal in this repository, after `npm ci`, check that `.env` has the [variables of the recovery commands](#what-a-recovery-needs) and that the key file exists.
3. Prepare the URI of the new cluster, with the user of the application and **the name of the database** after the server. In the password, write the special characters with their escape: `@` is `%40`, `/` is `%2F`.

   ```text
   mongodb+srv://<user>:<password>@<server>/<database>
   ```

4. Run this line. It shows nothing and waits: paste the URI and press Enter. The password stays out of the history of the shell.

   ```bash
   read -rs RECOVERY_MONGO_URI && export RECOVERY_MONGO_URI
   ```

   Use this same terminal for every `recovery:` command. In another one, run the line again.

5. Load the copy:

   ```bash
   npm run recovery:load
   ```

   To load another copy: `npm run recovery:load -- <name of the copy>`.

6. The command prints `<server>/<database>` and asks you to type that exact text. **Compare it first with the panel of Atlas**: the damaged database and the new one can have the same name.
7. If the load stops half way, the target is incomplete. Drop that database in Atlas and start this step again.

### 5. Check the data

1. Every line of the output MUST show the same number of documents and indexes as the copy (`120 of 120`). The command fails if they differ.
2. The line `Total` MUST show the same `collections` and `documents` as the entry `Database backup stored` with that `copyName` in Grafana. Then look at the lines of `users`, `locations`, `beds` and `plant_instances`: are they what you expect? They also count the locations and beds marked as deleted.
3. Some collections lose documents some minutes later. This is correct: MongoDB deletes the expired ones.

### 6. Repeat the changes that the copy does not have

The load prints four queries and the start of their time range. Run them in Grafana (Explore, Loki), from that time until now. **The logs last 14 days**, so do it now. If the copy is older, follow also [Copies older than 14 days](#copies-older-than-14-days).

Without these steps, erased accounts come back, stolen passwords work again and a person who lost access to a garden recovers it.

1. **Deletion requests.** Take every `userId`:

   ```bash
   npm run recovery:mark-deletions -- <userId> <userId>
   ```

2. **Password changes.** Take every `userId` of `Password updated` and `Password reset`:

   ```bash
   npm run recovery:cancel-passwords -- <userId> <userId>
   ```

   Each person sets a new password with "I forgot my password". Google and GitHub still work.

3. Read the result of each id:

   | Result      | Meaning                                                                     |
   | ----------- | --------------------------------------------------------------------------- |
   | `changed`   | Done                                                                        |
   | `unchanged` | It was already so, or the account has no password                           |
   | `notFound`  | The account was created after the copy. Nothing to do                       |
   | `conflict`  | Another change arrived at the same time. Run the command again with that id |

   The exit code is `1` if there is any `notFound` or `conflict`. The other ids are done.

   If the command ends with `FAILED` after you confirmed the target, some ids can be done and others not. Correct the cause and run the same command again, with all the ids: those already done answer `unchanged`.

4. **Administrator roles.** The entries `User roles changed` give `targetUserId`, `rolesAdded` and `rolesRemoved`. Apply them from the oldest to the newest. Connect `mongosh` to the new cluster. It asks for the password, so do not write it in the command:

   ```bash
   mongosh "mongodb+srv://<server>/<database>" --username <user>
   ```

   Then:

   ```js
   const id = UUID('<targetUserId>');
   db.users.findOne({ _id: id }, { username: 1, roles: 1 });
   // To remove the role:
   db.users.updateOne({ _id: id }, { $pull: { roles: 'admin' } });
   // To give it:
   db.users.updateOne({ _id: id }, { $addToSet: { roles: 'admin' } });
   ```

   Keep the role `user` always. Then list the administrators and check that you know every one: `db.users.find({ roles: 'admin' }, { username: 1 })`.

5. **Accesses to shared locations.** Group the entries by the pair `locationId` and `editorId`. **Only the last entry of each pair counts.** If it is `Location access revoked` or `Location access left`, delete that access:

   ```js
   db.location_accesses.deleteOne({
     locationId: UUID('<locationId>'),
     editorId: UUID('<editorId>')
   });
   ```

   `deletedCount: 0` means that the copy did not hold it. If the last entry is `granted`, the access is lost: the owner must invite again.

What cannot be repeated:

- An invitation that its owner withdrew after the copy leaves no log. It returns, and can be accepted until it expires, 7 days after it was sent.
- An account created after the copy does not exist. That person must register again.

### 7. Discard the unread messages of Kafka

The messages that Kafka still holds talk about changes that the new database may not have. The events that were pending in the copy are sent again.

With both workers stopped, on a machine with the Kafka command-line tools:

1. Look at the lag before you change anything:

   ```bash
   kafka-consumer-groups.sh --bootstrap-server <broker> \
     --group agro-domain-events-consumer --describe
   ```

   With `LAG` 0 in every line, continue with step 8. Above 0, some events were sent and not applied. Those older than the copy lose their effect. The crops of a deleted bed are corrected by the periodic sweep; the reminders and the like counters are not. Write down the number, and read those messages before you skip them if there are more than a few.

2. Move the group to the end of the main topic and of the three retry topics:

   ```bash
   for topic in agro.domain.events agro.domain.events.retry.5s \
     agro.domain.events.retry.30s agro.domain.events.retry.5m; do
     kafka-consumer-groups.sh --bootstrap-server <broker> \
       --group agro-domain-events-consumer --topic "$topic" \
       --reset-offsets --to-latest --execute
   done
   ```

3. Run the command of point 1 again. Every `LAG` MUST be 0.

If Kafka refuses the change because the group is active, a consumer worker still runs. Stop it, wait a minute and try again.

### 8. Change the variables without deploying

1. In Railway, set the variables of the new cluster ([list](#what-a-recovery-needs)) and a new `JWT_SECRET` (`openssl rand -base64 48`). The new secret closes every session, also those of a stolen account.
2. **Hold Alt and press "Deploy"** to save the changes without a deployment. A normal "Deploy" starts every service at once, and the workers MUST NOT start before the migrations end.

### 9. Start the services one by one

The version of `main` MUST be the same as the one that the load printed, or a later one. A later one applies the migrations that the copy does not have.

1. **API.** Deploy it alone. Wait until its log shows that it listens. If it stops with `Could not migrate up, a lock is in place.`, the copy held a migration lock: wait 6 minutes, until MongoDB deletes it, and deploy again.
2. **Outbox worker.** `Outbox saved position discarded` once is correct ([meaning](event-delivery-recovery.md#read-the-log-entries-of-the-outbox-worker)). One restart is acceptable. Then it sends the pending events of the copy.
3. **Consumer worker.** Check that the lag returns to 0.
4. **Weather worker.** It runs at its next schedule.
5. Check the application: sign in with your account, open a garden, change something small. The query of [pending events](event-delivery-recovery.md#find-the-pending-events) must be empty after a minute.
6. Tell the users which hours were lost, that they must sign in again, and that some must set a new password.

The erasure of the marked accounts happens by itself in about 3 hours. They cannot sign in from the start. Check later that they are gone.

If you forgot a part of step 6, do it now. The commands also work with the application open, while the logs still exist. Afterwards, **change `JWT_SECRET` again** and deploy the API: someone could have signed in with an old password or an old administrator role.

### 10. Start the copies again

1. Deploy `database-backup` with the new `BACKUP_MONGO_URI`.
2. Start a copy by hand and wait for `Database backup stored`. If the recovery took more than 26 hours, the alert `No database copy in 26 hours` was active, and this resolves it.
3. The new copy can have fewer records than the previous one. In that case, the alert of lost records is correct and expected.
4. Close the shell, so that `RECOVERY_MONGO_URI` disappears.
5. Remove the access of your computer from the network access list. Allow the merges again.

## Recover damaged data

The cluster works, but a defect or a mistake destroyed most of the data. If only some records are damaged, [rescue only that part](#rescue-a-part-of-the-data): a full recovery takes from everybody what they did after the copy.

1. Find **when** the damage happened: the logs, the deployments of that day and the alert `Database copy with far fewer records`.
2. [Stop everything](#2-stop-everything), so that the damage does not grow. Correct the cause before you open again.
3. Choose the last copy **made before the damage**, from the list in Cloudflare. Its name has the date in UTC. **Always write its name in the commands**: without a name they take the most recent copy, which can already hold the damage.
4. Restore it first on your computer, `npm run backup:restore -- <copy>`, and check that the damaged data is right there.
5. **Load it into another empty database, never over the damaged one**: another cluster, or another database name in the same cluster. The command refuses a database with data.
6. Prepare the users of the new database:
   - **Another cluster**: do [step 3](#3-create-the-new-cluster) of the recovery of a lost cluster.
   - **Another name in the same cluster**: in Atlas, give the user of the application its role on the new name too, and give `backup-reader` the privilege `read` on it. In step 8, change `MONGO_DB`. In step 10, change **the name of the database in `BACKUP_MONGO_URI`**. If you forget it, the daily copy keeps copying the damaged database, counts as correct, and no alert fires.
7. Continue from [step 4](#4-load-the-copy) of that guide, with the name of the copy. When the command asks for the target, check twice that it is the new one.
8. Keep the damaged database until you verified the recovery. It has the most recent data: use it to find accounts, passwords, roles and accesses that changed after the copy, as in the next section. Then delete it, because it holds personal data.

### Copies older than 14 days

The logs do not reach the date of the copy. Compare it with a **later undamaged source**: another copy, or the damaged database if its accounts are intact. The comparison reads local copies: to use the damaged database, make a copy of it first and restore that copy as `later`. For that, if you already removed `database-backup`, deploy it again without changing its variables, [start a copy by hand](#daily-operation), wait for `Database backup stored` and remove it again. From then on the most recent copy is one of the damaged database, so **always write the name of the copy**.

1. Restore both copies on your computer:

   ```bash
   npm run backup:restore -- <older copy> --as older
   npm run backup:restore -- <later copy> --as later
   ```

   When they offer to delete the data, press Enter to keep it.

2. In `mongosh`, connected with the value of `BACKUP_LOCAL_MONGO_URI`:

   ```js
   const older = db.getSiblingDB('agro_restore_older');
   const later = db.getSiblingDB('agro_restore_later');
   const uuid = (id) => id.toUUID().toString();
   const roles = (user) => [...user.roles].sort().join();

   older.users.find().forEach((user) => {
     const now = later.users.findOne({ _id: user._id });
     if (now === null) return print('mark-deletions (erased)', uuid(user._id));
     if (now.deletionRequestedAt && !user.deletionRequestedAt)
       print('mark-deletions (asked)', uuid(user._id));
     if (now.password !== user.password)
       print('cancel-passwords', uuid(user._id));
     if (roles(now) !== roles(user))
       print('roles', uuid(user._id), 'now:', roles(now));
   });

   older.location_accesses.find().forEach(({ locationId, editorId }) => {
     if (later.location_accesses.findOne({ locationId, editorId }) === null)
       print('remove access', uuid(locationId), uuid(editorId));
   });
   ```

3. Apply the result with the steps of [Repeat the changes](#6-repeat-the-changes-that-the-copy-does-not-have). An account that only the older copy holds was erased in between: it MUST be marked again.
4. The later copy also has a date. Run the four queries of Grafana from that date until now.
5. Delete both: `npm run backup:delete-restored`.

**Limit**: without a later undamaged source, nobody can know which accounts were erased, or which passwords, roles and accesses changed, before the last 14 days. Look for the erasures in your own records, such as emails from users. Cancel every password if you suspect a theft. State in writing what could not be checked.

## Rescue a part of the data

For example, a defect deleted the beds of some users three days ago. The others keep what they did since then.

**Rules**: the rescue MUST NOT change any record outside the damage. It MUST NOT bring back data of an account that no longer exists or that waits to be erased.

1. Correct the cause first, or the damage returns.
2. **Start a copy of production by hand** and wait for `Database backup stored`. It is the way back if the script is wrong.
3. Restore on your computer the last copy made **before** the damage: `npm run backup:restore -- <copy> --as before`.
4. Restore the new copy too: `npm run backup:restore -- <new copy> --as now`. Press Enter to keep both.
5. List the damage by comparing both. For records that disappeared, in `mongosh`:

   ```js
   const before = db.getSiblingDB('agro_restore_before');
   const now = db.getSiblingDB('agro_restore_now');
   const missing = before.beds
     .find()
     .toArray()
     .filter((bed) => now.beds.findOne({ _id: bed._id }) === null)
     .filter((bed) =>
       now.users.findOne({
         _id: bed.userId,
         deletionRequestedAt: { $exists: false }
       })
     );
   missing.forEach((bed) => print(bed._id.toUUID().toString()));
   ```

   Records that a defect marked as deleted, or changed, still exist: compare their fields and not only their ids. Separate what the defect did from what the users did on purpose.

6. Find the related records of the same damage: the crops of a bed, its reminders, its seed lots, its cultivation log. A bed without its crops is only half a rescue.
7. Write a script **for this case only** and have it reviewed. It MUST:
   - work only on the listed ids;
   - insert only the ids that production does not have, and change a record only if its `version` is still the one of the new copy;
   - look again in production, before each write, that the account exists and does not wait to be erased;
   - raise the `version` of each record that it changes, so that an open edit does not overwrite it;
   - have a trial mode, on by default, that prints each change and writes nothing.
8. Try it against the local `agro_restore_now` and look at the result.
9. Run it in trial mode against production. Compare the number of changes with the list. **If they differ, stop.**
10. Run it with writes. Check the records in the application, and that the number of the other records did not change.
11. Delete the local data: `npm run backup:delete-restored`.

## Open a copy by hand

Only if the commands of this repository do not work. It writes personal data without encryption to the disk.

Work in a new folder outside this repository, which is public:

```bash
mkdir "$HOME/agro-by-hand" && cd "$HOME/agro-by-hand"
mkdir restored
```

Download the copy from the panel of Cloudflare to that folder. Create there `target.yaml` with a text editor, so that the password stays out of the history of the shell and of the list of processes. Write the URI **without the name of the database**: with it, `mongorestore` skips every record and does not fail. The special characters of the password need their escape: `@` is `%40`, `/` is `%2F`.

```yaml
uri: 'mongodb+srv://<user>:<password>@<server>/'
```

Then:

```bash
age -d -i <key file> <copy> | tar xz -C restored
rm restored/manifest.json
docker run --rm -v "$PWD:/work" mongo:8.0 mongorestore \
  --config /work/target.yaml --dir /work/restored \
  --nsFrom "<database>.*" --nsTo "<target database>.*"
```

- The last line MUST say `0 document(s) failed to restore` and the total of documents of `manifest.json`.
- `<database>` is the name of the folder inside `restored`.
- `mongo:8.0` holds the tools for the version of production. If the target is on your computer, use `host.docker.internal` as its server.
- `manifest.json` gives the version of the application and the number of documents per collection. Before you delete it, note them to compare by hand.
- At the end, delete the folder with everything in it: `cd "$HOME" && rm -r "$HOME/agro-by-hand"`.

## Alerts

They arrive on Telegram.

### No database copy in 26 hours

**List the bucket first**, in the panel of Cloudflare.

- **There is a copy of today**: the copy is correct and only its telemetry failed. Look for lines with `"service":"telemetry"` in the console of `database-backup` in Railway ([meaning](production-observability.md#read-a-telemetry-line)). While the telemetry fails, **the warning of lost records does not arrive either**: search for `Database backup lost records` in that console.
- **There is no recent copy**: open the last runs of `database-backup` in Railway.

  | What you see                                             | Cause and correction                                                                                                         |
  | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
  | No run                                                   | The schedule is missing or paused, or the last run hangs. Check the cron schedule                                            |
  | `Database backup could not start: invalid configuration` | The entry names the variable                                                                                                 |
  | `Database backup failed`, `stage` `connect`              | User, password, network access list, or the cluster                                                                          |
  | `stage` `read`                                           | The read failed three times or took more than a minute. If the database grew a lot (above 200 MB), the design needs a review |
  | `stage` `check`                                          | The database has no accounts or no catalog. **It may be a loss of data**: look at production before anything else            |
  | `stage` `pack` or `encrypt`                              | A defect, or a wrong public key                                                                                              |
  | `stage` `store`                                          | Token, bucket or free limit of Cloudflare                                                                                    |

Correct the cause and start a copy by hand. The alert resolves by itself in some minutes.

**Limit**: an outage of Grafana Cloud sends no alert at all. The check of every 3 months finds copies that stopped in silence.

### Database copy with far fewer records

The last copy has at least 20 % fewer accounts, locations, beds or crops than the previous one. The copy is stored.

1. Find out if somebody deleted them on purpose: a user with many records, a cleaning.
2. If not, treat it as damage **now**: [rescue a part](#rescue-a-part-of-the-data) or [recover damaged data](#recover-damaged-data). The good copies are deleted at about 30 days.
3. Download the last good copy from Cloudflare to a safe place, still encrypted, if the investigation can take weeks. Delete it when you finish.

**The alert resolves by itself after 1 hour. That does not mean that the data returned.** The next run compares with the smaller copy and does not warn again.

### Database copy could not be compared

The copy is stored, but the counts of the previous one could not be read. A loss would not be seen, today or tomorrow, because the next run compares only with this copy. Compare them by hand:

```bash
npm run backup:restore -- <previous copy> --as previous
npm run backup:restore -- <last copy> --as last
```

Press Enter to keep each one. Look at the lines of `users`, `locations`, `beds` and `plant_instances` in both outputs. The application only marks locations and beds as deleted, so compare also those that are active, in `mongosh`:

```js
for (const name of ['agro_restore_previous', 'agro_restore_last']) {
  const copy = db.getSiblingDB(name);
  print(
    name,
    copy.locations.countDocuments({ status: { $ne: 'deleted' } }),
    copy.beds.countDocuments({ deleted: { $ne: true } })
  );
}
```

Then run `npm run backup:delete-restored`. The alert resolves by itself after 1 hour, also if nobody compared anything.

### Restore check of every 3 months

It is a reminder, not a failure. Do the next section.

## Check every 3 months

Telegram reminds you on 15 March, June, September and December, between 09:00 and 10:00 UTC, once. It proves that the key still opens the copies.

1. Take the private key **from the password manager**, not from a file that you already had. Save it outside the repository and set `BACKUP_AGE_IDENTITY_FILE`.
2. Start the local MongoDB (`npm run docker:infra`) and run `npm run backup:restore`.
3. The date of the copy MUST be of today or yesterday. The line `Total` MUST show the same `collections` and `documents` as its entry `Database backup stored`.
4. Look at a few records you know.
5. Type `yes` to delete the restored data. Delete the key file from the disk.
6. Once a year, read back also the key of the offline place.

If something fails, correct it the same day: until then there is no proof that production can be recovered.

## Rehearse a recovery

With a real copy, on a cluster that is **not production**. Do it before you rely on this guide, and after any large change of the database or of the workers. Time it: the limit is 2 hours.

1. In Atlas, create a **new project** with a free cluster.
2. Follow [Recover a lost cluster](#recover-a-lost-cluster) from step 3 to step 6 against that cluster. Mark one account and cancel one password, of accounts that you know.
3. Save the configuration of your computer: `cp .env .env.before-rehearsal`. Git ignores both files. Check first that `.env.before-rehearsal` does not exist already.
4. The API and the workers read `.env` **over** the shell, so change the values **in `.env`**:

   | Variable            | Value                                       |
   | ------------------- | ------------------------------------------- |
   | `MONGO_*`           | The rehearsal cluster                       |
   | `NODE_ENV`          | `development`                               |
   | `RESEND_API_KEY`    | Empty, so that no email reaches a real user |
   | `KAFKA_BROKERS`     | `localhost:9092`                            |
   | `REDIS_URL`         | The local one, or empty                     |
   | `JWT_SECRET`        | A new one                                   |
   | `OTEL_SDK_DISABLED` | `true`                                      |

5. Empty the local Kafka, because old development messages would change the data:

   ```bash
   docker compose -f docker/docker-compose.yml up -d --force-recreate --renew-anon-volumes agro-api-kafka
   ```

6. **Before you start anything, read `.env` and check that no variable names the production cluster or broker, and that `RESEND_API_KEY` is empty.** Real people are in this data.
7. Start each process in its own terminal, in this order. Wait until the API listens before you start the workers: `npm run dev`, then `npm run worker:dev`, then `npm run consumer:dev`. Do not use `npm run dev:services`: it starts all at once, and the weather worker too.
8. Check:

   | Check                                                           | Limit                          |
   | --------------------------------------------------------------- | ------------------------------ |
   | `Outbox saved position discarded` once, and no repeated restart | 1 restart                      |
   | A new event (like a plant) reaches the local Kafka              | 5 s                            |
   | The marked account cannot sign in, and is erased later          | About 3 h, outside the 2 hours |
   | The old password does not open the account                      |                                |
   | A session token signed with the old `JWT_SECRET` answers `401`  |                                |
   | The whole guide                                                 | 2 h                            |

9. Clean up: delete the cluster and its Atlas project, run `npm run backup:delete-restored`, recreate the local Kafka with the command of point 5 (events of production passed through it), restore `.env` with `mv .env.before-rehearsal .env`, and delete the key file.
10. Correct this guide with what failed. Write the date and the result in the [roadmap](../roadmap.md).
