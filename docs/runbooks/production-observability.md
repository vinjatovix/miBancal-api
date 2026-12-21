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
- Leave `OTEL_SERVICE_NAME` unset: each process names itself (`agro-api`, `outbox-worker`, `consumer-worker`, `weather-worker`), and the dashboards and rules filter by those names.
- Change the sampler only once the weekly volume passes half of a free-tier limit (50 GB of logs, 50 GB of traces, 10k active series).
- Railway sets `RAILWAY_REPLICA_ID` itself. The metrics carry it as `service.instance.id`, so two replicas write distinct series. Logs and traces do not carry it.

## Start commands

Each service runs plain `node`, never `npm`, so `SIGTERM` reaches the process and the last telemetry is flushed. The `--import` loads the instrumentation before the application.

| Service               | Start command                                                                                             |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| API                   | `node --import ./dist/src/apps/agroApi/instrumentation.js ./dist/src/index.js`                            |
| Outbox worker         | `node --import ./dist/src/apps/outboxWorker/instrumentation.js ./dist/src/apps/outboxWorker/index.js`     |
| Consumer worker       | `node --import ./dist/src/apps/consumerWorker/instrumentation.js ./dist/src/apps/consumerWorker/index.js` |
| Weather worker (cron) | `node --import ./dist/src/apps/weatherWorker/instrumentation.js ./dist/src/apps/weatherWorker/runOnce.js` |

The commands live in each service's settings in Railway. Compare them with this table after creating or changing a service.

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

- The script reads `GRAFANA_CLOUD_URL` (`https://<stack>.grafana.net`) and `GRAFANA_CLOUD_TOKEN` from your local `.env`, which git ignores (see `.env_example`). A value exported in the shell wins over the file, so `GRAFANA_CLOUD_TOKEN=glsa_… npm run grafana:upload` still works for a one-off token.
- The token is a service-account token with dashboard and alerting write scopes. Keep it in `.env` or in your shell, never in a file git tracks.
- The script renders the rules for `prod` with the Cloud datasources (`grafanacloud-prom`, `grafanacloud-logs`), finds or creates the folder `Agro`, uploads both dashboards and every rule group, and prints one line per item.
- It stops before any request when a variable or a placeholder is missing, and at the first refused request, naming the item and the HTTP status.
- A second run changes nothing.
- Before the first upload, confirm the datasource UIDs with `GET /api/datasources`. A wrong UID uploads rules that fail to evaluate.
- Rules uploaded this way stay editable in the UI. A change made there is lost at the next upload: copy it into `docker/grafana/` first.

The dashboards have an **Environment** selector (one environment at a time) and one selector per datasource.

## Alert rules

All nine rules filter `deployment_environment_name="prod"` in Grafana Cloud, so `dev` never fires them. They notify through the contact point described in [Alert notifications](#alert-notifications).

| Rule                                            | Fires when                                                                                    | Covers                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outbox events waiting over 5 minutes            | The oldest pending outbox event waited more than 300 s, for 30 s                              | The outbox worker: stopped, stuck, or Kafka refusing its producer. It is the only rule for the outbox worker's Kafka side.                                                                                                                                                                                |
| Domain event sent to the DLQ                    | At least one event reached the dead letter topic in the last 24 hours                         | The consumer worker's failed events.                                                                                                                                                                                                                                                                      |
| API 5xx responses above 5 %                     | More than 5 % of the requests in 5 minutes were 5xx, with at least 10 requests                | The API. The threshold is provisional: review it after the first week of prod traffic.                                                                                                                                                                                                                    |
| MongoDB unreachable                             | A process saw no MongoDB heartbeat for more than 60 s, for 2 minutes                          | The API, the outbox worker and the consumer worker while they run.                                                                                                                                                                                                                                        |
| Kafka unreachable                               | The consumer worker saw no Kafka group heartbeat for more than 60 s, for 2 minutes            | The consumer worker only. The outbox worker's producer has no idle heartbeat; the outbox lag rule covers it.                                                                                                                                                                                              |
| MongoDB connection failed at start              | A process logged `MongoDB connection failed after all attempts` in the last 5 minutes         | A process that exits at start because it cannot connect: its heartbeat age never reaches 60 s.                                                                                                                                                                                                            |
| Consumer group keeps rebalancing                | The consumer worker joined its consumer group more than 10 times in 15 minutes                | A consumer worker stuck rejoining its group, so barely consuming. The threshold is provisional: review it against real redeploys.                                                                                                                                                                         |
| Failed sign-ins above 50 in 15 minutes          | More than 50 `401` answers of local, Google and GitHub sign-in over all clients in 15 minutes | Credential stuffing spread over many addresses, each under the per-address limiter. Severity `warning`. `429` refusals and `400` on activation or reset do not count. The threshold is provisional: review it against real failed sign-ins.                                                               |
| Mass catalog scraping above 150 pages in 1 hour | One client reads more than 150 distinct catalog detail pages in one hour                      | Mass scraping or aggressive crawling of public catalog detail sheets (`/plants/:id`, `/families/:id`, `/anomalies/:id`, `/garden-inputs/:id`). Severity `warning`. Only distinct paths count, so page reloads stay below threshold. The threshold is provisional: review it against real catalog traffic. |

The heartbeat rules read the gauge `agro_dependency_heartbeat_age_seconds{agro_dependency="mongodb"|"kafka"}`: seconds since the last successful heartbeat, or since start before the first one. A stopped or scaled-down service sends no data, and the rules treat that as OK.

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

## Retention

Grafana Cloud's free tier keeps logs, metrics and traces 14 days. That is within the 90-day erasure promise, which is a maximum. Revisit the tier when a problem cannot be investigated because its data is older than 14 days. Long-lived needs, such as audit or usage statistics, belong in application data, not in logs.

## Before dropping the `logs` collection

Migration `20261215230000-drop-logs-collection` drops it; this check ran before merging it (results in the [roadmap](../roadmap.md)). Keep it as the pattern for retiring a collection that an old process could recreate. Check in each environment:

1. Railway shows the commit of the release that removed the MongoDB log output on all four services.
2. In `logs`, the newest `timestamp` is older than that release's deploy:

   ```js
   db.logs.find().sort({ timestamp: -1 }).limit(1);
   ```

Record the result and the date in the [roadmap](../roadmap.md). An older worker still running would recreate the collection through its old log output.
