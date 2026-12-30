# Agent Instructions

## Project

Contract-driven REST API for agricultural asset management.

## Stack

- Node.js v24.x (asdf) & npm >= v10.1.0
- TypeScript v6.x (Strict typing, no `any`)
- MongoDB (native driver, `migrate-mongo` migrations)
- Awilix (Dependency injection)
- Jest (Unit) & Cucumber (Acceptance / Gherkin features)

## Key Conventions

- **Strict Boundaries:** No DTOs, Express, or DB imports in `Contexts/*/domain`. No persistence in Spatial.
- **Explicit Interfaces:** Always define explicit return types for use cases, controllers, mappers, and adapters.
- **PATCH Semantics:** `undefined` fields are ignored; `null` explicitly deletes/clears fields. Domain validation must occur before persistence.
- **Validation vs Business Logic:** Validate transport/schema shape with Zod via `validateRequest` (modules not yet migrated still use `express-validator`). Never enforce business logic or DB checks in validation.
- **Error Handling:** Use `shared/errors/index.ts` (`createError` factory). Let errors bubble up to global `errorHandler`.
- **Static Analysis (SonarJS):** `npm run lint` runs `eslint-plugin-sonarjs` (recommended ruleset) at `error` severity across `src/`, `tests/`, `scripts/` and the TypeScript files of the root, so JS/TS code-smell and bug findings are caught locally before they reach SonarCloud. It also applies the 56 rules of `eslint-plugin-unicorn` that SonarCloud has and SonarJS does not (version pinned: a new one can change what they report), and the 39 that SonarCloud takes from `typescript-eslint`, ESLint and the import plugin. If a SonarCloud finding escapes the local lint, enable its rule in the same change. Six rules of `eslint-plugin-unicorn` are left out, with the reason of each one in `eslint.config.cjs`: this is a choice of rules agreed by the owner, not a suppression in `src/`. Two complexity gates run together: cyclomatic `complexity` (max 10) and `sonarjs/cognitive-complexity` (max 15). SonarCloud stays authoritative for coverage, duplication (CPD), taint, and security hotspots — do not duplicate those locally. Suppress a finding **only** with a line-scoped, rule-specific directive carrying a mandatory rationale: `// eslint-disable-next-line sonarjs/<rule-id> -- <why the code must stay as written>`. Config-level `off` overrides are allowed **only** for `tests/**` (a categorically inapplicable rule or the fixture-scaffolding dir) and **never** for `src/`. Banned: blanket `eslint-disable`, suppression without a `-- <rationale>`, excluding `src/` paths to dodge findings, and silencing a finding with `@ts-ignore` or `as any`.
- **Logging:** Fixed message text; put the entry's data (ids, counts, reasons) in the meta fields, never interpolated into the message, and pass the error as the error argument of `warn`/`error`, never inside the meta. Entries written while handling a request add `requestLogFields(req)`.
- **Contract Testing:** HTTP responses must match the OpenAPI contract (`assertResponseMatchesOpenApi` / Gherkin step).
- **Acceptance Test Setup:** In Gherkin scenarios, call the API only in the `When` step under test. Build prior state (created, updated, soft-deleted…) in `Given` steps with seeders/DB helpers (e.g. `a soft-deleted bed exists for the current user`), never with setup `PATCH`/`DELETE` requests, so scenarios don't depend on unrelated rules such as `If-Match` versions.
- **Dependency Injection:** Config in `src/apps/agroApi/container.ts`. Use constructor injection. When you add, remove, or rename an explicit registration (`buildExplicitRegistrations`) or an event subscription, update `EXPLICIT_NAMES` in `scripts/wiringIntrospection.ts` in the same change and delete any now-orphaned handler/source files and their tests. The `commit-msg` hook runs `validate-wiring` (cradle ↔ container sync) but NOT the `container.test.ts` keys assertion, so a stale `EXPLICIT_NAMES` entry only fails at `pre-push`; run the `no-db` suite before closing.
- **Test Groups:** A Jest file opens a real Mongo connection if and only if it is named `*.db.test.ts` (project `db`); every other `*.test.ts` is in `no-db`, where a real `connect()` fails at once. Database tests build their components with `createDbTestContext` (`tests/shared/infrastructure/persistence/mongo/dbTestContext.ts`), never `createAppContainer`. `npm run test:unit:nodb` needs no database. Never use `--forceExit`; a leak fails the file and points to `npm run test:unit:leaks`. `TEST_LOGS=1` prints application logs during tests.
- **Imports Order:**
  1. **External dependencies** (from `package.json`): Node.js built-ins, then npm packages, **all alphabetical**.
  2. **Barrel imports** (from `index.ts` files): Distant/parent contexts/domains, **alphabetical**.
  3. **Direct sibling imports**: Same directory files, **alphabetical**. Prefer barrel imports for distant contexts to avoid circular dependencies.
- **Enforced by lint:** `npm run lint` runs ESLint and then `npm run lint:conventions` (`scripts/validate-conventions.ts`), and the `pre-push` hook and CI run it. It refuses:
  - framework, validation, Mongo driver, `infrastructure`, `application`, `apps`, DTO and mapper imports in any `domain/` folder (type imports too), and persistence or repository imports in Spatial;
  - raw `Error` (`new Error`, `Error()`) anywhere in `src/`;
  - an exported function or public method in `src/` without an explicit return type;
  - snake_case identifiers or unquoted keys in every file that the lint reads (external names go as string values in a wire-name table at the provider boundary, or in a test fixture factory), and `_` in any file name;
  - driver values or the db test context in a no-db test, and `createAppContainer` in a db test;
  - a suppression that is not line-scoped, names no rule or has no `-- <rationale>`, and one that suppresses nothing;
  - spec, plan or task ids in Jest and Gherkin titles (pattern in `scripts/conventionPatterns.json`), and `--forceExit` in any `package.json` script;
  - in `docs/roadmap.md`: an entry without one status in the form `✅ Delivered`, `🟡 Partial` or `⬜ Pending`, a table of phases or a "Next up" that disagrees with the statuses, and a link to a section or file that does not exist. A new file linked from the roadmap must be in the git index (`git add`), because the check reads what git tracks.
- **Stays to review:** no persisted `null`, comments that say why and not what, `Given` steps that build state without calling the API, factories instead of inline test objects, no business rules in request validation, PATCH semantics, and exact error strings in test assertions.

## Limits for Agents Other Than Claude

These rules apply to Gemini CLI, Antigravity and any other agent that is not Claude. They prevail over the rest of this file and over the skills.

- **Work only on a task from `specs/handoff.md`.** Without that file, or when all its tasks are done, change nothing: answer questions and stop. Do not write specs, plans or tasks.
- **Touch only the files that the task names.** If the task needs another file, does not fit the code or leaves a decision open, stop, write it under "Dudas y bloqueos" in `specs/handoff.md` and wait. Do not choose for the user.
- **Tests check the results that the task lists.** Never change, delete or weaken an existing assertion to make it pass, and never give a fixture a field or a value that the OpenAPI contract does not have. If a listed result looks wrong, stop and write it down.
- **Do not touch** `docs/`, `openapi.yaml`, migrations, `package.json`, versions, changelogs, CI, the messages for the front end or these rules, unless the task names that file.
- **Stay on the branch of the task.** Never merge, open or approve a pull request, push to `develop` or `main`, or publish a release. The branch waits for the review of Claude.
- **State only what you checked.** Write the command and its result in `specs/handoff.md`; say what you did not run.

Before its quota runs out, Claude writes `specs/handoff.md` from `specs/handoff-template.md`. When it comes back, it reviews each branch against the code and the contract, not against the report, before anything is merged.

## Before Modifying Code

1. Read the affected endpoint and its associated files.
2. Review existing unit and BDD tests (Gherkin `.feature` files).
3. Run `npm test` or specific test suite (e.g., `npm run test:unit`) to establish a baseline.

## Before Closing / Preparing a PR

1. Run `npm run format`, `npm run lint` and `npm run typecheck` (type-checks `src/` and `tests/`; `build` only covers `src/`).
2. Run `npm run build` (validates routes and compiles TypeScript).
3. Run `npm run check-circular` to verify there are no circular dependencies.
4. Run all tests with `npm test`.
5. Review the git diff and verify no unrelated files were modified.

## Context Cleanliness & Script Execution

- **Always Use Subagents for Running Scripts:** To prevent the main context window from being cluttered with voluminous logs (such as test runs, coverage, linters, or builds), you MUST delegate all script executions (e.g., `npm test`, `npm run build`, `npm run lint`) to a specialized subagent (e.g., `generalist`).
- **Do Not Run Heavy Commands Inline:** Running test suites, full linter passes, or build processes directly in the main session generates excessive token overhead that slows down future turns. Delegate these tasks, and let the subagent return a concise summary.

## Code Navigation: graphify vs CodeGraph

**Always use one of these tools before grep or read:**

1. **graphify first** — for questions about the codebase:
   - `graphify query "<question>"` for semantic questions ("how does X work?", "what calls Y?")
   - `graphify path "<A>" "<B>"` to trace relationships between modules
   - `graphify explain "<concept>"` for architectural understanding
   - Returns a scoped subgraph, usually much smaller than raw output

2. **CodeGraph** — when graphify doesn't surface enough detail:
   - Use `codegraph_explore` to read verbatim source + exact call paths + blast radius
   - Best for debugging a specific function, understanding line-by-line logic, or seeing all callers of a symbol
   - Reach for this after graphify has oriented you

3. **Never** grep or read files directly without consulting one of these tools first.

## Do Not Do

- Do not use `any` or bypass the type system.
- Do not use `snake_case` in file names, variables, or properties.
- Do not throw raw `Error` objects (use `createError`).
- Do not modify historical database migrations or install dependencies without justification.
- Do not commit tests of migration scripts. A test written while developing a migration lives under `tests/migrations/` and is deleted before pushing (`pre-push` refuses any file there other than `migrationsConfig.test.ts`). Database and acceptance tests may still apply migrations to build the schema they need.
- Do not run IO, database queries, or have external API coupling in unit tests (use mocks).
- Do not use manual inline object creation/duplication in tests; prefer factories/seeders.
- Do not assert exact raw error strings in tests (use semantic matching or pre-defined error paths).
- Do not write `// Arrange` / `// Act` / `// Assert` comments in tests; ESLint (`no-warning-comments`) rejects them.
- Do not encode spec, plan, or task IDs in test names (`it('G-02: ...')`, `(FR-010)`, `SC-006`, `T042`). Name `describe`/`it`/Gherkin titles by observable behavior in plain language.
- Do not add explanatory inline comments or JSDoc that describe _what_ the code does. Code must be self-documenting through expressive names, single-purpose helpers, and semantic Aggregate Root methods. If a snippet seems to need a comment, that is the signal to rename, extract a helper, or expose a semantic method — not to comment. The only allowed comment is a short _why_ that is not derivable from the code (an external-bug workaround, a counter-intuitive decision forced by a constraint), never a _what_.
- **NEVER use `npx tsc`, `npx tsc --noEmit`, or any other manual compilation/checking command. ALWAYS run the scripts defined in `package.json` (e.g., `npm run build`, `npm run lint`, `npm run check`).**

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:

- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
