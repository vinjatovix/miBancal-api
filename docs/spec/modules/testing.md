# MODULE: TESTING

version: 1.5.0
source-spec: v1.4.0
status: stable

---

## 1. PURPOSE

Defines testing strategy across all MiBancal layers.

Ensures correctness, regression safety, and architectural compliance.

---

## 2. TESTING LEVELS

### 2.1 Unit Tests

Scope:

- Domain Core
- Value Objects
- Pure functions
- Spatial logic (pure computation)
- Shared utilities (DTO + query parsing)

#### Added coverage

Unit tests now explicitly include:

- `listQuerySchema` (operators by field type, value decoding, hints, one operator per field, sort, pagination, no echoed values) and the per-resource listing requests (`listPlantsRequest`, `listFamiliesRequest`)
- request schemas per module (`controllers/<Module>/requestSchemas.test.ts`, Beds included)
- `PlantQueryMapper` (every declared operator, `$or` clauses combined under `$and`) and the plant sort keys in `MongoPlantRepository`
- the migrations runner configuration (`tests/migrations/migrationsConfig.test.ts`); migration scripts have no committed tests (see the persistence module)
- DTO helpers:
  - buildPatch (path-based patch construction)
  - deepMerge (immutable merge utility)
- `versionTags` (`ifMatchSchema` grammar table: lists, weak and never-emitted tags, `"a,b"`, empty elements, overflow, malformed; `setVersionETag`; `getExpectedVersions`) and `requireIfMatch` (`428`/`400` split)
- `ensureVersion` with version lists (an empty list never passes)
- use-case version checks (precedence `404 → 412 → 409`, no-op patches, call counts on the success path: 1 read + 1 `updateWithDiff`, no read after the write)
- in-memory audit metadata per mutation method: a real change sets `updatedAt`/`updatedBy` to the acting user and keeps `createdAt`/`createdBy`; a same-value call leaves the same `Metadata` instance; a failed call leaves metadata untouched; `syncVersion('written')` advances the version by one and `syncVersion('unchanged')` keeps it
- `Metadata.update` and `hasStateChanged` (including rejecting value objects, nested or inside arrays, and objects whose prototype has no `constructor`, instead of silently reporting no change)
- one timestamp per request: `UpdateBed` and `UpdatePlant` pass the same `at` to every mutation they call, and the returned aggregate carries it as `updatedAt`
- `Bed` does not mutate the plant list it was built from
- Auth writes: each `User` method (`register`, `activate`, `issueEmailToken`, `changePassword`, `linkProvider`) sets `updatedAt`/`updatedBy` to the given time and the account's username and keeps `createdAt`/`createdBy`; use-case tests check the `before`/`after` states passed to `AuthRepository.update` (`AuthRepositoryMock.lastUpdate`); `MongoAuthRepository.update` stores that metadata as received, keeps any other field stored under `metadata`, unsets removed fields and answers `stale` when a changed field no longer holds its `before` value

Use-case tests use the in-memory fake `BaseMongoCrudRepositoryMock`, which mirrors `updateWithDiff(current, updated)`: the write, or on an empty diff the no-op confirmation, only succeeds on an active entity at the expected version; a write stores `updated` exactly as received with the version bumped and never adds audit data; it returns `'written'` after a write and `'unchanged'` after a confirmed no-op; stale → `DomainStaleVersionException`, missing/inactive → `DomainNotFoundException` (on both paths). It checks a persisted snapshot of version/active state, so mutating a read instance (e.g. `markAsDeleted(user)`) does not change what is "stored" until it is written. `getStoredPrimitives(id)` lets tests compare the returned aggregate with what was stored.

Rules:

- no IO
- no persistence
- no API coupling

---

### 2.2 Integration Tests

Scope:

- Application use cases
- Persistence layer
- Repository behavior
- Patch system
- Query system translation layer

#### Added coverage

Integration tests MUST include:

- MongoQueryTranslator behavior (filter DSL → Mongo queries)
- repository query execution using QueryOptions
- interaction between parsed queries and persistence filtering

Rules:

- real infrastructure allowed (test DB or mocks)
- no HTTP layer dependency

---

### 2.3 E2E Tests

Scope:

- API endpoints
- full request → domain → persistence → response cycle
- Beds module flows

Rules:

- validate real system behavior
- must reflect API contract

---

### 2.4 Contract Tests

Scope:

- API contract validation against OpenAPI spec

Rules:

- response MUST match OpenAPI schema, including declared response headers (e.g. the required `ETag`) and `Content-Type`
- no drift between implementation and spec
- failures block deployment
- includes Beds endpoints validation
- includes query parameter validation where defined in OpenAPI
- `tests/apps/agroApi/openapi/sharedRefusals.test.ts` reads the contract and fails, naming the operation and the status, when an operation does not declare one of the four shared refusals (`400`, `413`, `415`, `429`) of [openapi.md §7](openapi.md#7-error-contract). A new operation is included without edits
- the real answer of each cause and of each rate limiter is compared with the contract once, in `bodyReadRefusals.integration.test.ts` and `rateLimiters.test.ts`. `contract/shared-refusals.feature` sends three refused bodies to every operation of the contract on the real server

---

### 2.5 ATDD / Cucumber Tests

Scope:

- feature-based system tests
- per-scenario World state, read-only per-run resources
- scenario-driven API behavior

Features:

- Given/When/Then DSL
- stateful execution via World
- reusable fixtures (seeders)

Rules:

- Call the API only in the `When` step under test. Build prior state (created, updated to a given version, soft-deleted, bed with plants…) in `Given` steps with seeders or DB helpers (e.g. `the bed is stored at version 1`, `the plant was last updated by another user`, `a soft-deleted plant exists`), never with setup `PATCH`/`DELETE` requests.
- A read-only check after the `When` step (e.g. `a GET user request to "..." should return the same body`) is allowed in `Then`: it builds no state.
- When asserting the acting user (e.g. audit data), read the username from the token the step actually sends (`usernameFor(world, role)`).
- A login step (`an authentication with body`) never replaces a role's token. Steps act as that user only through the explicit `logged-in` role (`a POST logged-in request to "..." with body`) or the `logged-in-token` route segment of a GET route. Account states (pending, expired, validated, Google-linked) are seeded straight into the database by `UserSeeder` (validated by default), and steps that read email use `settledMailbox()`, which first waits for the emails the API sends in the background.
- Scenarios run in random order on every run (`order: 'random'` in `cucumber.mjs`), and each run prints `Random order using seed: <n>`. To reproduce a failing order: `npm run test:features -- --order random:<n>`. To run only some features: `npm run test:features -- path/to/a.feature path/to/b.feature`.
- No module-level `let`/`var` under `step_definitions/`: a lint rule (`no-restricted-syntax`) rejects it. Per-scenario state goes on the World; per-run resources come from `suite()`.

Layout (`tests/apps/agroApi/features/step_definitions/`, loaded by the `*.steps.ts` glob in `cucumber.mjs`, the single loading config):

| File                                                    | Holds                                                                                                                            |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `lifecycle.steps.ts`                                    | World constructor, `BeforeAll` / `Before` / `AfterAll`, `{role}` and `{resource}` parameter types                                |
| `auth.steps.ts`                                         | login, logged-in user removal, auth token check                                                                                  |
| `sessions.steps.ts`                                     | named sessions of an account in each state, sign-outs, checks of the stored sessions and of the token of an answer               |
| `beds.steps.ts`, `families.steps.ts`, `plants.steps.ts` | setup (`Given`) and read steps of each bounded context                                                                           |
| `readRequests.steps.ts`                                 | generic `GET` request steps                                                                                                      |
| `writeRequests.steps.ts`                                | generic `POST` / `PATCH` / `DELETE` request steps                                                                                |
| `cors.steps.ts`                                         | origin `GET` and CORS preflight                                                                                                  |
| `responses.steps.ts`                                    | status, body, list, errors and read-back checks                                                                                  |
| `conditionalRequests.steps.ts`                          | `If-Match` / `If-None-Match`, concurrent requests, `ETag` checks                                                                 |
| `auditTrail.steps.ts`                                   | version / last-editor setup and audit assertions                                                                                 |
| `contract.steps.ts`                                     | `response matches OpenAPI contract`                                                                                              |
| `refusedBodies.steps.ts`                                | raw body to one operation, refused body to every operation of the contract, and their checks                                     |
| `utils/`                                                | helpers behind the `utils/index.ts` barrel (World, `suite()`, tokens, `prepareRequest`, DB helpers…); never loaded as step files |

Step files import helpers only from `utils/index.ts`, never from another step file. Request steps go through `prepareRequest(world, { method, route, role?, query?, body?, conditional? })`. `refusedBodies.steps.ts` is an exception: `prepareRequest` parses the body, and these steps send bodies that cannot be parsed or are compressed.

Added coverage:

- version preconditions on every protected write: `428` / `400` / `412` / `404` precedence, `ETag` on single-resource responses, CORS exposure, and concurrent writers with the same version (exactly one winner)
- in-memory audit metadata: a `PATCH` response equals a later `GET` (including `metadata` and `version`) with the acting user as `updatedBy`; a same-value `PATCH` keeps `ETag`, `version` and the stored document; a soft delete stores the deleting user with `updatedAt` equal to `deletedAt`
- Beds feature scenarios (CRUD flows)
- cross-entity ownership rules (user/bed isolation)
- query-driven filtering scenarios (list endpoints with filters, sorting, pagination)

---

### 2.6 Test Groups, Commands and Guards

Vitest runs two projects (`vitest.config.ts`); Cucumber is the third group.

| Group        | Files                                   | Needs database                                   |
| ------------ | --------------------------------------- | ------------------------------------------------ |
| `no-db`      | every `*.test.ts` except `*.db.test.ts` | never                                            |
| `db`         | `*.db.test.ts`                          | Docker Mongo, one database per worker (`test-N`) |
| `acceptance` | `*.feature`                             | Docker Mongo with every migration applied        |

A file opens a real Mongo connection if and only if it is named `*.db.test.ts`; the folder does not count. In `no-db`, `MongoClient.prototype.connect` fails at once with a message asking to rename the file (tests that `vi.mock('mongodb')` keep their fake). The `db` group pings Mongo once before any file and stops with one message when it is down.

`npm run lint` also checks the groups before anything runs: a `no-db` test cannot import values from `mongodb` (`import type` is fine) nor the database test context, and a `db` test cannot import `createAppContainer`. A no-db test that needs a real driver error builds it with `tests/shared/infrastructure/persistence/mongo/mongoDriverErrors.ts`; one that only needs a client or database to register uses `fakeMongoHandles.ts`. Cucumber support is not checked: it builds the application container on purpose.

| Command                   | Runs                               | Coverage |
| ------------------------- | ---------------------------------- | -------- |
| `npm test`                | `test:unit` then `test:features`   | yes      |
| `npm run test:unit`       | `no-db` + `db`, in parallel        | yes      |
| `npm run test:unit:nodb`  | `no-db` (Mongo can be stopped)     | no       |
| `npm run test:unit:db`    | `db`                               | no       |
| `npm run test:unit:watch` | watch mode, both groups            | no       |
| `npm run test:unit:leaks` | `--detectAsyncLeaks`, file by file | no       |
| `npm run test:features`   | Cucumber                           | no       |

The commands take a part of the path of the files to run (`npm run test:unit:db -- tests/Contexts/Auth`).

The CI runs `test:unit` in parts on several machines: `test:unit:part -- --shard=1/3` keeps the result and the coverage of one part, and `test:unit:merge` joins them into one report, equal to that of an undivided run.

`clearMocks` is off on purpose: some tests assert calls made while their modules load, before any test.

Leaks fail the run instead of being hidden (`--dangerouslyIgnoreUnhandledErrors` is never used):

- the first setup file (`tests/support/vitest/leakGuard.ts`) compares active resources per type (timers, sockets, servers…) at the start and end of each file; while some type is higher it re-checks for a fixed 10 s (`LEAK_GRACE_PERIOD_MS` in `leakGracePeriod.ts`), then fails that file naming the types and pointing to `npm run test:unit:leaks`;
- the watchdog of the main process (`leakWatchdog.ts`, a `globalSetup` whose teardown starts it) fails the run with the same pointer if the main process is still alive 10 s after it;
- both are off in watch mode.

Database tests build only what they use with `createDbTestContext` (`tests/shared/infrastructure/persistence/mongo/dbTestContext.ts`), never `createAppContainer`:

```ts
let context: DbTestContext;

beforeAll(async () => {
  context = await createDbTestContext({
    bedRepository: asClass(MongoBedRepository).singleton()
  });
});
beforeEach(async () => {
  await context.reset();
});
afterAll(async () => {
  await context.close();
});
```

It opens one connection per file, registers the production explicit registrations (`buildExplicitRegistrations` in `container.ts`) plus the given components in a `strict` Awilix container (repositories, query mappers and adapters singleton; use cases `.scoped()`, resolved through `container.createScope()`), and `reset()` empties every collection concurrently with `deleteMany` (indexes and validators stay; the acceptance `Before` hook uses the same reset).

Logs: under `NODE_ENV=test` the logger writes no files and its console is silent; `TEST_LOGS=1 <any test command>` prints the logs. `TEST_LOGS` must not go in `.env.test` (dotenv loads it with `override: true`). Tests that assert on logging inject `AppLogger` doubles built with `vi.fn()`.

Password hashing uses `BCRYPT_SALT_ROUNDS=4` in `.env.test` and the CI test job; development and production keep 12.

---

## 3. COVERAGE RULES

- minimum coverage: 80%
- coverage is produced by `vitest run --coverage` (`coverage/lcov.info`), which SonarCloud consumes
- enforced at CI level: the `Build` workflow runs the whole suite once per pull request and once per change of `develop`. Vitest and Cucumber run in parallel jobs, each one split in parts, and SonarCloud reads the joined coverage of those same Vitest parts. The `SonarQube` check waits for the quality gate and fails with it. Nothing runs after a merge to `main`
- the required check `build` passes only if the lint, the compilation, Vitest and Cucumber pass
- PRs failing coverage MUST be rejected

---

## 4. ASSERTION RULES

- NO dependency on exact error strings beyond those defined by the Zod validation contract.
- Use semantic matching and verify dot-notation path keys.
- **Exception, exact texts of the early refusals:** the tests of the refusals given while the body is read (`400`, `413`, `415`) and of the rate limiters (`429`) compare the whole answer with its fixed text. The fixed text is the requirement: any other text could repeat a received value or a message of a library. No other error message uses this exception.
- Avoid brittle snapshots unless stable contract (OpenAPI).
- Cucumber ATDD `.feature` tests assert against the Zod validation contract (error keys by path, `"Unknown field"`, project hints) and check that the submitted value is not echoed. The legacy `express-validator` error formats were retired in Iterations 10–14.
- Listing scenarios seed at least one matching and one non-matching resource in `Given`, so a filter cannot pass on an empty list (`the following plants exist:` table step, `the listed "<path>" should be …` assertions).
- PATCH responses MUST be treated as full aggregate snapshots (not partial fragments).
- **Spatial Validation Testing Impact:** When migrating spatial calculations to a non-blocking advisory model, tests that previously asserted hard exceptions on collisions or borders MUST be refactored to verify warning lists in the response payload. Exact $0\text{cm}$ geometric collisions (impossible overlays) are the only physical exception that continues to assert hard HTTP 400 errors.

Contract tests enforce full-response strict equality against OpenAPI. ATDD tests MAY use partial matching for readability.

Shared HTTP middlewares that no route uses yet (e.g. `validateRequest`) are proven with an integration test: a minimal `express()` app with the middleware, a sample route and the real `errorHandler` (mocked logger), called through `supertest`, with each error body checked by `assertResponseMatchesOpenApi` against a documented operation that uses the same shared response. No DB and no app container.

---

## 5. STATIC ANALYSIS: LOCAL ESLint vs SONARCLOUD

Code-smell and bug detection is shifted left into the local pass (`npm run lint`,
`check`, `full-check`) via `eslint-plugin-sonarjs`; SonarCloud stays authoritative
for everything that needs a full build, coverage report, or cross-file analysis.

- The lint reads `src/`, `tests/`, `scripts/` and the TypeScript files of the root.
- It also applies 56 rules of `eslint-plugin-unicorn` that SonarCloud has and SonarJS does not, and the 39 that SonarCloud takes from `typescript-eslint`, ESLint and the import plugin, with the options that SonarJS sets (`prefer-optional-chain` is `S6582`, `prefer-string-starts-ends-with` is `S6557`).
- The version of `eslint-plugin-unicorn` is pinned, because a new one can change what those rules report. Update it on purpose, in its own change.
- Six rules of that plugin are left out, with the reason of each one in `eslint.config.cjs`: this is a choice of rules agreed by the owner, not a suppression in `src/`. SonarCloud keeps watching five of them.

| Analysis category                  | Local ESLint (`npm run lint`)   | SonarCloud (`build_matrix.yml`) |
| ---------------------------------- | ------------------------------- | ------------------------------- |
| JS/TS code smells                  | Enforced (`error`)              | Audits merged branches          |
| JS/TS bug rules                    | Enforced (`error`)              | Audits merged branches          |
| Cyclomatic complexity              | Enforced (`complexity`, max 10) | —                               |
| Cognitive complexity               | Enforced (`sonarjs`, max 15)    | Enforced (threshold 15)         |
| Test coverage (LCOV)               | —                               | Authoritative                   |
| Copy-paste duplication (CPD)       | —                               | Authoritative                   |
| Taint analysis & security hotspots | —                               | Authoritative                   |
| Deep / multi-file security rules   | —                               | Authoritative                   |

Beside SonarJS, `npm run lint` enforces the project conventions of `AGENTS.md`. ESLint covers TypeScript; `npm run lint:conventions` (`scripts/validate-conventions.ts`) covers what ESLint does not parse.

| Convention                                                                           | Checked by                                                 |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Domain imports no framework, infrastructure, DTOs or mappers                         | ESLint `@typescript-eslint/no-restricted-imports`          |
| Spatial imports no persistence or repositories                                       | ESLint `@typescript-eslint/no-restricted-imports`          |
| No raw `Error` in `src/`                                                             | ESLint `no-restricted-syntax`                              |
| Explicit return types on exported functions and public methods                       | ESLint `@typescript-eslint/explicit-module-boundary-types` |
| No snake_case identifiers or unquoted keys                                           | ESLint `camelcase`                                         |
| Test groups (§2.6)                                                                   | ESLint `@typescript-eslint/no-restricted-imports`          |
| No spec, plan or task ids in unit test titles                                        | ESLint `no-restricted-syntax`                              |
| Suppressions line-scoped, with rule and `-- <rationale>`                             | ESLint `@eslint-community/eslint-comments`                 |
| No unused suppressions                                                               | ESLint `reportUnusedDisableDirectives: 'error'`            |
| No `_` in file names                                                                 | `lint:conventions`                                         |
| No spec, plan or task ids in Gherkin titles                                          | `lint:conventions` (pattern in `conventionPatterns.json`)  |
| No `--dangerouslyIgnoreUnhandledErrors` in `package.json` scripts                    | `lint:conventions`                                         |
| Roadmap: one status per entry, in one of three forms                                 | `lint:conventions` (`scripts/roadmapChecks.ts`)            |
| Roadmap: iteration ids readable and unique                                           | `lint:conventions` (`scripts/roadmapChecks.ts`)            |
| Roadmap: the table of phases holds every iteration once, with the mark of its status | `lint:conventions` (`scripts/roadmapChecks.ts`)            |
| Roadmap: "Next up" names no delivered entry outside parentheses                      | `lint:conventions` (`scripts/roadmapChecks.ts`)            |
| Roadmap: links lead to a section or file that exists                                 | `lint:conventions` (`scripts/roadmapChecks.ts`)            |

`lint:conventions` takes the list of files that git tracks, so it gives the same result on a computer and in CI. A new file linked from the roadmap has to be added with `git add` first.

External snake_case names (provider fields) appear only as string values: in a wire-name table at the provider boundary in `src/`, and in fixture factories in `tests/` that do not import those tables.

Rules:

- PRs MUST pass both the local gate (SonarJS at `error`) and SonarCloud checks.
- No critical vulnerabilities; no duplicated logic above threshold; maintainability rating enforced (SonarCloud).
- Suppress a SonarJS finding only with `// eslint-disable-next-line sonarjs/<rule-id> -- <rationale>`. Config-level `off` is allowed only for `tests/**`, never `src/`. See `AGENTS.md` → _Static Analysis (SonarJS)_.

---

## 6. SEEDERS

Test utilities MAY include:

- API-driven seeders (HTTP-based setup)
- domain factories (pure object creation)

Added seeders:

- BedSeeder for Beds module setup
- PlantSeeder for Plants module setup
- FamilySeeder for Families module setup
- cross-user seeders for ownership validation scenarios

Seeders are allowed to:

- interact with real HTTP server in E2E tests
- create deterministic test fixtures

---

## 7. WORLD MODEL (ATDD)

Per-scenario state lives on `AgroWorld` (`step_definitions/utils/world.ts`), created fresh by Cucumber for every scenario. It has no catch-all index signature: reading or writing an undeclared field is a type error.

```ts
class AgroWorld extends World {
  bedId?: string;
  plantId?: string;
  familyId?: string;
  familySlug?: string;
  familyName?: string;
  otherFamilyId?: string;
  loggedInToken?: string; // set only by the login step
  loggedInEmail?: string;
  route?: string; // path without query string (OpenAPI lookup)
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'OPTIONS';
  ifMatch?: string; // sent by PATCH/DELETE steps
  ifNoneMatch?: string; // sent by GET steps
  request?: request.Test;
  responses?: request.Response[]; // concurrent-request steps
  operationAnswers?: OperationAnswer[]; // steps that call every operation
  storedDocument?: Nullable<Record<string, unknown>>; // raw DB snapshot

  placeholders(): Readonly<Partial<Record<PlaceholderKey, string>>>;
}
```

Per-run resources (app, HTTP server, DB client, container, environment arranger, start-up tokens and user ids, seeders) are built once in `BeforeAll` and read through `suite()` (`utils/suite.ts`). Every level is `readonly`, so a step cannot reassign them. The start-up tokens name stored sessions: `Before` empties the database and then stores the four suite accounts with one session each (`seedSuiteUsers`). A step that signs a token stores its session too, with `openSession` (`utils/sessions.ts`). The suite replaces `clock` and never `sessionClock`: an expired session is stored with a past date.

Rules:

- state is isolated per scenario; no cross-scenario leakage
- `<key>` placeholders in routes and bodies read `world.placeholders()` (`bedId`, `plantId`, `familyId`, `familySlug`, `familyName`, `otherFamilyId`); any other key throws `Missing route param`
- the token a step sends is `tokenFor(world, role)`: `world.loggedInToken` for the `loggedIn` role (it fails if the scenario has not logged in), else `suite().tokens[role]`. A login only affects its own scenario and never stands in for `user`, `admin` or any other role
- `usernameFor(world, role)` decodes that same token, so audit checks follow the token actually sent

---

## 8. FUTURE EVOLUTION

- mutation testing
- contract-driven test generation
- scenario-based DSL expansion

---

## 9. ANTI-PATTERNS

- testing implementation details instead of behavior
- coupling tests to Express internals
- missing contract alignment with OpenAPI
- `// Arrange` / `// Act` / `// Assert` marker comments: the test reads in that order on its own (enforced by ESLint `no-warning-comments`)
- spec, plan or task ids in test or scenario titles (enforced by `npm run lint`, §5)
- a no-db test importing Mongo driver values or the db test context, or a db test building the application container (enforced by `npm run lint`, §2.6)
- `--dangerouslyIgnoreUnhandledErrors` in a test script (enforced by `npm run lint:conventions`)
- exact error strings in assertions (still to review; see the roadmap's _Semantic Error Assertions in Tests_)
