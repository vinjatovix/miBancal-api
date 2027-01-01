# Runbook: local logs in Grafana

Every process (API, outbox worker, consumer worker and weather worker, also its one-shot run) sends its Winston log entries over OTLP to a local Grafana stack, where Loki stores them and Grafana queries them (see [ADR 0006](../adr/0006-opentelemetry-and-grafana-observability.md)). Files in `logs/`, the `logs` collection in MongoDB and the console receive the same entries, masked the same way (see [What is masked](#what-is-masked)).

The same stack receives the metrics and traces of the API, the outbox worker and the consumer worker: see the [metrics runbook](local-observability-metrics.md) and the [traces runbook](local-observability-traces.md).

## Start the stack

```bash
npm run docker:infra
```

It starts `agro-api-lgtm` (image `grafana/otel-lgtm`) with Mongo, Kafka, Redis and Kafka UI, and waits until it is healthy.

| What               | Where                   | Change it with                         |
| ------------------ | ----------------------- | -------------------------------------- |
| Grafana            | `http://localhost:3030` | `LGTM_GRAFANA_PORT` (Compose variable) |
| OTLP/HTTP receiver | `http://localhost:4318` | `LGTM_OTLP_HTTP_PORT`                  |

Both ports listen on this machine only. Grafana lets anonymous visitors in as Admin; `admin`/`admin` also works. If the default ports are busy, set the variables before `docker:infra`, for example `LGTM_GRAFANA_PORT=3001 npm run docker:infra`. Changing the OTLP port changes `OTEL_EXPORTER_OTLP_ENDPOINT` with it.

Its data (Loki logs, Grafana settings and dashboard saves) lives in the `docker_agro_api_lgtm_data` volume, so it survives restarts, `--force-recreate` and `docker:infra:down`. Nothing expires it on its own. To start empty, remove the container and that volume only (`docker compose down -v` would also delete the Mongo and Redis volumes):

```bash
docker compose -f ./docker/docker-compose.yml rm -sf agro-api-lgtm
docker volume rm docker_agro_api_lgtm_data
npm run docker:infra
```

## Turn the export on and off

| Variable (in `.env`)                                         | Effect                                                            |
| ------------------------------------------------------------ | ----------------------------------------------------------------- |
| `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`          | On. Unset or empty: off, and the SDK is not even loaded.          |
| `OTEL_SDK_DISABLED=true`                                     | Off, even with an endpoint.                                       |
| `OTEL_RESOURCE_ATTRIBUTES=deployment.environment.name=local` | Optional: the code already tags every process `local` without it. |
| `OTEL_BLRP_MAX_QUEUE_SIZE` (default 2048)                    | Most entries waiting to be sent; once full, new ones are dropped. |

Tests (`NODE_ENV=test`) never export. Restart the processes after changing these variables: the npm scripts load each process's `instrumentation.ts` with `--import` before the entry point.

When the stack is down, each process prints **one** JSON line `{"level":"warn","service":"telemetry","message":"Log export to the OTLP endpoint is failing",…}` to the console and keeps running; when the stack comes back it prints one `…has recovered` line and the new entries arrive without a restart. On a normal stop, every process waits at most 5 seconds to send what is still queued. A process started without its `--import …instrumentation.ts` prints one `telemetry` error line and exports nothing; the npm scripts always load it.

No process writes a `logs/` directory or the MongoDB `logs` collection any more: the console and Loki are the only outputs.

## What Loki indexes

Only two **labels**:

| Label                         | Values                                                                              |
| ----------------------------- | ----------------------------------------------------------------------------------- |
| `service_name`                | `agro-api`, `outbox-worker`, `consumer-worker`, `weather-worker`, `database-backup` |
| `deployment_environment_name` | only when `OTEL_RESOURCE_ATTRIBUTES` sets it (`local`)                              |

Everything else is **structured metadata**: filter it after the selector (`{…} | field="value"`), never inside the braces. Dots in OTLP names become underscores.

| Field in Loki                                                 | What it holds                                                                                                                                                                                                |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `detected_level`                                              | `debug`, `info`, `warn` or `error` (`severity_text` holds the same value)                                                                                                                                    |
| `component`                                                   | the logger's name (`agroAPI`, `outboxWorker`, a controller…)                                                                                                                                                 |
| `exception_type`, `exception_message`, `exception_stacktrace` | the error logged with a `warn` or `error` entry                                                                                                                                                              |
| any meta key                                                  | the extra fields the code passed, nested maps flattened with `_`                                                                                                                                             |
| `http_request_method`                                         | request logs: `GET`, `POST`…                                                                                                                                                                                 |
| `http_route`                                                  | request logs: route template (`/api/v1/beds/:id`), or `unmatched` with no route                                                                                                                              |
| `http_response_status_code`                                   | request logs: status sent                                                                                                                                                                                    |
| `http_server_request_duration_ms`                             | request logs: duration in milliseconds, two decimals                                                                                                                                                         |
| `request_id`                                                  | request logs: the `x-request-id` header; absent when the request did not send it                                                                                                                             |
| `http_request_aborted`                                        | request logs: `true` when the client cut the request before the response ended                                                                                                                               |
| `url_path`, `client_address`                                  | request logs, authentication rejections, unexpected API errors and rate limit entries: path without query, client address                                                                                    |
| `user_agent_original`, `origin`, `referer`                    | request logs: the headers when the request sent them; `referer` without its query. Rate limit entries carry `user_agent_original` too                                                                        |
| `cloudflare_worker`                                           | request logs and rate limit entries: the `CF-Worker` header, the zone whose Worker sent the request; forgeable off Cloudflare                                                                                |
| `userId`                                                      | authentication logs: the account signed in, registered or changed; on rate limit entries, only those of the `user` limiter for a signed-in client                                                            |
| `actorUserId`, `targetUserId`                                 | role change entries (`User roles changed`): the account that made the change and the one whose roles changed. `userId` does not find these entries                                                           |
| `rolesAdded`, `rolesRemoved`                                  | role change entries: the roles that really changed, each list stored as JSON text (`["admin"]`, or `[]` when empty)                                                                                          |
| `agro_rate_limiter`                                           | rate limit entries (`Rate limit reached`): the limiter that refused, `global`, `authentication`, `registration`, `forgotPassword`, `user` or `unknownPath`                                                   |
| `reason`                                                      | authentication rejections: `missing_bearer`, `invalid_bearer`, `invalid_token`, `token_without_session`, `session_not_found`, `session_expired`, `session_closed`, `account_not_found`, `insufficient_role`… |
| `cause`                                                       | `Sessions closed` entries, with `userId`: `signOutAll`, `passwordChange`, `passwordReset` or `deletionRequest`. A sign-out of one device writes `Signed out`, with `userId` alone                            |
| `host_*`, `process_*`                                         | machine and process that wrote the entry                                                                                                                                                                     |

No field holds the query string. The message text is fixed; the path is in `url_path` (as the client asked for it: `/api/v1/plants/tomato`, not the template).

## What is masked

Every output (console and Loki) is masked before it is written; spans follow the same rules.

- A field whose name holds `password`, `token`, `authorization`, `cookie`, `secret`, `apikey`, `email`, `latitude`, `longitude`, `position`, `coordinates` or `username` shows `[REDACTED]`. `resumeToken` and `emailValidated` stay.
- Emails, JWTs and `…token=` query or fragment values inside any text show `[REDACTED]`.
- `client_address` is the full IP address; `cell` has 5 characters, so search `| cell="u33dc"`.
- Only the development console shows a simulated email in full, so copy activation and reset links from there.

## Queries

Run them in Grafana → Explore → Loki. The dashboard queries use `$__auto`, Grafana's automatic range; in Explore replace it with a range such as `[5m]`.

### Dashboard "Agro · Logs"

Grafana → Dashboards → **Agro · Logs**, loaded from the repo on start. **Logs** picks the Loki datasource (default `loki`) and **Environment** one environment at a time (default `local`); every query filters `deployment_environment_name="$environment"`, so the same file serves the Grafana Cloud stack with `dev` or `prod`. Three more controls filter it: **Service** and **Level** (several values, or All) and **Search**, a text that a log line must contain, without regard to case. Service filters the Errors and Warnings counters, the Search row and the two Services charts; Level and Search filter only the Search row. The API panels always show `agro-api`.

| Row      | Panels                                                                                                                                                                                                                                                                                                                                                                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (top)    | counters for the selected time range: requests, 5xx, 4xx, p95 latency, errors, warnings                                                                                                                                                                                                                                                                                                            |
| Search   | entries per level over time, and the entries themselves; expand one to see its fields                                                                                                                                                                                                                                                                                                              |
| API      | requests per status code, the 10 route templates with the highest p95, the 10 busiest routes, failed requests (status 400 or more) with their client, and requests over the 100 ms read latency budget                                                                                                                                                                                             |
| Security | scanning (unmatched paths answered `404`) over time, `401` and `403` on real routes by client and route (sign-in routes included), rate limits reached by limiter, the 10 clients with most failed requests, the 10 clients with most successful requests, requests from self-declared bots, catalog detail reads by client, role changes, registrations, password reset requests, and emails sent |
| Services | entries per service, warnings and errors per service, events the consumer worker dead-lettered (`event="domain-event.dead-lettered"`), and the warnings and errors of the three workers                                                                                                                                                                                                            |

Request panels keep only request logs with `| http_response_status_code!=""` (authentication rejections and unexpected errors also carry `http_route`). The message of a request log is fixed, so the request lists and the dashboard search add method, path, status, duration, request id, client address, user agent and Cloudflare Worker zone (`cf-worker=`, only when the request came from a Worker) to the line with `line_format`. A Cloudflare address in **Clients with most failed requests** (Security row) next to a Worker zone is traffic sent from a Cloudflare Worker; report the zone to Cloudflare. The queries are in `docker/grafana/dashboards/agro-logs.json`, and each is a LogQL query you can paste into Explore.

#### Security row

In the tables, a click on a client address opens the Search row with the `agro-api` entries that contain that address.

Each panel below gives its query and what to do with a finding. Where the action is to block a client, it depends on the Cloudflare proxy, which is off for good (decided 2026-12-27):

- **Proxy on**: block the client at Cloudflare's edge with a WAF custom rule or an IP access rule on its address.
- **Proxy off**: no edge block applies. The rate limiters stay the protection.
- **`cloudflare_worker` set**: the request came from a Cloudflare Worker. Report the Worker zone through Cloudflare's abuse form. Never block on it: anyone who reaches the origin directly can forge the header.

**Scanning (unmatched paths, 404)**

```logql
sum(count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_route="unmatched" | http_response_status_code=404 [$__auto]))
```

Background noise from scanners of the whole internet, with no alert. Each sweep leaves about 10 entries for each window, because the API then refuses the address without a request log. The whole volume is in the request metric, with the route `unmatched`. Act only on a sudden change of the baseline: then find the clients in **Clients with most failed requests**.

**Probing of real routes (401, 403)**

```logql
topk(20, sum by (client_address, http_route) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_route!="unmatched" | http_response_status_code=~"401|403" [$__range])))
```

A client that fails many times on real routes probes them on purpose. Block it as above. When the alert **Failed sign-ins above 50 in 15 minutes** fires, narrow the query to sign-in to see the addresses behind it:

```logql
topk(20, sum by (client_address, http_route) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_route=~"/api/v1/auth/(login|google|github)" | http_response_status_code=401 [$__range])))
```

Many addresses with a few failures each is credential stuffing spread under the per-address limiter. Block the addresses or their range at the edge if the proxy is on.

**Rate limits reached**

```logql
sum by (agro_rate_limiter) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} |= "Rate limit reached" | agro_rate_limiter!="" [$__auto]))
```

Each limiter writes 1 entry per client and window in each replica, at the first refusal; the refusals that follow in the same window write nothing. A `global` or `unknownPath` refusal leaves no request log, so this entry is its only trace with an address. `unknownPath` is an address that asked for 10 paths that the API does not serve. With IPv6 every limiter keys an anonymous client by its /56 range, and the entry names the first refused address of that range. To see the clients, drop the `sum by` and read `client_address`, `url_path` and `user_agent_original` of each entry. A client that comes back window after window is worth a block.

**Clients with most failed requests**

```logql
topk(10, sum by (client_address, cloudflare_worker) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_response_status_code >= 400 | client_address!="" [$__range])))
```

It ranks every failed request, so it overlaps the three panels above on purpose. Block the top clients as above, or report their Worker zone.

**Clients with most successful requests**

```logql
topk(10, sum by (client_address, user_agent_original) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_response_status_code >= 200 and http_response_status_code < 300 [$__range])))
```

Clients that read heavily without errors (crawlers, scrapers, automated sync). Shows both IP address and User-Agent to distinguish legitimate high-volume users from search crawlers or scraping scripts.

**Requests from self-declared bots**

```logql
sum by (user_agent_original) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | user_agent_original =~ "(?i).*(bot|crawler|spider).*" [$__auto]))
```

Tracks volume over time of all requests declaring a bot/crawler user agent (e.g. Googlebot, Bingbot, ExaSearchBot). Search engine crawlers can be guided with `robots.txt` in the frontend; non-compliant crawlers or unauthorized commercial scrapers can be blocked at the Cloudflare edge.

**Catalog detail reads by client**

```logql
topk(20, sum by (client_address) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_response_status_code = 200 | http_route =~ "/api/v1/(plants|families|anomalies|garden-inputs)/:id" [$__range])))
```

The clients reading public catalog detail sheets (`/plants/:id`, `/families/:id`, `/anomalies/:id`, `/garden-inputs/:id`). Highlights concentrated scraping of curated catalog entities.

**Role changes**

```logql
sum by (rolesAdded, rolesRemoved) (count_over_time({deployment_environment_name="$environment", service_name="agro-api"} |= "User roles changed" | rolesAdded!="" [$__auto]))
```

One entry per stored change of roles, with the roles added and removed. Changes are rare, so check each one that nobody expected. A grant of `admin` also fires an alert: follow [its steps](production-observability.md#administrator-role-granted). To see who changed whose roles, list the entries and read `actorUserId`, `targetUserId` and `trace_id`:

```logql
{deployment_environment_name="$environment", service_name="agro-api"} |= "User roles changed" | rolesAdded!=""
```

**Registrations**

```logql
sum(count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_request_method="POST" | http_route="/api/v1/auth/register" | http_response_status_code=202 or http_request_aborted="true" [$__auto]))
```

Accepted registrations with email and password, and those whose client cut the connection before the answer. First sign-ins with Google or GitHub do not count. An alert fires above 20 in 15 minutes over all clients: follow [its steps](production-observability.md#registrations-above-20-in-15-minutes).

**Password reset requests**

```logql
sum(count_over_time({deployment_environment_name="$environment", service_name="agro-api"} | http_request_method="POST" | http_route="/api/v1/auth/password/forgot" | http_response_status_code=202 or http_request_aborted="true" [$__auto]))
```

Accepted requests, whether or not the email has an account, and those whose client cut the connection before the answer. An alert fires above 20 in 15 minutes over all clients: follow [its steps](production-observability.md#password-reset-requests-above-20-in-15-minutes).

**Emails sent**

```logql
sum(count_over_time({deployment_environment_name="$environment", service_name="agro-api"} |= "Email sent" [$__auto]))
```

Emails of every kind that the provider accepted. Simulated local emails do not count. An alert fires above 50 in 24 hours: follow [its steps](production-observability.md#emails-sent-above-50-in-24-hours).

The legend shows the total. It can be higher than the count of the alert, because the first bar can hold emails from just before the selected range. For the exact number, run this instant query in Explore, with the environment in place of `$environment`:

```logql
sum(count_over_time({deployment_environment_name="$environment", service_name="agro-api"} |= "Email sent" [24h]))
```

#### Mass catalog scraping above 150 pages in 1 hour

When alert rule `agro-mass-catalog-scraping` fires, a single client address has read more than 150 distinct catalog detail paths in one hour.

**Query**:

```logql
count by (client_address) (
  sum by (client_address, url_path) (
    count_over_time({deployment_environment_name="local", service_name="agro-api"} | http_response_status_code = 200 | http_route =~ "/api/v1/(plants|families|anomalies|garden-inputs)/:id" [1h])
  )
) > 150
```

**Triage and Action**:

1. Check the client's user agent in **Clients with most successful requests** or in Explore:
   ```logql
   {deployment_environment_name="$environment", service_name="agro-api"} | client_address="<client_address>" | http_route=~"/api/v1/(plants|families|anomalies|garden-inputs)/:id"
   ```
2. If it is a known, reputable search crawler (e.g. ExaSearchBot, Googlebot) indexing public content, leave it alone or update `robots.txt` in the frontend repository (`agro-front`) to adjust crawl rules or exclude paths.
3. If it is an unknown crawler, an automated scraper, or commercial data harvesting violating CC BY-NC 4.0, block the IP address at Cloudflare's edge with an IP Access Rule or WAF custom rule when the proxy is active.

### Search in Logs Drilldown

Grafana → **Drilldown** → **Logs** lists one tile per service. **Show logs** on a tile opens it with these tools:

- **Search in log lines** (above the logs): keeps the lines that contain the text. The buttons next to it switch case sensitivity and regular expressions, and the filter can be kept to add more, including exclusions.
- **Fields** tab: one entry per field (`http_route`, `http_response_status_code`, `component`, `exception_message`…) with its values; **Include** or **Exclude** on a value adds it to the filters.
- **Log levels** selector: only lists the levels that appear in the time range.
- Expanding a line shows its fields; the filter icons next to each field add it to the filters.

The filters are kept in the URL, so a search can be bookmarked or shared. **Open in Explore** shows the LogQL query they build.

### Everyday questions

Messages are fixed text and the data goes in fields, so filter by field rather than by text: `| cell="u33dc"`, `| userId="…"`, `| eventId="…"`.

Every authentication rejection, with its reason:

```logql
{service_name="agro-api"} |= "Authentication rejected" | reason!=""
```

Unexpected API errors with the request that caused them:

```logql
{service_name="agro-api"} | detected_level="error" | url_path!=""
```

Every error of one process, with its `exception_*` fields:

```logql
{service_name="consumer-worker"} | detected_level="error"
```

Every request log of one route template, whatever the id in the URL:

```logql
{service_name="agro-api"} | http_route="/api/v1/beds/:id"
```

The request log of one request id sent by the client or the proxy:

```logql
{service_name="agro-api"} | request_id="<x-request-id value>"
```

Requests slower than the read latency budget (100 ms):

```logql
{service_name="agro-api"} | http_server_request_duration_ms > 100
```

Number of 5xx responses per route template in the last hour:

```logql
sum by (http_route) (count_over_time({service_name="agro-api"} | http_response_status_code >= 500 [1h]))
```

Clients behind the most failed requests in the last day, with the Worker zone when a Cloudflare Worker sent them:

```logql
topk(10, sum by (client_address, cloudflare_worker) (count_over_time({service_name="agro-api"} | http_response_status_code >= 400 [1d])))
```

Requests the client cut before the response ended (logged as `warn`):

```logql
{service_name="agro-api"} | http_request_aborted="true"
```

If a future image stops filling `detected_level`, use `severity_text` instead in every query and in the dashboard.

## Keep a dashboard change

The dashboard file is the source of truth. A change saved only in the UI is kept in the volume until the file changes or the volume is removed, and nobody else gets it.

1. Edit the dashboard in Grafana until it shows what you want.
2. Dashboard → **Export** → **Export as JSON**, with "Export the dashboard to use in another instance" **off**.
3. In the JSON, keep `"uid": "agro-logs"` and keep every panel's datasource as `${datasource}` (the dashboard variable), not a concrete datasource uid.
4. Overwrite `docker/grafana/dashboards/agro-logs.json` with it.
   Grafana does not watch the file: to load a change without restarting, run `curl -u admin:admin -X POST http://localhost:3030/api/admin/provisioning/dashboards/reload`.
5. Check it from an empty stack, removing the container and its volume as in [Start the stack](#start-the-stack).
