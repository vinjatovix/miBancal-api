# miBancal-api [![Version](https://img.shields.io/static/v1?label=Version&message=v2.4.0&color=blue)](https://semver.org) <!-- x-release-please-version -->

REST API behind [miBancal](https://www.mibancal.app), an app to plan and run a vegetable garden: beds and their crops, a plant catalog with companion relations, a seed bank, reminders, and pest and disease risk alerts driven by each site's weather.

## Quality report

[Sonarcloud](https://sonarcloud.io/project/overview?id=vinjatovix_agro-back)

[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=vinjatovix_agro-back&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=vinjatovix_agro-back)

[![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=vinjatovix_agro-back&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=vinjatovix_agro-back)

[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=vinjatovix_agro-back&metric=coverage)](https://sonarcloud.io/summary/new_code?id=vinjatovix_agro-back)

## Architecture TL;DR

- Express (layered architecture)
- Domain-driven design (light, bounded contexts: Agro, Auth, PersonalData, Weather)
- Awilix DI container per request scope
- OpenAPI-driven contract validation, request schemas with Zod
- MongoDB persistence layer (native driver, `migrate-mongo` migrations)
- Transactional outbox + Kafka event bus, with an outbox worker and a consumer worker
- Weather worker (ERA5 history backfill and climatology)
- Daily encrypted backup of the database, with recovery commands
- OpenTelemetry logs, metrics and traces exported to Grafana
- Resilient cache (Redis with in-memory fallback; optional, degrades gracefully)
- Vitest + Cucumber testing pyramid (unit / feature / contract)

## Installation

### Prerequisites

- Node.js version = 24.x (>= 24.22.1)
- npm version >= 10.1.0

The Node.js version is pinned in `.tool-versions` for [asdf](https://asdf-vm.com/) and in `.nvmrc` for [nvm](https://github.com/nvm-sh/nvm) or [fnm](https://github.com/Schniz/fnm) (`nvm use`). CI reads `.nvmrc`.

- Clone the repository:

```bash
git clone https://github.com/vinjatovix/miBancal-api.git
cd miBancal-api
```

- Install dependencies:

```bash
npm install
```

### Usage

Copy `.env_example` to `.env` and fill in the variables.

#### Run in dev mode

You can start the entire development environment (Docker infrastructure + all Node services) with a single command:

```bash
npm run dev:all
```

This command:

1. Executes `npm run docker:infra` in the background and waits until all containers (MongoDB, Kafka, Redis, Kafbat UI, Grafana LGTM) are healthy and ready.
2. Automatically launches all four services concurrently in the same terminal with distinct colored prefixes:
   - **Consumer Worker** (`consumer:dev`)
   - **Outbox Worker** (`worker:dev`)
   - **Weather Worker** (`weather:dev`)
   - **HTTP API** (`dev`)

Pressing `Ctrl + C` gracefully terminates all four processes at once.

If your Docker infrastructure is already up and running and you only want to start the four Node services:

```bash
npm run dev:services
```

Or you can run each process independently in separate terminals:

```bash
npm run dev           # HTTP API
npm run worker:dev    # Outbox Worker (tails outbox collection change stream)
npm run consumer:dev  # Consumer Worker (Kafka consumer)
npm run weather:dev   # Weather Worker, long-running mode for local development (ERA5 history backfill and climatology, every 6 h; only one weather execution at a time per database)
npm run weather:once  # One weather run (backfill, then climatology) that ends and returns the terminal
```

The deployed weather worker is a Railway cron service that runs `npm run start:weather:once` (the built one-shot run) every 6 h. See [the runbook](docs/runbooks/weather-worker-one-shot.md).

The production database is copied every day, encrypted, to another provider. How to set it up, check a copy and recover from a loss: [backup and recovery runbook](docs/runbooks/database-backup-and-recovery.md).

#### Run the build

Build and run the compiled API from `dist/`, to catch problems the dev server (`tsx`) hides, such as a missing asset or a path that only breaks once compiled. It still reads your `.env`:

```bash
npm run start:local
```

#### Architecture of workers (event bus & consumers)

The HTTP API, the **outbox worker**, the **consumer worker** and the **weather worker** are separate processes that share the same codebase:

- The **API**, inside each write transaction, stages domain events into the `outbox` collection.
- The **outbox worker** tails that collection (via MongoDB change streams) and publishes staged events to Kafka downstream.
- The **consumer worker** subscribes to Kafka topics (e.g. `agro.domain.events`) and processes incoming events.
- The **weather worker** does not use the event bus: it backfills ERA5 history and computes climatology on a schedule (see [`docs/runbooks/weather-worker-one-shot.md`](docs/runbooks/weather-worker-one-shot.md)).

See [`docs/spec/modules/event-bus.md`](docs/spec/modules/event-bus.md) for the full design.

The local Mongo from `npm run docker:infra` runs as replica set `rs0` (required for change streams), so no extra manual setup is needed.

### Setup Local Infrastructure

- Starts local development infrastructure (MongoDB, Kafka broker, Redis, Kafbat Web UI and a Grafana LGTM stack):

```bash
npm run docker:infra
```

- Stop and tear down infrastructure:

```bash
npm run docker:infra:down
```

- Provision the local Mongo with a copy of a cloud environment. It dumps the remote database, then replaces the local one with it:

```bash
npm run restoreDB <ENV> <database> <user> <password>   # ENV: DES, PRE, PREINT or PRO
```

`DES` takes the server of the cluster from `DES_MONGO_HOST`, in the shell or in `.env`.

> Use the development environment (`DES`). Any other environment holds real users' personal data, which should not leave it: copy it only when a problem cannot be reproduced otherwise, and delete the local copy afterwards.

- Restore a dump taken earlier by `restoreDB`, without connecting to the cloud again:

```bash
npm run restoreDump <ENV>
```

### Local Kafka & Kafbat Web UI

`npm run docker:infra` launches a single-node Apache Kafka (KRaft) broker (`agro-api-kafka`, port `9092` on host, internal port `29092`) along with a Kafbat Web UI (`agro-api-kafka-ui`) accessible at:

```text
http://localhost:8080
```

Use the dashboard to inspect:

- **Topics**: View topic configurations and messages on `agro.domain.events`.
- **Partitions & Keys**: Inspect dynamic partition keys (e.g. `plantInstanceId`, `bedId`, `aggregateId`) and message offsets.
- **Message Envelopes**: Inspect JSON payloads (`eventId`, `eventName`, `aggregateId`, `occurredAt`, `payload`).
- **Consumer Groups & Lag**: Monitor active consumer groups, partition assignments, and committed offset lag.

#### Port Override (`KAFKA_UI_PORT`)

To run Kafbat UI on a custom host port (e.g. `8085` if port `8080` is in use), set `KAFKA_UI_PORT`:

```bash
KAFKA_UI_PORT=8085 npm run docker:infra
```

### Local observability (Grafana)

`npm run docker:infra` also starts `agro-api-lgtm` (Grafana, Loki, Prometheus and Tempo). The `.env_example` already points `OTEL_EXPORTER_OTLP_ENDPOINT` at it, so every process exports its logs, metrics and traces once you restart it.

- Grafana: `http://localhost:3030` (`LGTM_GRAFANA_PORT` to change it)
- OTLP/HTTP receiver: `http://localhost:4318` (`LGTM_OTLP_HTTP_PORT` to change it)

See the runbooks in [`docs/runbooks`](docs/runbooks) ([logs](docs/runbooks/local-observability-logs.md), [metrics](docs/runbooks/local-observability-metrics.md), [traces](docs/runbooks/local-observability-traces.md)). Tests never export.

### Cache (Redis, optional)

The read-only reference catalogs (plants, families, anomalies, garden inputs) are
served through a resilient cache. **Redis is optional**: with an empty `REDIS_URL`
the app caches in process memory, so dev and tests need no Redis and never fail
when it is absent.

`npm run docker:infra` also starts a local Redis (`agro-api-redis`, port `6379`).
To make the app use it, set in your `.env`:

```bash
REDIS_URL=redis://localhost:6379
```

Then `npm run dev`. Leave `REDIS_URL` empty (or unset) to stay in memory-only mode.
Keep it empty in `.env.test` — the test suite must run without Redis.

Inspect and exercise it:

```bash
docker exec agro-api-redis redis-cli KEYS 'agro:v1:*'   # cached catalog keys
docker stop agro-api-redis                              # degrade: API keeps serving (memory/DB), one warn logged
docker start agro-api-redis                             # recovers automatically, one info logged
```

---

### Testing Strategy

> `npm run docker:infra` must be running for `test:unit` (its `db` group), `test:unit:db` and `test:features`: they use the local MongoDB. Only `test:unit:nodb` runs without Docker.

- Unit tests → domain logic (pure)
- Feature tests → HTTP API (controllers + flow)
- Contract tests → OpenAPI schema validation

- Acceptance tests

```bash
npm run test:features
```

- Unit tests

```bash
npm run test:unit        # both groups in parallel, with coverage
npm run test:unit:nodb   # tests that need no database (Mongo can be stopped)
npm run test:unit:db     # *.db.test.ts files, against the Docker MongoDB
npm run test:unit:leaks  # slow diagnostic: shows where a leaked timer/socket was opened
```

> A test file opens a real Mongo connection if and only if it is named `*.db.test.ts`. A file that leaves timers, sockets or servers open fails with a pointer to `npm run test:unit:leaks`. Application logs are silent in tests and log files are never written; run any test command with `TEST_LOGS=1` to print them.

> Repository tests run against the Docker MongoDB. Vitest workers run in parallel and each one gets its own database (`test-1`, `test-2`…, see `tests/shared/infrastructure/persistence/mongo/testDBConfig.ts`); `docker/mongo/mongo-init.js` lets the test user write to `test-1`…`test-16`. A container created before this rule needs the grant once:
>
> ```bash
> docker exec agro-api-mongo mongosh -u root -p rootPassword --quiet --eval 'db.getSiblingDB("test").grantRolesToUser("localUser", Array.from({length:16},(_,i)=>({role:"readWrite",db:"test-"+(i+1)})))'
> ```

- Full tests routines

```bash
npm run test
```

### Quality checks

```bash
npm run check        # lint, typecheck, DI wiring and formatting, without tests
npm run check:quiet  # every closing check, tests included, with short output
npm run full-check   # format, lint, typecheck, build, circular dependencies and every test: run it before opening a PR
```

Git hooks (husky) run part of this for you:

- **pre-commit**: ESLint and Prettier on the staged files, and the DI wiring check
- **commit-msg**: [Conventional Commits](https://www.conventionalcommits.org) (commitlint)
- **pre-push**: circular dependencies, lint and every test

## API documentation

- Swagger UI: `/docs` (served from `src/apps/agroApi/openapi/openapi.yaml`, the contract every response is tested against)
- Health check: `GET /api/v1/health`

## Deployment

The API and the three workers run as separate services on [Railway](https://railway.com), in a `dev` and a `prod` environment, all built from this repository.

| Service         | Start script                 | Runs                        |
| --------------- | ---------------------------- | --------------------------- |
| API             | `npm start`                  | Always                      |
| Outbox worker   | `npm run start:worker`       | Always, exactly one replica |
| Consumer worker | `npm run start:consumer`     | Always                      |
| Weather worker  | `npm run start:weather:once` | Cron, every 6 h             |
| Database backup | `npm run start:backup:once`  | Cron, daily                 |

- Railway must run the `node --import …` command behind each script, not `npm`, so `SIGTERM` reaches the process and the last telemetry is flushed. The exact commands are in the [production observability runbook](docs/runbooks/production-observability.md#start-commands).
- The API applies pending MongoDB migrations when it starts; there is no separate migration step.
- Releases are cut by [release-please](https://github.com/googleapis/release-please) from `develop` (version, `CHANGELOG.md` and the badge above) and land on `main`.

### Observability in production

`dev` and `prod` send logs, metrics and traces over OTLP to Grafana Cloud. The label `deployment_environment_name` tells them apart, and the alert rules only fire for `prod`. No process writes log files or stores logs in MongoDB.

The dashboards and alert rules live in `docker/grafana/`: the local stack loads them on start, and Grafana Cloud receives them through the upload script:

```bash
GRAFANA_CLOUD_URL=https://<stack>.grafana.net \
GRAFANA_CLOUD_TOKEN=<service account token> \
npm run grafana:upload
```

- The token is a service account token with dashboard and alerting write scopes. Keep it in your shell, never in a file of the repository.
- A second run changes nothing. A change made in the Grafana UI is lost at the next upload: copy it into `docker/grafana/` first.

Variables, alert rules, retention and how to read the `telemetry` console lines: [production observability runbook](docs/runbooks/production-observability.md).

## Documentation

- [`ARCHITECTURE.md`](ARCHITECTURE.md): layers and boundaries
- [`CODING-CONVENTIONS.md`](CODING-CONVENTIONS.md): code and test conventions
- [`docs/spec/modules`](docs/spec/modules): one spec per module (event bus, weather, reminders…)
- [`docs/adr`](docs/adr): architecture decisions
- [`docs/runbooks`](docs/runbooks): operational runbooks
- [`docs/roadmap.md`](docs/roadmap.md): roadmap

## Contributing

Feel free to contribute to this project but keep in mind the guidelines in [CONTRIBUTING.md](CONTRIBUTING.md)

Open an issue or create a [pull request](https://github.com/vinjatovix/miBancal-api/pulls).

### Bugs and Issues

Please report [bugs](https://github.com/vinjatovix/miBancal-api/issues/new?assignees=&labels=&projects=&template=bug_report.md&title=), [issues](https://github.com/vinjatovix/miBancal-api/issues/new?assignees=&labels=&projects=&template=feature_request.md&title=) or [Report a vulnerability](https://github.com/vinjatovix/miBancal-api/security/advisories/new) at GitHub [Issues](https://github.com/vinjatovix/miBancal-api/issues).

## License

This project is licensed under the MIT License.

See [LICENSE](LICENSE) for details.

## Changelog

[CHANGELOG.md](CHANGELOG.md), also published as [GitHub releases](https://github.com/vinjatovix/miBancal-api/releases).

## Repository

<https://github.com/vinjatovix/miBancal-api>

### Author

[Vinjatovix](https://github.com/vinjatovix)
