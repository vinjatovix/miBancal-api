# Runbook: production observability on Grafana Cloud

Both Railway environments, `dev` and `prod`, send logs, metrics and traces over OTLP to one Grafana Cloud free-tier stack in the EU region ([observability pipeline](../spec/modules/observability-pipeline.md), [ADR 0006](../adr/0006-opentelemetry-and-grafana-observability.md)). The label `deployment_environment_name` tells the two environments apart on every metric series, log stream and trace. The local stack works the same way under `local` ([logs](local-observability-logs.md), [metrics](local-observability-metrics.md), [traces](local-observability-traces.md)).

No process writes log files or stores logs in MongoDB. Railway's log viewer shows the console: one masked JSON line per entry.

## Variables

Set them as shared variables of each Railway environment. Never put a token in the repository, in `.env_example` or in a log.

| Variable                      | `dev`                             | `prod`                             |
| ----------------------------- | --------------------------------- | ---------------------------------- |
| `NODE_ENV`                    | `production`                      | `production`                       |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Grafana Cloud OTLP gateway (EU)   | Same gateway                       |
| `OTEL_EXPORTER_OTLP_HEADERS`  | `Authorization=Basic <dev token>` | `Authorization=Basic <prod token>` |
| `OTEL_RESOURCE_ATTRIBUTES`    | `deployment.environment.name=dev` | `deployment.environment.name=prod` |
| `OTEL_METRIC_EXPORT_INTERVAL` | `60000`                           | `60000`                            |
| `OTEL_TRACES_SAMPLER`         | unset (`parentbased_always_on`)   | unset (`parentbased_always_on`)    |
| `OTEL_TRACES_SAMPLER_ARG`     | set only with a ratio sampler     | set only with a ratio sampler      |

- Each environment has its own OTLP token. Revoking one leaves the other exporting.
- Leave `OTEL_SERVICE_NAME` unset: each process names itself (`agro-api`, `outbox-worker`, `consumer-worker`, `weather-worker`, `database-backup`), and the dashboards and rules filter by those names.
- Change the sampler only once the weekly volume passes half of a free-tier limit (50 GB of logs, 50 GB of traces, 10k active series).
- Railway sets `RAILWAY_REPLICA_ID` itself. The metrics carry it as `service.instance.id`, so two replicas write distinct series. Logs and traces do not carry it.

## Start commands

Each service runs plain `node`, never `npm`, so `SIGTERM` reaches the process and the last telemetry is flushed. The `--import` loads the instrumentation before the application.

| Service                | Start command                                                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| API                    | `node --import ./dist/src/apps/agroApi/instrumentation.js ./dist/src/index.js`                              |
| Outbox worker          | `node --import ./dist/src/apps/outboxWorker/instrumentation.js ./dist/src/apps/outboxWorker/index.js`       |
| Consumer worker        | `node --import ./dist/src/apps/consumerWorker/instrumentation.js ./dist/src/apps/consumerWorker/index.js`   |
| Weather worker (cron)  | `node --import ./dist/src/apps/weatherWorker/instrumentation.js ./dist/src/apps/weatherWorker/runOnce.js`   |
| Database backup (cron) | `node --import ./dist/src/apps/databaseBackup/instrumentation.js ./dist/src/apps/databaseBackup/runOnce.js` |

The commands live in each service's settings in Railway. Compare them with this table after creating or changing a service.

**Restart policy of the consumer worker**: **On Failure**, with a limit of **300** restarts (Settings → Deploy → Restart Policy; set since 2026-12-27). After Kafka stops it for good, the worker waits 3 minutes before it exits, so 12 hours of a Kafka that comes and goes spend about 240 restarts at most. Railway does not document that its count returns to 0, so several long outages can add up.

## Read a `telemetry` line

Lines with `"service":"telemetry"` come from the export itself. They go to the console only, never to Grafana Cloud.

| Level   | Message                                                                                     | What to do                                                                                                    |
| ------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `error` | `Telemetry export is off: a deployed process needs deployment.environment.name dev or prod` | Set `OTEL_RESOURCE_ATTRIBUTES` for the environment and redeploy. The process serves but exports nothing.      |
| `error` | `Telemetry export is off: the start command did not load the instrumentation`               | Fix the service's start command from the table above. The process serves but exports nothing.                 |
| `warn`  | `<Signal> export to the OTLP endpoint is failing`                                           | Grafana Cloud or the token refuses the export; `cause` says why. Check the token and the stack's status page. |
| `info`  | `<Signal> export to the OTLP endpoint has recovered`                                        | Nothing. The outage is over.                                                                                  |
| `warn`  | `Telemetry export could not start`                                                          | The SDK failed at start; `cause` says why. The process serves without export until the next deploy.           |

`<Signal>` is `Log`, `Metric` or `Trace`. One warning comes per outage, not per failed batch.

## Upload the dashboards and alert rules

The files under `docker/grafana/` are the only source. The local stack loads them on start. Grafana Cloud receives them through the upload script:

```bash
npm run grafana:upload
```

> **Do not run it before the first copy of the database is stored in production** ([first setup](database-backup-and-recovery.md#first-setup)). Without a copy, the alert of 26 hours fires at once.

- The script reads `GRAFANA_CLOUD_URL` (`https://<stack>.grafana.net`) and `GRAFANA_CLOUD_TOKEN` from your local `.env`, which git ignores (see `.env_example`). A value exported in the shell wins over the file, so `GRAFANA_CLOUD_TOKEN=glsa_… npm run grafana:upload` still works for a one-off token.
- The token is a service-account token with dashboard and alerting write scopes. Keep it in `.env` or in your shell, never in a file git tracks.
- The script renders the rules for `prod` with the Cloud datasources (`grafanacloud-prom`, `grafanacloud-logs`), finds or creates the folder `Agro`, uploads both dashboards and every rule group, and prints one line per item.
- It stops before any request when a variable or a placeholder is missing, and at the first refused request, naming the item and the HTTP status.
- A second run changes nothing.
- Each rule group is replaced whole: a rule that is no longer in the file disappears from its group, and so does one created by hand inside it.
- After the first upload that brings `3 API 5xx responses in 15 minutes`, confirm in Grafana that `API 5xx responses above 5 %` is gone. If it is still there, delete it by hand.
- Before the first upload, confirm the datasource UIDs with `GET /api/datasources`. A wrong UID uploads rules that fail to evaluate.
- Rules uploaded this way stay editable in the UI. A change made there is lost at the next upload: copy it into `docker/grafana/` first.

The dashboards have an **Environment** selector (one environment at a time) and one selector per datasource.

## Alert rules

There are nineteen rules, in the groups `agro` (14), `agro-backups` (4) and `agro-email-quota` (1). All of them filter `deployment_environment_name="prod"` in Grafana Cloud, so `dev` never fires them. The only exception is `Restore check of every 3 months`, which reads only the date. They notify through the contact point described in [Alert notifications](#alert-notifications).

| Rule                                            | Fires when                                                                                           | Covers                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outbox events waiting over 5 minutes            | The oldest pending outbox event waited more than 300 s, for 30 s                                     | The outbox worker: stopped, stuck, Kafka refusing its producer, or Kafka refusing one event. It is the only rule for the outbox worker's Kafka side. Steps in [its section](#outbox-events-waiting-over-5-minutes).                                                                                       |
| Domain event sent to the DLQ                    | At least one event reached the dead letter topic in the last 24 hours                                | The consumer worker's failed events.                                                                                                                                                                                                                                                                      |
| 3 API 5xx responses in 15 minutes               | The API gave 3 or more server-error answers (`5xx`) in 15 minutes, whatever the traffic              | Any route that fails, and the outside providers that fail (`503`). Severity `warning`. The threshold is provisional: review it by 2027-02-28. Steps in [its section](#3-api-5xx-responses-in-15-minutes).                                                                                                 |
| MongoDB unreachable                             | A process saw no MongoDB heartbeat for more than 60 s, for 2 minutes                                 | The API, the outbox worker and the consumer worker while they run.                                                                                                                                                                                                                                        |
| Kafka unreachable                               | At some moment of the last 10 minutes, more than 120 s without a Kafka group heartbeat, for 1 minute | The consumer worker only. The outbox worker's producer has no idle heartbeat; the outbox lag rule covers it. Steps in [its section](#kafka-unreachable).                                                                                                                                                  |
| MongoDB connection failed at start              | A process logged `MongoDB connection failed after all attempts` in the last 5 minutes                | A process that exits at start because it cannot connect: its heartbeat age never reaches 60 s.                                                                                                                                                                                                            |
| Consumer group keeps rebalancing                | The consumer worker joined its consumer group more than 10 times in 15 minutes                       | A consumer worker stuck rejoining its group, so barely consuming. The threshold is provisional: review it against real redeploys.                                                                                                                                                                         |
| Failed sign-ins above 50 in 15 minutes          | More than 50 `401` answers of local, Google and GitHub sign-in over all clients in 15 minutes        | Credential stuffing spread over many addresses, each under the per-address limiter. Severity `warning`. `429` refusals and `400` on activation or reset do not count. The threshold is provisional: review it against real failed sign-ins.                                                               |
| Mass catalog scraping above 150 pages in 1 hour | One client reads more than 150 distinct catalog detail pages in one hour                             | Mass scraping or aggressive crawling of public catalog detail sheets (`/plants/:id`, `/families/:id`, `/anomalies/:id`, `/garden-inputs/:id`). Severity `warning`. Only distinct paths count, so page reloads stay below threshold. The threshold is provisional: review it against real catalog traffic. |
| Administrator role granted                      | An account received the `admin` role in the last 15 minutes; one alert per grant                     | Any new administrator, intended or not. Severity `critical`. Steps in [its section](#administrator-role-granted).                                                                                                                                                                                         |
| Registrations above 20 in 15 minutes            | More than 20 registrations with email and password over all clients in 15 minutes                    | Bursts of accounts spread over many addresses, which can spend the daily email quota. Severity `warning`. The threshold is provisional: review it by 2027-02-28. Steps in [its section](#registrations-above-20-in-15-minutes).                                                                           |
| Password reset requests above 20 in 15 minutes  | More than 20 password reset requests over all clients in 15 minutes                                  | Bursts of reset emails spread over many addresses, with the same effect. Severity `warning`. The threshold is provisional: review it by 2027-02-28. Steps in [its section](#password-reset-requests-above-20-in-15-minutes).                                                                              |
| Consumer worker stopped sending data            | The consumer worker sent no data for 15 minutes                                                      | A consumer worker that is stopped or crashed, or whose telemetry fails. Severity `critical`. Steps in [its section](#consumer-worker-stopped-sending-data).                                                                                                                                               |
| API stopped sending data                        | The API sent no data for 15 minutes                                                                  | An API that is stopped or crashed, or whose telemetry fails. Severity `critical`. Steps in [its section](#api-stopped-sending-data).                                                                                                                                                                      |
| No database copy in 26 hours                    | No correct copy of the database was logged in 26 hours                                               | The daily copy: failed, not started, or without telemetry. Severity `critical`. Steps in [its section](#no-database-copy-in-26-hours).                                                                                                                                                                    |
| Database copy with far fewer records            | The last copy has at least 20 % fewer accounts, locations, beds or crops                             | A mass deletion by mistake. Severity `critical`. Steps in [its section](#database-copy-with-far-fewer-records).                                                                                                                                                                                           |
| Database copy could not be compared             | The counts of the previous copy could not be read                                                    | A loss that nobody would see. Severity `warning`. Steps in [its section](#database-copy-could-not-be-compared).                                                                                                                                                                                           |
| Restore check of every 3 months                 | 15 March, June, September and December, 09:00 UTC                                                    | A key or a copy that no longer works. Severity `info`. Steps in [its section](#restore-check-of-every-3-months).                                                                                                                                                                                          |
| Emails sent above 50 in 24 hours                | The provider accepted more than 50 emails of any kind in the last 24 hours                           | A slow trickle that spends the daily email quota without a 15-minute alert. Severity `warning`. The threshold is provisional: review it by 2027-02-28. Steps in [its section](#emails-sent-above-50-in-24-hours).                                                                                         |

The heartbeat rules read the gauge `agro_dependency_heartbeat_age_seconds{agro_dependency="mongodb"|"kafka"}`: seconds since the last successful heartbeat, or since start before the first one. A stopped or scaled-down service sends no data, and those rules treat that as OK. `Kafka unreachable` reads the highest age of the last 10 minutes, so a worker that restarted or stopped can keep it active for up to 10 minutes more. Two services are the exception, because their silence has a rule of its own: `API stopped sending data` and `Consumer worker stopped sending data`.

### Outbox events waiting over 5 minutes

1. Look at the outbox worker service in Railway. If it does not run, read its last lines, fix the cause and start it: it sends the pending events by itself.
2. Look for refused events in Loki:

   ```logql
   {deployment_environment_name="prod", service_name="outbox-worker"} |= "Outbox event refused by the broker"
   ```

   The entry gives `eventId`, `eventName` and the error of the broker. The worker writes it **once per event and process**, so search back to the last start of the worker. `Outbox events refused by the broker remain pending` gives how many there are.

3. A refused event does not stop the others, but it **keeps this alert active and can hide a new problem**: the alert measures only the oldest pending event. While it is active, check that newer events are sent with the query of the [recovery runbook](event-delivery-recovery.md#find-the-pending-events).
4. Correct the cause of the refusal (for example, the limit of the message size). The worker tries the event again every 30 s, and the alert resolves by itself.

### Kafka unreachable

The consumer worker lost Kafka for more than 2 minutes. Until it returns, no reminder is updated from logged work, no cascade runs from an event and no like is counted. The events wait in Kafka for at least 7 days.

**What the worker does by itself**

- **Kafka fails while it reads.** Usually kafkajs tries again by itself and logs `Restarting the consumer in …ms`. The process does not end.
- **kafkajs gives up.** The worker logs the cause, waits 3 minutes, closes within 15 s and exits with code 1. Railway starts it again.
- **Kafka is unavailable at start.** The worker tries again in the same process, with waits of 5, 10, 20, 40 and then 60 s, without a maximum. It spends no restart.

**Steps**

1. Check the broker service in Railway: running, and with free memory. A broker without memory can answer some requests and refuse others.
2. Look for the attempts at start in Loki. `attempt` and `waitMs` say how long it has been trying, and the error gives the cause:

   ```logql
   {deployment_environment_name="prod", service_name="consumer-worker"} |= "Kafka unavailable at start; trying again"
   ```

3. Look for the stops that end in a restart:

   ```logql
   {deployment_environment_name="prod", service_name="consumer-worker"} |= "Kafka consumer stopped for good; the worker will restart"
   ```

4. Restore the broker. If it is healthy and the attempts continue, check the address and the credentials of the worker: a wrong one gives the same entries.
5. Expect `Consumer worker started; listening for domain events` within about 2 minutes, unless the worker is in its 3 minutes of wait. The alert resolves up to 10 minutes after the recovery.

**Restart the worker by hand only if Railway no longer restarts it**, because it spent its [restart limit](#start-commands).

**Which alert covers each phase**

| Phase                                              | Alert                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------- |
| The outage, with the worker waiting or restarting  | `Kafka unreachable`                                                             |
| The worker is left stopped, from 15 minutes onward | [`Consumer worker stopped sending data`](#consumer-worker-stopped-sending-data) |

Between both there are about 5 minutes without an active alert: `Kafka unreachable` resolves about 10 minutes after its last high value. That notice of resolution does not mean that Kafka is back.

**Periodic tasks.** The removal of the contents of deleted beds and locations (every 5 minutes) and the erasure of accounts (every hour) do not use Kafka and keep running during the waits. Each restart begins their interval again, so they can be delayed while Kafka comes and goes. No work is lost: they do what is pending once a process lives for a full interval.

### Consumer worker stopped sending data

The rule fires when the consumer worker sent no MongoDB heartbeat for 15 minutes. A deployment does not fire it. While the worker is stopped, no cascade, no reminder update and no like count happens; the events wait in Kafka.

1. Look at the consumer worker service in Railway: running, crashed or stopped.
2. If it runs, look for `telemetry` lines in its console. Only the export fails, and events are still handled. A revoked token or an outage of Grafana Cloud gives the same alert.
3. If it does not run, read its last lines, fix the cause and start it. A long Kafka outage can spend its [restart limit](#start-commands): check first that the broker is healthy.
4. **Start it before 7 days pass.** From then on, Kafka can delete messages that nobody read, and they cannot be recovered from the broker.
5. Check that the lag of the group `agro-domain-events-consumer` returns to 0.

Limits:

- A worker that crashes and starts again in a loop can still send data at each start. The rule does not fire until the platform stops restarting it. When the cause is Kafka, [`Kafka unreachable`](#kafka-unreachable) covers it.
- `dev` never fires it, like the other rules.

### API stopped sending data

The rule fires when the API sent no MongoDB heartbeat for 15 minutes. The API sends it without requests, so a quiet night does not fire it, and neither does a deployment that ends well. If the API is down, nothing works for any user.

1. Open `/api/v1/health` of the production API.
2. **If it answers, the API works and only its telemetry fails.** Look for [`telemetry` lines](#read-a-telemetry-line) in its console. A revoked token gives this alert.
3. If it does not answer, look at the API service in Railway: running, crashed or stopped. Read its last lines, fix the cause and start it.
4. If [`Consumer worker stopped sending data`](#consumer-worker-stopped-sending-data) is active too, suspect what they share first: the token, Grafana Cloud or the platform.

The alert resolves by itself when the API sends data again.

Limits:

- An API that crashes and starts again in a loop can send data at each start. The rule does not fire until the platform stops restarting it.
- An API that hangs at start, after it connects to MongoDB, sends data and answers nothing.
- A failure of the domain or of the platform's proxy leaves the API running and out of reach.
- While Grafana Cloud is down, no alert arrives.

The [outside check](#outside-check-of-the-health-route) covers the first three when they last about 5 minutes.

### 3 API 5xx responses in 15 minutes

The API gave 3 or more server-error answers in 15 minutes, all routes together and whatever the traffic. The rule counts the `Request completed` entries of the log, one for each answered request. It does not read the metrics, because they can miss the first failures of a route.

- **What 3 means**: the web application repeats a failed read twice, so one broken screen opened once gives 3 answers. A failed save is not repeated and gives 1.
- **Threshold**: 3 in 15 minutes. Severity `warning`. The value is provisional: review it by 2027-02-28.

When it fires:

1. If [`MongoDB unreachable`](#alert-rules) is active, follow that one: the errors come from it.
2. See which routes fail, in Explore → Loki:

   ```logql
   sum by (http_route, http_response_status_code) (count_over_time({deployment_environment_name="prod", service_name="agro-api"} |= "Request completed" | http_response_status_code >= 500 [15m]))
   ```

3. A `503` means that an outside provider failed (Google or GitHub sign-in, or the weather). Look at the state of that provider.
4. For any other status, read the error and its request: `{deployment_environment_name="prod", service_name="agro-api"} | detected_level="error" | url_path!=""`.

Limits:

- While the alert is active, more errors raise no second one.
- **Resolved does not mean repaired.** The alert resolves when fewer than 3 errors are left in the last 15 minutes, also because nobody used the broken route.
- A request that the client cut before the answer does not count.
- A log export outage, or a spent log quota, hides the errors from the rule.

### No database copy in 26 hours

No `Database backup stored` arrived in 26 hours. Severity `critical`. The run failed or never started, or only its telemetry failed. **List the bucket first** to tell them apart: [steps](database-backup-and-recovery.md#no-database-copy-in-26-hours). It resolves after the next correct copy. An outage of Grafana Cloud sends no alert.

### Database copy with far fewer records

The last copy has at least 20 % fewer accounts, locations, beds or crops than the previous one. Severity `critical`, one alert per kind. The copy is stored, but the good ones are deleted at about 30 days: [steps](database-backup-and-recovery.md#database-copy-with-far-fewer-records). It resolves by itself after 1 hour, and that does not mean that the data returned.

### Database copy could not be compared

The copy is stored, but the counts of the previous one could not be read. Severity `warning`. Compare both by hand, because the next run compares only with the last one: [steps](database-backup-and-recovery.md#database-copy-could-not-be-compared). It resolves by itself after 1 hour.

### Restore check of every 3 months

A reminder, not a failure. Severity `info`. It arrives on 15 March, June, September and December, between 09:00 and 10:00 UTC, and resolves one hour later: [steps](database-backup-and-recovery.md#check-every-3-months).

### Administrator role granted

An account received the `admin` role through the API. Severity `critical`. Every grant fires its own alert, also a second one to the same account. The message names the account that received the role and the trace of the request.

When it fires:

1. Read the entry in Explore, with the trace id of the message. `actorUserId` is the account that made the change and `targetUserId` the one that received the role:

   ```logql
   {deployment_environment_name="prod", service_name="agro-api"} |= "User roles changed" | trace_id="<trace_id>"
   ```

2. Get the client address. The entry has none, but the request log of the same trace does, in `client_address`:

   ```logql
   {deployment_environment_name="prod", service_name="agro-api"} | trace_id="<trace_id>" | http_route="/api/v1/users/:userId/roles"
   ```

3. Ask the acting administrator whether they made the change.
4. If the grant was not intended, remove the role from the account. It applies at the next request of its open sessions, and nobody signs in again.
5. Secure the acting account. If its password or a session was stolen, its owner resets the password by email, which closes all its sessions. A password change is not enough: it keeps open the session that makes it, also for whoever copied its token. If the account is not in the owner's hands, remove its `admin` role too.
6. Check that no unintended administrator is left, because the role may have been granted again, or to other accounts. List the grants, over a range that covers the whole incident:

   ```logql
   {deployment_environment_name="prod", service_name="agro-api"} |= "User roles changed" | rolesAdded=~`.*"admin".*`
   ```

   Check the stored roles of each `targetUserId` and of the acting account, and remove `admin` where it is not intended.

The alert resolves on its own 15 minutes after the grant. That does not mean that the role was removed.

Limits:

- The message of a second grant can take about 5 minutes, the default group interval of the notification policy.
- With trace export off, the entries carry no trace id: a second grant to the same account within 15 minutes joins the first alert and may send no message.
- A change made directly in the database leaves no entry and no alert.
- A change whose commit MongoDB never confirms may be stored without an entry or an alert.
- A log export outage, or a spent log quota, hides the grant.

### After a return to a version without stored sessions

The versions before [Iteration 30c](../roadmap.md#iteration-30c-keep-the-sessions-in-the-database) do not look at the stored sessions. The owner accepted this risk on 2026-12-25, because the application has very few accounts. Review it when there are more users.

- The previous version accepts again the token of a closed session, and whoever renews it in time stays in until the signing key changes or the new version returns.
- It does not close sessions either. If a password changes while it runs, the sessions that were open can be accepted when the new version returns, until they expire 2 hours after the last time that the new version renewed them.

If you suspect a stolen access after that return, change `JWT_SECRET` and redeploy the API. It signs everybody out, in both versions.

### Registrations above 20 in 15 minutes

Too many registrations with email and password. The rule counts accepted requests (`202`), and those whose client cut the connection before the answer, because the email may still leave. First sign-ins with Google or GitHub do not count.

- **Refusals do not count**: `400`, `409` and `429` answers stay out.
- **Threshold**: more than 20 in 15 minutes, over all clients. Severity `warning`. The value is provisional: review it against real traffic by 2027-02-28.
- **Why it matters**: each request can send an email, and Resend's free plan allows 100 a day. A burst can leave real users without activation or reset emails.

When it fires:

1. See the shape and the size of the burst in the panel **Registrations** of the [Security row](local-observability-logs.md#security-row), environment `prod`.
2. List the client addresses in Explore:

   ```logql
   topk(20, sum by (client_address) (count_over_time({deployment_environment_name="prod", service_name="agro-api"} | http_request_method="POST" | http_route="/api/v1/auth/register" | http_response_status_code=202 or http_request_aborted="true" [15m])))
   ```

3. Check in Resend how many emails were sent today, and to whom.
4. With the Cloudflare proxy on, block the addresses or their range at Cloudflare's edge. With the proxy off, no edge block applies and the per-address limiter stays the only protection.

Limits:

- A slow trickle that never passes 20 in 15 minutes does not fire this rule. The daily alert [Emails sent above 50 in 24 hours](#emails-sent-above-50-in-24-hours) covers it.
- A log export outage, or a spent log quota, hides the requests from the rule.

### Password reset requests above 20 in 15 minutes

Too many password reset requests. The rule counts accepted requests (`202`), whether or not the email has an account, and those whose client cut the connection before the answer.

- **Refusals do not count**: `400` and `429` answers stay out.
- **Threshold**: more than 20 in 15 minutes, over all clients. Severity `warning`. The value is provisional: review it against real traffic by 2027-02-28.
- **Why it matters**: each request can send an email, and Resend's free plan allows 100 a day. A burst can leave real users without activation or reset emails.

When it fires:

1. See the shape and the size of the burst in the panel **Password reset requests** of the [Security row](local-observability-logs.md#security-row), environment `prod`.
2. List the client addresses in Explore:

   ```logql
   topk(20, sum by (client_address) (count_over_time({deployment_environment_name="prod", service_name="agro-api"} | http_request_method="POST" | http_route="/api/v1/auth/password/forgot" | http_response_status_code=202 or http_request_aborted="true" [15m])))
   ```

3. Check in Resend how many emails were sent today, and to whom.
4. With the Cloudflare proxy on, block the addresses or their range at Cloudflare's edge. With the proxy off, no edge block applies and the per-address limiter stays the only protection.

Limits:

- A slow trickle that never passes 20 in 15 minutes does not fire this rule. The daily alert [Emails sent above 50 in 24 hours](#emails-sent-above-50-in-24-hours) covers it.
- A log export outage, or a spent log quota, hides the requests from the rule.

### Emails sent above 50 in 24 hours

Many emails left in one day, even if no 15-minute alert fired. The rule counts one entry `Email sent` per email that the provider accepted in the last 24 hours, of every kind and over all clients.

- **What does not count**: requests that send no email, such as a reset request for an unknown email, and emails that the provider refused.
- **Threshold**: more than 50 in 24 hours. Severity `warning`. The value is provisional: review it by 2027-02-28, or when the email plan changes.
- **Why it matters**: Resend's free plan allows 100 emails a day. Once they are spent, nobody receives activation or password reset emails until 00:00 UTC, and the refused ones are not sent later.

When it fires:

1. See the shape in the panel **Emails sent** of the [Security row](local-observability-logs.md#security-row), environment `prod`, last 24 hours: a steady trickle or a burst.
2. In Resend, see the kinds of email and how many are left today: 100 less those sent and received since 00:00 UTC. The count of the alert covers 24 hours, so it does not give that number.
3. List in Explore the addresses with most registrations, reset requests and location invitations:

   ```logql
   topk(20, sum by (client_address, http_route) (count_over_time({deployment_environment_name="prod", service_name="agro-api"} | http_request_method="POST" | http_route=~"/api/v1/(auth/(register|password/forgot)|locations/:id/invited-emails)" | http_response_status_code=202 or http_request_aborted="true" [24h])))
   ```

   It ranks requests, not emails: a reset request for an unknown email counts here and sends none. Each account can ask for 10 invitations in 24 hours, so many invitations come from several accounts.

4. For abuse, block the addresses or their range at Cloudflare's edge when the Cloudflare proxy is on. With the proxy off, no edge block applies and the per-address limiter stays the only protection.
5. For a normal busy day (many addresses with few requests each, several kinds of email), raise the threshold or change the email plan.

Limits:

- The quota is renewed at 00:00 UTC and the count covers 24 hours, so the alert can fire, or stay active, after the renewal.
- No alert says that the quota is spent.
- While the alert stays active, a further rise raises no new one. One that is still active from the day before says nothing when the renewed quota is spent.
- These emails do not count, and can spend the quota: those whose acceptance was not confirmed, those sent from outside production with the same provider account, and those that the account receives.
- A log export outage, or a spent log quota, hides emails from the rule.

## Alert notifications

Firing alerts reach the owner's Telegram through a bot. The contact point lives only in Grafana Cloud: the upload script does not create it and does not touch it, and neither the bot token nor the chat id goes into the repository.

| Item               | Value                                                                 |
| ------------------ | --------------------------------------------------------------------- |
| Contact point      | `telegram-owner`, integration Telegram                                |
| Routing            | The default notification policy sends every alert to `telegram-owner` |
| Bot token, chat id | Stored only in the contact point; the token comes from `@BotFather`   |

To set it up, or to rebuild it in a new stack:

1. In Telegram, write `/newbot` to `@BotFather` (the verified account with exactly that username; look-alikes exist) and keep the token it returns.
2. Send any message to the new bot, then open `https://api.telegram.org/bot<token>/getUpdates` and read `chat.id`. A group chat id is negative.
3. In Alerting → Contact points, create `telegram-owner` with the token and the chat id, and press **Test**: a message must arrive.
4. In Alerting → Notification policies, set `telegram-owner` as the contact point of the default policy. Without it, rules fire and notify nobody.

If the token leaks, send `/revoke` to `@BotFather`, choose the bot, and paste the new token into the contact point.

## Outside check of the health route

The rules above read what the API sends. This check asks from outside whether the API answers. It lives only in Grafana Cloud, like the contact point, and is created by hand:

1. Confirm in the account that the free quota of Synthetic Monitoring covers about 43,200 executions a month: one a minute from one place. If it does not, visit less often, or stop here.
2. Create an HTTP check of `/api/v1/health` of the production API, from one place, every 60 s, that expects `200`.
3. Add an alert that fires after about 5 minutes of failure, **outside the folder `Agro`**. Each upload replaces the rule groups of that folder, and deletes any rule in them that is not in the repository.
4. Try it: put a wrong path in the check, wait for the Telegram message, put the right path back and wait for the alert to resolve.

The health route does not ask the database: a `200` says only that the process answers.

Read it together with [`API stopped sending data`](#api-stopped-sending-data):

| Active alerts          | Most likely cause                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Both                   | The API is down. The outside check arrives about 10 minutes earlier                                                      |
| Only the silence       | Only telemetry fails                                                                                                     |
| Only the outside check | The domain, the platform's proxy, an API that hangs at start or restarts in a loop, or the first 15 minutes of an outage |

## Retention

Grafana Cloud's free tier keeps logs, metrics and traces 14 days. That is within the 90-day erasure promise, which is a maximum. Revisit the tier when a problem cannot be investigated because its data is older than 14 days. Long-lived needs, such as audit or usage statistics, belong in application data, not in logs.

The `User roles changed` entries also last 14 days, so they are not an audit trail. The lasting record is the audit metadata on the user (`updatedAt`, `updatedBy`), which holds only the last change.

## Before dropping the `logs` collection

Migration `20261215230000-drop-logs-collection` drops it; this check ran before merging it (results in the [roadmap](../roadmap.md)). Keep it as the pattern for retiring a collection that an old process could recreate. Check in each environment:

1. Railway shows the commit of the release that removed the MongoDB log output on all four services.
2. In `logs`, the newest `timestamp` is older than that release's deploy:

   ```js
   db.logs.find().sort({ timestamp: -1 }).limit(1);
   ```

Record the result and the date in the [roadmap](../roadmap.md). An older worker still running would recreate the collection through its old log output.
