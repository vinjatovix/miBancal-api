# Roadmap: Modernized Garden Planning and Ecological Engine (Agro-Back)

## Final Goal

Deliver a secure, high-performance, and event-driven permaculture backend utilizing Domain-Driven Design. The system will evolve through strictly self-contained, deployable increments. It will support robust spatial algorithms (coordinate and SFG grid layouts, vertical strata, microclimates), an ecological companion graph, private seed inventories, adaptive meteorological care reminders, and chronological cultivation logs. All cross-module side-effects will scale safely via ACID outbox transactions, guaranteeing zero data ghosting. Every process will be observable through OpenTelemetry logs, metrics and traces.

---

## Audit Snapshot (2026-11-13, statuses updated 2026-12-27)

Delivery has **not** followed phase order strictly — several late features (hierarchical companions, genus, slug) shipped ahead of mid-phase work. Status below is audited against the codebase (bounded contexts, routes, migrations) and git history, **not** against phase numbers. The governing rule for what to do next is **dependencies, not phase order**.

Legend:

- ✅ Delivered: nothing necessary to complete what the entry delivers is left, in the code or outside it.
- 🟡 Partial: a part is done, and a task that is necessary to complete it is left, in the code or outside it (a check in production, a load of data). The status says which one.
- ⬜ Pending: nothing of it is built. Proposals are here too.

A later review declared not blocking, a condition to open the application to the public, a source that was not found and an idea for the future do not count as something left. `npm run lint:conventions` checks that the statuses, the table, "Next up" and the links agree.

| Phase                       | Iterations                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Status |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 0 — Core Architecture       | 1–19b ✅                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | ✅     |
| 1 — Spatial Engine Prep     | 20, 21, 23, 24 ✅ · 22 🟡 (soft deletion: the schema of beds and crops is not unified)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | 🟡     |
| 2 — Identity & Access       | 25–30b ✅ · 30c 🟡 (sessions kept in the database: delivered, release checks pending) · 30d ⬜ (proposal, unscheduled: see the devices with an open session)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 🟡     |
| 3 — Taxonomy & Social       | 31, 33, 34 ✅ · 32 🟡 (no route to delete a family)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 🟡     |
| 4 — Botanical Enhancements  | 35, 37, 38 ✅ · 36 ⬜ (southern-hemisphere shift) · 38b ⬜ (proposal, unscheduled: limit propagation methods to a known list)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | 🟡     |
| 5 — Organics & Diagnostics  | 39–41b ✅ · 42 ⬜ (no dilution calculator)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 🟡     |
| 6 — Observability           | 43 ✅ (logs to Loki, local stack) · 43b ✅ (request, outbox and retry/DLQ metrics to Prometheus with dashboard and alerts, local stack) · 43c ✅ (request-to-consumer traces in Tempo with links to logs, local stack) · 44 ✅ (masking of logs and spans) · 45 ✅ (OpenTelemetry → Grafana stack, [ADR 0006](adr/0006-opentelemetry-and-grafana-observability.md)) · 45f ✅ (alert on consumer rebalance loops) · 45g ✅ (attacks and unusual requests) · 45h ✅ (JSON 404 for unknown paths) · 45i ✅ (heavy readers and crawlers) · 45j ✅ (sensitive account changes) · 45l ✅ (daily alert on the email quota) · 45n 🟡 (restart of a stopped consumer: delivered, restart check pending) · 45q ⬜ (latency targets by kind of route) · 45a, 45k, 45m, 45o, 45p ⬜ (proposals, unscheduled: logger package, browser reports, alert when the email quota is spent, alert on repeated Kafka outages, spaced attempts when the database is unavailable at start) · 45r 🟡 (alerts that work with the API down or with little traffic, branch `176-low-traffic-alerts`: released in 2.4.0, rules uploaded, outside check created; the next redeploy of the API and a trial of that check are left) · 45s ✅ (stop the clients that sweep unknown paths, branch `175-stop-path-sweeps`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 🟡     |
| 7 — Distributed Event Bus   | 45b, 45c, 45d, 46, 47 ✅ · 48 ✅ (Change Stream tailer) · 48b ✅ (watchdog self-exit) · 49 ✅ (Kafka routing by partition key) · 49b ✅ (local Kafka web UI) · 50 ✅ (consumer idempotence TTL: first Kafka consumer live) · 50b ✅ (consumer dispatch registry and fan-out) · 51 ✅ (progressive retry and DLQ) · 51b ✅ (async bed-deletion crop cascade) · 51c ✅ (consumer seam hardening) · 51d ✅ (cascade location deletion to greenhouses and beds) · 51e ✅ (never skip the first message of an unread partition) · 51f ✅ (never lose a domain event in silence) · 51g ✅ (database backups and recovery) · 51h ⬜ (proposal, unscheduled: repeat after a recovery what the copy does not have) · 45e ⬜ (hygiene cleanup) · 51i ⬜ (proposal, unscheduled: migrations outside the start of the API)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 🟡     |
| 8 — Seed Lots & Germination | 52 ✅ (seed lots, sowing holes and germination ratio; replaces the former 52–55 and 76, which counted seeds) · 52b, 52c ⬜ (several seeds in one hole of an open bed, germination that counts what the gardener sees) · 52d ⬜ (proposal, unscheduled: sowing in rows or broadcast) · 52e ⬜ (proposal, unscheduled: warn before a seed lot loses its strength) · 52f ⬜ (proposal, unscheduled: tell planned crops from real ones)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 🟡     |
| 9 — Spatial Engine Core     | 56, 59 ✅ · 58a ✅ (bed shape, branch `119-round-bed-shape`; folds in 65) · 58c ✅ (greenhouses on the layout, branch `127-layout-greenhouses`) · 58d ✅ (causes of the 409 conflicts of a bed update, branch `121-bed-conflict-causes`) · 58e ✅ (bed copies and non-unique bed names, branch `122-bed-copies`) · 58f ✅ (sowing hole and seed lot in the layout, branch `123-layout-crop-hole-lot`) · 58g ✅ (moving pots and seedbeds between locations, branch `141-bed-relocation-semantics`) · 57, 58b, 60 ⬜ (SFG snap, volume of a container, spacing as a warning)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 🟡     |
| 10 — Microclimates          | 61–64 ⬜ (no `shadeZones` or `sunExposure`; 62b and 63b are proposals, unscheduled: sun and shade from the orientation, templates of companion plants)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | ⬜     |
| 11 — Interactive Layout API | 65 ✅ (delivered in 58a) · 66–69 ⬜ (layout simulation, layout save, its cached warnings and its event)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 🟡     |
| 12 — Cultivation Logs       | 70–72 ✅ (append-only cultivation log, species of a bed entry, endpoints on branch `134-cultivation-log-endpoints`) · 72b ✅ (deleted bed and crop names, branch `139-historical-log-entities`) · 72c ✅ (anomaly and treatment target contract, branch `140-anomaly-treatment-target-openapi`) · 72g ✅ (filter by dates, branch `170-filter-log-by-dates`) · 72d ✅ (entries for a set of crops, branch `171-log-crop-sets`) · 73 ⬜ (soil analysis) · 72e ⬜ (harvest totals) · 72f 🟡 (more kinds of work, branch `172-more-work-types`: released in 2.4.0, the front-end check with an unknown kind is not recorded) · 72h ⬜ (proposal, unscheduled: record the harvest when a crop is removed as harvested) · 72i ✅ (one entry for the plants transplanted together, branch `174-group-transplant-entries`) · 72j ✅ (planting of bought seedlings, branch `177-log-bought-seedlings`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 🟡     |
| 13 — Nurseries & Analytics  | 74a ✅ (bed environment and type) · 74 ✅ (seedbeds as beds, sowing dates) · 75 ✅ (transplant between beds and locations) · 77, 78 ⬜ (no `occupancy`; the former 76 is part of 52) · 74b ⬜ (cell trays)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 🟡     |
| 14 — Reminders Engine       | 79 ✅ (stateful reminders, their CRUD and their final shape) · 80 ✅ (reminders that follow the cultivation log) · 81–82b ✅ (dismissal on crop removal and bed deletion, reminders for a set of crops) · 82c ⬜ (proposal, unscheduled: keep watering beds without crops) · 83, 84, 84b, 84c ✅ (weather forecast, fetch deduplication, durable history, agronomic variables) · 84d, 84e, 84f ✅ (thermal profiles, curated baselines, crop thermal progress) · 84g, 84h, 84i ✅ (spring emergence windows for pests, favourable weather conditions, crop risks in the outlook) · 84j, 84k, 84l ✅ (generic GDD removed, five-year climatology, bought seedlings) · 84m ✅ (item of a batch named in crop rule errors) · 84n, 84o, 84p, 84q ✅ (plant susceptibility lists, one-shot weather run, disease sheets split by organism, consistent plant anomaly links) · 84r ⬜ (proposal: treatment reminders driven by the weather) · 84s, 84t, 84u, 84v ✅ (anomaly alert summary, crop batch contract for the plan editor, batch catalogue reads for the location layout, crops in the location layout) · 84w, 84x, 84y ✅ (crop removal with a reason and ended-crop history, the day each crop entered its bed in the layout, every flight of the season in pest emergence windows) · 84z–84ac ✅ (every flight curated, risk season and infection events, weather risks for the remaining diseases and pests, optional humid hours and open temperature bands) · 85, 86 ⬜ (waterings that wait for the rain) · 87 🟡 (companions by genus, family and broadcast: the spatial evaluation engine is pending) · 88–90b ✅ (id filter delivered by 84u, genus, slug, legacy plant slugs) · 80b 🟡 (completing a reminder records the work, branch `178-complete-reminder-records-work`: merged, release 2.5.0 is left, together with 80c) · 80c 🟡 (undo of a completed reminder and its entry, branch `179-undo-completed-reminder`: code complete, release 2.5.0 is left) · 80d ⬜ (reminders that repeat) · 84ad, 86b, 87b ⬜ (proposals, unscheduled: compare a plan with past years, litres of a watering, what to plant next to a crop) | 🟡     |
| 15 — Homemade Products      | 95, 96, 96b ⬜ (recipe editor role, catalog of preserves, liqueurs, infused oils and seasonings linked to plants, first recipes) · 97 ⬜ (proposal, unscheduled: batches of each gardener)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | ⬜     |
| GDPR                        | 91–93 ✅ (account deletion, personal data export, terms acceptance at sign-up)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | ✅     |
| Shared Locations            | 94 ✅ (share a location with other users who can edit it, branch `144-share-location`) · 94b ✅ (share its log, reminders and alerts, branch `162-shared-work-log`) · 94e 🟡 (the pending reminders of a crop follow it when it is transplanted, branch `164-reminders-follow-crops`: released in 2.4.0, the counts before and after it are not recorded) · 94c 🟡 (hand over beds and plants to it, branch `168-hand-over-to-shared-garden`: released in 2.4.0, it waits for 94e to be announced) · 94d, 94f, 94g ⬜ (proposals, unscheduled: hide unshared places in the history of a crop, mark the finished reminders that an editor cannot change, live updates in a shared garden)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 🟡     |

**Blocking the most work:** nothing of the order below. Iteration 84r waits only for Iteration 86. Outside that order, the interactive layout and the vertical strata wait for Iteration 60, which is not built: 63 and 66 need it, and 64, 67, 68 and 69 go behind them.

**Next up (order agreed on 2026-12-26, changed on 2026-12-27: Iterations 45n, 94b, 94e and 94c go before 85 and 86, and 94e goes before 94c; and on 2026-12-28: what the owner missed when using the application goes before them too).** Take the first one that is not done.

**Releases (agreed on 2026-12-30, changed on 2027-01-01).** The API 2.4.0 is in production since 2027-01-01, and version 1.5.0 of the front end was merged into `main` the same day, after it. What is still to be confirmed after them is in the entry of each iteration. 2.5.0 starts with Iterations 80b and 80c, which are published together and never one without the other. 80b is merged. 2.5.0 has a migration that only creates two indexes, and the consumer worker is deployed before the API or together with it. Version 1.5.0 of the front end works with it without changes. 1.7.0 follows, and needs the API to have both iterations: until then, completing a watering in the agenda records nothing and plans no other.

1. [Iteration 30c](#iteration-30c-keep-the-sessions-in-the-database): only the checks after its release are left.
2. [Iteration 45n](#iteration-45n-restart-the-consumer-worker-when-its-kafka-consumer-stops-for-good) (the consumer worker restarts by itself when its Kafka consumer stops for good): only one check is left: restart the worker once.
3. [Iteration 94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations) (the reminders of a crop follow it when it is transplanted): released in 2.4.0. What is left is to record the count in production of just before and just after the release, and that the front end was told of the changes.
4. [Iteration 94c](#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden) (hand over beds and plants to a shared garden): released in 2.4.0. What is left is to confirm its message to the front end, and it waits for 94e. It completes the sharing of a location ([94](#iteration-94-share-a-location-with-another-user) and [94b](#iteration-94b-shared-work-log-reminders-and-alerts)), which is announced to users once it and 94e are delivered.
5. [Iteration 72f](#iteration-72f-more-kinds-of-work) (more kinds of work): released in 2.4.0. What is left is the front-end check with an unknown kind, which is not recorded.
6. [Iteration 45r](#iteration-45r-alerts-that-work-with-the-api-down-or-with-little-traffic) (alerts that work with the API down or with little traffic): only the watch of the first redeploy of the API, a trial of the outside check with a wrong path and the review of the threshold are left.
7. [Iteration 80b](#iteration-80b-completing-a-reminder-records-the-work) and [Iteration 80c](#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together) (the agenda and the log tell the same story): both are built, and only their release is left, together in 2.5.0. The consumer worker is deployed before the API or together with it, the migration runs, and the front end follows in 1.7.0.
8. [Iteration 72e](#iteration-72e-harvest-totals) (how much each plant, bed, species and variety gives).
9. [Iteration 45q](#iteration-45q-latency-targets-that-tell-a-slow-route-from-a-normal-one) (latency targets that tell a slow route from a normal one). It is small and depends on nothing, so it can go earlier.
10. [Iteration 74b](#iteration-74b-cell-trays), [Iteration 52b](#iteration-52b-several-seeds-in-one-hole-of-an-open-bed) and [Iteration 52c](#iteration-52c-germination-that-counts-what-the-gardener-sees) (sowing in trays and in holes, and a germination percentage that is right).
11. [Iteration 80d](#iteration-80d-reminders-that-repeat) (reminders that repeat).
12. [Iteration 85](#iteration-85-delay-irrigation-reminders-based-on-precipitation) and [Iteration 86](#iteration-86-bypass-rain-delays-for-indoorgreenhouse-beds) together (waterings that wait for the rain). Their spec is a draft of 2026-12-10, older than Iteration 80, so it is reviewed before planning.
13. [Iteration 84r](#iteration-84r-proposal-weather-driven-treatment-reminders) (preventive treatments proposed when the weather asks for them). It has a fixed place since 2026-12-28: warning of pests and diseases in time to prevent them is the main feature of the application.
14. [Iteration 95](#iteration-95-recipe-editor-role), [Iteration 96](#iteration-96-catalog-of-homemade-products) and [Iteration 96b](#iteration-96b-curate-the-first-homemade-products) (homemade products).

Afterwards, [Iteration 73](#iteration-73-implement-nested-soil-analysis-log-on-bed) (soil analysis). [Iteration 60](#iteration-60-generate-advisory-warnings-for-spatial-overlaps) (spacing overlaps as warnings: not built) opens the interactive layout, and [87](#iteration-87-hierarchical-taxonomic-and-broadcast-companion-resolution-for-plant-relations) (the spatial evaluation of companions) goes with it. Proposals without a place in the order: [52f](#iteration-52f-proposal-unscheduled-tell-planned-crops-from-real-ones) (tell planned crops from real ones), [72h](#iteration-72h-proposal-unscheduled-record-the-harvest-when-a-crop-is-removed-as-harvested) (record the harvest when a crop is removed as harvested; decided on 2027-01-01: not in 2.5.0, it goes right before 72e), [86b](#iteration-86b-proposal-unscheduled-suggest-how-much-water-a-bed-needs) (litres of a watering), [52e](#iteration-52e-proposal-unscheduled-warn-before-a-seed-lot-loses-its-strength) (warn before a seed lot loses its strength), [63b](#iteration-63b-proposal-unscheduled-templates-of-companion-plants) (templates of companion plants), [87b](#iteration-87b-proposal-unscheduled-suggest-what-to-plant-next-to-a-crop) (what to plant next to a crop), [62b](#iteration-62b-proposal-unscheduled-work-out-sun-and-shade-from-the-orientation) (sun and shade from the orientation), [84ad](#iteration-84ad-proposal-unscheduled-compare-a-plan-with-the-weather-of-past-years) (compare a plan with past years), [51i](#iteration-51i-proposal-unscheduled-run-the-database-migrations-outside-the-start-of-the-api) (migrations outside the start of the API), [52d](#iteration-52d-proposal-unscheduled-sowing-in-rows-or-broadcast) (sowing in rows or broadcast), [97](#iteration-97-proposal-unscheduled-my-batches-of-homemade-products) (batches of homemade products), [45k](#iteration-45k-proposal-unscheduled-receive-browser-security-and-error-reports) (browser reports), [45m](#iteration-45m-proposal-unscheduled-alert-when-the-email-quota-is-spent) (alert when the email quota is spent), [45o](#iteration-45o-proposal-unscheduled-alert-on-repeated-kafka-outages) (alert on repeated Kafka outages), [45p](#iteration-45p-proposal-unscheduled-space-the-attempts-of-the-consumer-worker-when-the-database-is-unavailable-at-start) (space the attempts of the consumer worker when the database is unavailable at start), [51h](#iteration-51h-proposal-unscheduled-repeat-after-a-recovery-the-changes-that-the-copy-does-not-have) (repeat changes after a recovery), [82c](#iteration-82c-proposal-unscheduled-keep-watering-beds-without-crops) (keep watering beds without crops), [38b](#iteration-38b-proposal-unscheduled-limit-propagation-methods-to-a-known-list) (limit propagation methods to a known list), [94d](#iteration-94d-proposal-unscheduled-hide-unshared-places-in-the-history-of-a-crop) (hide unshared places in the history of a crop), [94f](#iteration-94f-proposal-unscheduled-mark-the-finished-reminders-that-an-editor-cannot-change) (mark the finished reminders that an editor cannot change), [94g](#iteration-94g-proposal-unscheduled-live-updates-in-a-shared-garden) (live updates in a shared garden) and [30d](#iteration-30d-proposal-unscheduled-see-the-devices-with-an-open-session) (see the devices with an open session).

Iterations that were marked as delivered and still have something necessary left, also without a place in the order: [22](#iteration-22-standardize-soft-deletion-on-bed-and-plantinstance) (one soft-deletion schema for beds and crops), [66](#iteration-66-implement-stateless-layout-simulation-endpoint) (layout simulation: not built) and [67](#iteration-67-implement-transactional-batch-save-layout-endpoint) (layout save: not built).

Outside the code, before the application is opened to more people: the privacy policy has to name Grafana Labs, the encrypted copies and their provider, the invited emails and the data that passes through Kafka, and the owner signs the data processing agreement of Grafana Labs, which needs its paid plan. That plan keeps the logs 30 days instead of 14, so the policy and the documents that give that number change with it. The front end holds the text.

Before charging for the application: the free plan of Open-Meteo is only for non-commercial use, so it needs their commercial plan. The limits of the weather worker (`WEATHER_ARCHIVE_BUDGET_PER_MINUTE`, `_PER_HOUR` and `_PER_DAY`) and the cache times of the forecast are reviewed with it.

---

# Phase 0: Core Architecture

## Iteration 1: Relocate Mongo Primitives to Shared Domain

**Spec Module(s)**: [domain-core.md](spec/modules/domain-core.md)

- **Status**: ✅ Delivered
- **Value delivered**: Secures domain purity by eliminating infrastructure type leakage.
- **Definition of Done**: `MetadataPrimitives.ts` is moved to the shared domain folder; imports are updated.
- **Dependencies**: None.
- **Risks**: Broken paths in existing mappers.
- **Prompt for /speckit.specify**:
  ```text
  RELOCATE MONGO PRIMITIVES TO SHARED DOMAIN
  WHY: The domain layer must not depend on database-specific structures.
  WHAT: Move `MetadataPrimitives.ts` from `persistence/mongo` to `shared/domain` and update all relative imports.
  ```

## Iteration 2: Implement Functional Branded Types

**Spec Module(s)**: [domain-core.md](spec/modules/domain-core.md)

- **Status**: ✅ Delivered
- **Value delivered**: Prevents primitive obsession and type blindness across aggregate IDs.
- **Definition of Done**: `Uuid` class is replaced with TypeScript intersection types (e.g., `type PlantId = string & { __brand: 'PlantId' }`).
- **Dependencies**: None.
- **Risks**: Heavy refactoring of test factories relying on the `.value` property.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT FUNCTIONAL BRANDED TYPES FOR IDENTIFIERS
  WHY: Using generic strings for IDs leads to accidental swaps (e.g., passing BedId as PlantId).
  WHAT: Replace the generic `Uuid` value object with domain-specific functional branded types using TypeScript intersections.
  ```

## Iteration 3: Standardize UUIDv7 Generation

**Spec Module(s)**: [domain-core.md](spec/modules/domain-core.md)

- **Status**: ✅ Delivered
- **Value delivered**: Optimizes MongoDB B-Tree insert operations and provides native chronological sorting.
- **Definition of Done**: ID factories generate UUIDv7. Validation schemas accept both UUIDv4 and UUIDv7.
- **Dependencies**: Iteration 2.
- **Risks**: Invalidating existing pre-seeded UUIDv4 data if backward compatibility is missed.
- **Prompt for /speckit.specify**:
  ```text
  STANDARDIZE UUIDV7 GENERATION
  WHY: UUIDv7 provides chronological sequencing, optimizing database index inserts and pagination.
  WHAT: Update identity factory functions to generate UUIDv7. Ensure parsing/validation remains backward compatible with UUIDv4.
  ```

## Iteration 4: Relocate Query Parser to API Layer

**Spec Module(s)**: [modules-map.md](spec/modules/modules-map.md), [api-layer.md](spec/modules/api-layer.md), [query.md](spec/modules/query.md)

- **Status**: ✅ Delivered
- **Value delivered**: Isolates transport-level parsing from the pure domain core.
- **Definition of Done**: `GenericQueryParser` and utilities are moved to `src/apps/agroApi/query/`.
- **Dependencies**: None.
- **Risks**: Import resolution errors in controllers.
- **Prompt for /speckit.specify**:
  ```text
  RELOCATE QUERY PARSER TO API LAYER
  WHY: HTTP query string parsing is a delivery mechanism concern, not a domain concern.
  WHAT: Move `GenericQueryParser` and query utils out of the domain and into the API apps folder. Fix imports.
  ```

## Iteration 5: Refactor Repositories to Return Null

**Spec Module(s)**: [persistence.md](spec/modules/persistence.md), [domain-core.md](spec/modules/domain-core.md)

- **Status**: ✅ Delivered
- **Value delivered**: Purifies repositories into pure data-access mechanisms devoid of domain logic.
- **Definition of Done**: `findById` methods return `null` instead of throwing `DomainNotFoundException`.
- **Dependencies**: None.
- **Risks**: Unhandled nulls crashing use cases if not immediately caught.
- **[CRITICAL COUPLING NOTE]**: This represents a major structural change. Implementing Iteration 5 alone breaks runtime safety since existing use cases expect a thrown exception. To prevent regressions, Iteration 5 and Iteration 6 must be implemented and validated in the same continuous delivery branch.
- **Prompt for /speckit.specify**:
  ```text
  REFACTOR REPOSITORIES TO RETURN NULL
  WHY: Repositories should not enforce domain existence invariants; they merely fetch data.
  WHAT: Refactor repository `findById` methods to return `null` or `undefined` on absence, removing internal exception throws.
  ```

## Iteration 6: Enforce Existence Invariants in Use Cases

**Spec Module(s)**: [domain-core.md](spec/modules/domain-core.md)

- **Status**: ✅ Delivered
- **Implementation notes**: Beds, Families and Plants use cases resolve single-aggregate lookups through `ensureFound` (`DomainNotFoundException` → 404). Auth use cases handle `null` explicitly: `UpdatePasswordLocal` uses `ensureFound`, while `LoginUserLocal` and `ValidateMail` intentionally map absence to `DomainUnauthorizedException` (401) to avoid account enumeration, and `RegisterUserLocal` / `AuthenticateWithGoogle` treat absence as a valid branch. PlantInstances and Events have no use cases yet.
- **Value delivered**: Centralizes business rules in the application layer.
- **Definition of Done**: All use cases check repository outputs and explicitly throw `DomainNotFoundException` if null.
- **Dependencies**: Iteration 5.
- **Risks**: Missing null checks leading to runtime crashes.
- **Prompt for /speckit.specify**:
  ```text
  ENFORCE EXISTENCE INVARIANTS IN USE CASES
  WHY: Following the repository refactor, use cases must take ownership of handling missing entities.
  WHAT: Update all application use cases to check for null repository results and throw `DomainNotFoundException`.
  ```

## Iteration 7: Encapsulate State Mutations in Aggregates

**Spec Module(s)**: [domain-core.md](spec/modules/domain-core.md)

- **Status**: ✅ Delivered
- **Value delivered**: Eliminates anemic domain models by enforcing mutations via explicit business methods.
- **Definition of Done**: Generic `applyPatch` helpers are removed from use cases. Aggregates expose methods like `updateTraits()`.
- **Dependencies**: None.
- **Risks**: Forgetting to map patch inputs to aggregate methods correctly.
- **Prompt for /speckit.specify**:
  ```text
  ENCAPSULATE STATE MUTATIONS IN AGGREGATES
  WHY: Anemic models leak business rules into the application layer.
  WHAT: Remove generic patch helpers from use cases. Implement semantic mutation methods on Aggregate Roots.
  ```

## Iteration 8: Implement In-Memory Audit Metadata

**Spec Module(s)**: [domain-core.md](spec/modules/domain-core.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered
- **Value delivered**: Bypasses costly read-after-write operations by keeping audit trails perfectly synced in memory.
- **Definition of Done**: Aggregate mutation methods update `updatedAt` in memory. Usecases return the modified aggregate directly. `MongoCrudRepository.updateWithDiff` stops injecting `updatedAt`/`updatedBy` (constitution §V: repositories must not inject metadata silently). `$inc: { version: 1 }` is kept as an accepted exception (a concurrency mechanism, not audit metadata).
- **Implementation notes**: Bed, Plant and Family mutation methods receive the acting username and refresh `updatedAt`/`updatedBy` only on a real change (decided with `hasStateChanged`, built on the same `diffObjects` storage uses); soft delete shares one timestamp for `deletedAt` and `updatedAt`, `Bed.addPlant` also refreshes audit data, and `Bed.removePlant(plantId, user)` does so only when a plant is actually removed. `updateWithDiff(current, updated)` no longer takes a username, never injects audit fields, and returns a `WriteOutcome` (`'written'` | `'unchanged'`), which use cases apply with `aggregate.syncVersion(outcome)` (version + 1 or unchanged) before returning the in-memory aggregate (successful edit: 1 read + 1 write, no read-back). An empty diff is confirmed with the same active + version filter as a write and answers `412`/`404` like a failed write; update use cases no longer short-circuit when no field was sent. Mutation methods also take an optional `at`; `UpdateBed` and `UpdatePlant` pass one `at` to every mutation, so a request leaves a single `updatedAt`. Aggregate state is immutable (`Bed` now replaces frozen props like `Family` and `Plant` instead of mutating them). See domain-core.md Sec. 5.2 and persistence.md Sec. 4.3.
- **User aggregate (also done here)**: `UserPatch` carries its audit metadata, computed in memory by the use case with `Metadata.update(storedUser.metadata, actingUser, at?)` (`ValidateMail`, `UpdatePasswordLocal`, `AuthenticateWithGoogle`, where linking Google shares one timestamp for `linkedAt` and `updatedAt`). `MongoAuthRepository.update(patch)` no longer takes a username and stores the patch as received, writing its metadata with dotted paths so other fields stored under `metadata` are kept; `UserPatch.fromPrimitives` is removed (no caller left); `updateMetadata` is removed, so no repository injects audit data. User still has no mutation methods (see the proposal in [Iteration 26](#iteration-26-implement-email-account-activation-flow)).
- **Dependencies**: Iteration 7.
- **Risks**: Database updates desyncing from in-memory objects if persistence patches are calculated incorrectly.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT IN-MEMORY AUDIT METADATA UPDATES
  WHY: Returning a mutated object directly from memory saves a redundant database read, but requires accurate audit metadata.
  WHAT: Ensure aggregate mutation methods update `metadata.updatedAt` in memory. Refactor use cases to bypass read-after-write.
  ```

## Iteration 9: Establish Zod Validation Middleware

**Spec Module(s)**: [validation.md](spec/modules/validation.md)

- **Status**: ✅ Delivered
- **Value delivered**: Provides a robust foundation for strict, type-safe payload validation.
- **Definition of Done**: Zod middleware is created. Output matches the dot-notation `ApiErrorResponse` contract.
- **Implementation notes**:
  - Zod `^4.6.5` added. `validateRequest({ params?, query?, body? })` parses the declared parts in order params → query → body and throws `createError.badRequest('Validation error', errors)` on failure; chained steps merge their outputs.
  - Parsed outputs live in a store private to the middleware and are read only with the typed `getValidatedRequest(res, schemas)`, which also checks every declared part was validated with that same schema; `req.*` stays raw.
  - Query and body schemas are made strict at any depth once, at route registration (`strictifySchema`). `.catch()`, intersections, loose or catchall objects, loose records, maps, sets, promises, functions and unknown schema types are rejected at start-up; a failed start-up check leaves nothing cached.
  - The pure mapper `zodIssuesToErrors` builds the dot-notation dictionary: first message per key, `"Unknown field"` per unknown key, `"Invalid format"` instead of any regex message that prints the pattern, at most 20 entries plus `_truncated`, keys cut to 64 code points, no submitted values. Only `strictifySchema`, `zodIssuesToErrors` and their types leave the helpers.
  - Proven with unit tests and a supertest integration test checked against the OpenAPI `ValidationError` response; tests keep the contract values in their own fixture (`jest.config.ts` now transpiles the ESM-only dependency of `pure-openapi-assert`, like `uuid`).
  - No route uses the step yet; `express-validator` stays until Iterations 10–14. See validation.md §3.2, §5 and §6.
- **Dependencies**: None.
- **Risks**: Error formatting mismatching the OpenAPI contract.
- **Prompt for /speckit.specify**:
  ```text
  ESTABLISH ZOD VALIDATION MIDDLEWARE
  WHY: We need a central middleware to intercept Zod errors and format them safely before migrating endpoints.
  WHAT: Create a generic Zod validation middleware that maps validation failures to dot-notation error dictionaries.
  ```

## Iteration 10: Migrate Health and Auth Endpoints to Zod

**Spec Module(s)**: [validation.md](spec/modules/validation.md), [auth.md](spec/modules/auth.md), [api-layer.md](spec/modules/api-layer.md)

- **Status**: ✅ Delivered
- **Value delivered**: Proves the Zod validation pattern on simple endpoints before tackling complex domains.
- **Definition of Done**: `express-validator` is retired for Health and Auth. Zod schemas are active.
- **Implementation notes**:
  - The five Auth routes that read input (register, login, Google, validation link, password update) use `validateRequest` with one request object per route in `controllers/Auth/requestSchemas.ts` (`satisfies RequestSchemas`); routes import them from the controllers barrel (same direction as `authApiInvoker`), controllers from the sibling file, and read `getValidatedRequest(res, xRequest)` with no casts, and `ValidateMailController` drops its manual token check.
  - Shared `emptyQuery`/`emptyBody` in `apps/agroApi/shared/requestSchemas.ts` keep rejecting unknown query parameters (and a body on the GET validation link), now one `"Unknown field"` per key; the pattern for Iterations 12–14.
  - Password strength is left to the domain (`PlainPassword`, checked before any lookup) instead of duplicating it in the schema, which had drifted from it (no 72-character limit, a different symbol set). After review, the limit is 8–64 characters (code points; NIST SP 800-63B asks to accept at least 64) and at most 72 bytes in UTF-8, since bcrypt ignores every byte after the 72nd and a multibyte password under 72 characters could exceed it; OpenAPI documents both. The use cases share the `"Passwords do not match"` message with the schemas, and `UpdatePasswordLocal` answers it, and a new password equal to the old one, with `400` instead of `401` (the caller is authenticated; the input is invalid). `"Passwords do not match"` is reported together with other errors. `email` and `id` use Zod's stricter formats (clarified in the spec).
  - Auth routes drop `validateBody`: an empty body now lists each missing required field.
  - Health and `/auth/refresh` read no client input: no schema. OpenAPI gains the missing `400` responses, formats and `additionalProperties: false`. See validation.md §3.3 and auth.md §3.3.
- **Dependencies**: Iteration 9.
- **Risks**: Minor ATDD test assertions failing on error message strings.
- **Prompt for /speckit.specify**:
  ```text
  MIGRATE HEALTH AND AUTH ENDPOINTS TO ZOD
  WHY: Validating the middleware on simple endpoints ensures stability before migrating complex catalogs.
  WHAT: Replace express-validator with Zod schemas for Auth and Health routes. Update test assertions to match Zod messages.
  ```

## Iteration 11: Implement Query Regex Sanitization

**Spec Module(s)**: [query-dsl-contract.md](spec/modules/query-dsl-contract.md), [query.md](spec/modules/query.md)

- **Status**: ✅ Delivered
- **Value delivered**: Secures the database against Regular Expression Injection (ReDoS).
- **Definition of Done**: `escapeRegex` utility is applied to all string filter inputs in the Query Translator.
- **Implementation notes**: `MongoQueryTranslator.buildRegex` escapes `contains` / `startsWith` / `endsWith` values with the shared `escapeRegex` and adds the anchors afterwards, so `filter[name][contains]=.*` no longer matches everything, `(` answers `200` instead of `500`, and `(a+)+$` is a cheap literal search. Text operator results no longer go through identifier conversion (a UUID-shaped `contains` value used to become a binary id inside `$regex`); `eq`, set and range values still do. The unused `FamilyQueryMapper` (the only other path that built patterns from raw text) is removed; `PlantQueryMapper` already escaped and is unchanged. Tests: `escapeRegex` unit test, translator cases for the 14 special characters per operator, the slow pattern and UUID text, and literal-match scenarios in `get-all-families.feature`. No API contract change. See persistence.md Sec. 5.8.4.1 and query-dsl-contract.md (StringFilter).
- **Proposal (from the Iteration 11 research) — resolved in [Iteration 14](#iteration-14-migrate-beds-and-query-dsl-to-zod)**: `GET /plants?filter[strategicBenefits][contains]=…` was accepted but silently ignored. Unknown plant filters and operators now answer `400`, and `PlantQueryMapper` translates every operator a plant field declares.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT QUERY REGEX SANITIZATION
  WHY: Direct compilation of user string search terms into MongoDB regex patterns poses a security injection risk.
  WHAT: Integrate `escapeRegex` into `MongoQueryTranslator` and `FamilyQueryMapper` for all dynamic contains/startsWith filters.
  ```

## Iteration 12: Migrate Plants Endpoints to Zod

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [validation.md](spec/modules/validation.md)

- **Status**: ✅ Delivered (2026-12-26, branch `156-delivered-work-cleanup`). The validation of requests was done on 2026-10-02; the domain requires the root system since 2026-12-26.
- **Value delivered**: Unifies runtime payload validation and TypeScript type-safety for the botanical catalog.
- **Definition of Done**: `express-validator` is retired for Plants routes. Zod schemas are implemented.
- **Implementation notes**: The four Plant routes (`POST`, `GET /:id`, `PATCH /:id`, `DELETE /:id`) validate with Zod schemas in `controllers/Plants/requestSchemas.ts` through `validateRequest`; controllers read `getValidatedRequest` and no longer check the id by hand. `routes/Plant/reqSchemas.ts` and the express-validator helpers only it used (`rangeSchema`, `hasOnlyKeys`, `hasKeysMatching`) are removed. Behavior changes: `PATCH` rejects `id` in the body (`400 Unknown field`) and every route rejects unknown query parameters; `PATCH` now applies `phenology.flowering` and `phenology.harvest` (`Plant.updatePhenology`, `plantInputMapper.toChanges`); `PollinationType` adds `water`, `bird`, `bat`; months outside 1–12 are a field-level `400` from the schema instead of a domain message (ranges with `min > max` stay a domain `400`, see below); create requires `identity.scientificName` and a full `knowledge.rootSystem` (`type`, `depthCm`, `spreadCm`, decided 2026-10-02, since the domain `RootSystem` needs all three and `{}` used to end in a `500`), plus `knowledge.soil`, `light.hoursMin` and `propagation.methods`. Aliases are trimmed by the schema and empty ones are still dropped by the domain. OpenAPI `CreatePlant`/`UpdatePlant` match.
- **Implementation notes (2026-10-02 review)**:
  - The request schemas mirror the domain types and use `.exactOptional()`, so the parsed body reaches `CreatePlant`/`UpdatePlant` without casts. Create also requires `light.type`, `watering.frequency` (when `watering` is sent), pollination `types` (when `pollination` is sent) and full pruning entries; `pruning` and `resources` only accept objects, no longer plain strings. Empty `flowering.months` and `harvest.months` stay valid: some plants never flower or are not harvested.
  - `PATCH` with pollination agents alone keeps the stored types; on a plant without pollination it is a `400` from the domain (`Plant.updatePhenology`).
  - **behavior change (decided 2026-10-02)**: `season` becomes `seasons`, a non-empty list of `spring`/`summer`/`autumn`/`winter`, in `knowledge.pruning[]` and `knowledge.propagation.methods.*`, because stored data held periods (`autumn_to_early_spring`, `year_round`…) and events (`after flowering`) that one season cannot express.
  - **migration** `20261002120000-normalize-plant-knowledge`: turns `season` into `seasons` (periods expanded season by season; "after flowering/harvest" becomes the season of the month after that event), renames non-camelCase propagation methods (`leaf_cutting` → `leafCutting`, `root cutting` → `rootCutting`, `air_layering` → `airLayering`), turns every pollination into `{ types }`: a bare string or a single `type` becomes a list of one (a `none` or `spore` pollination, and any pollination of a horsetail, is removed instead, and horsetails get a `spores` propagation method in the seasons of their spore-bearing stems; an empty list of agents is removed; agents that name a type or a mechanism, stored there while a plant had a single type, are translated with a closed table: "abejas", "abejorros", "mariposas", "moscas" and "trips" add `insect` and stay, "insectos"/"insect", "viento" and "autopolinización" add `insect`, `wind` or `self` and leave, "vibración" and "dispersión explosiva del polen" leave; on local data this fixes 46 plants, e.g. tomato `self` + `[viento, vibración, abejorros]` → `[self, wind, insect]` + `[abejorros]`), sets `status: ACTIVE` where missing, and increments `version` on every plant it changes. Its `down` only restores a single `season` and a single pollination `type` (the first of each list). Local data had no plant missing the fields create now requires, so the planned migration for them found nothing to fix there. The count of 2026-12-26 found the same in production: 1889 plants, all with a complete root system.
  - **second review (2026-10-02)**:
    - **DDD**: phenology is a value object, `PlantPhenology`, made of `PlantSowing`, `PlantFlowering` and `PlantHarvest`, each with `update(changes)`, `toPrimitives` and `fromPrimitives`; `Plant.updatePhenology` only delegates and compares. The merge rule "absent keeps, `null` removes, a value replaces or merges" is one shared helper (`patchField`/`mergePatchField` in `shared/domain/utils`), used by Plant identity, phenology and `PlantKnowledge`.
    - **behavior change (decided 2026-10-02)**: on create, `phenology.flowering` and `phenology.harvest` are optional (every plant is sown, not every plant flowers or is harvested); they are stored with no months.
    - **behavior change (decided 2026-10-02)**: a plant may be pollinated in several ways (tomato: self-pollination helped by bumblebees; many plants mix wind and insects), so `pollination.type` becomes `pollination.types`, a non-empty list without repeats, in a `Pollination` value object. `spore` and `none` leave `PollinationType`: they are not ways of pollinating (local data used them for horsetails, plants that do not flower in cultivation, a sterile hybrid and, wrongly, _Callitriche_, which is pollinated by water and must be fixed by hand); such plants have no pollination, and spores are a propagation method (`spores`). Agents are animal vectors: they need an `insect`, `bird` or `bat` type, are kept while one remains and dropped otherwise. This replaces the earlier rule of this review ("a new `type` drops the agents").
    - **behavior change (decided 2026-10-02)**: a blank `knowledge.rootSystem.type` is rejected on `PATCH` too (before only on create), and a blank `harvest.description` is rejected (optional, never blank). The domain (`RootSystem`, `PlantHarvest`) enforces both as well.
    - **behavior change (decided 2026-10-02)**: the request schemas only check the shape of ranges; `min <= max` is left to the domain `Range` (see [validation.md](spec/modules/validation.md)). Size limits (`REQUEST_LIMITS`) and `http(s)`-only resource URLs are added to the schemas and the contract.
    - **contract**: the OpenAPI Plant schemas share components (`PlantIdentity`, `PlantTraits`, `PlantSowing`, `PlantFlowering`, `PlantHarvest`, `PartialRange`…) instead of a copied `CreatePlant`, and now match the Zod schemas (`required`, limits, partial ranges on `PATCH`).
    - **data integrity**: the Mongo document is typed with the domain primitives (`PollinationType`, no unchecked strings); the migration guarantees stored data meets them: it also stops on a pollination type outside the list or repeated, agents without an animal type, a blank root system type or a non-`http(s)` resource URL, removes `null` pollinations and blank or `null` harvest descriptions, writes only plants still at the version it read (and fails otherwise, so it can be re-run), sets the update metadata, and has unit tests with a fake collection.
  - **third review (2026-10-02)**:
    - `CreatePlantDto` matches the create schema: `identity.scientificName` and `knowledge` (with `rootSystem`, `soil`, `light` and `propagation`) are required, so `plantInputMapper.fromCreateDto` no longer falls back to `PlantKnowledge.empty()`.
    - **behavior change (decided 2026-10-02)**: a pruning entry's `frequencyPerYear` must be above zero (`0.5` is once every two years); `PlantKnowledge` rejects `0` or a negative value (`400`) and the contract publishes it.
    - **migration**: it also stops on a pruning entry the Plant model cannot load or the contract does not allow: not an object, without `seasons` or repeating one, or without a `frequencyPerYear` above zero. `mock_data/plants.json` uses `seasons` like the migrated data.
  - **fourth review (2026-10-02)**:
    - **behavior change (decided 2026-10-02)**: the required labels `watering.frequency`, `light.type`, `pruning[].type`, `pruning[].intensity` and `resources[].type` follow the rule of `rootSystem.type`: trimmed and never blank in the Zod schema (create and `PATCH`), in `PlantKnowledge` and in the contract (`RequiredShortText`). Before, `""` was accepted.
    - **behavior change (decided 2026-10-02)**: `knowledge.light.hoursMin` goes from 0 to 24; `PlantKnowledge` rejects any other value (`400`) and the contract publishes `minimum`/`maximum`.
    - **contract**: nullable `PATCH` fields declare their own `type` instead of `allOf` + `nullable`, which OpenAPI 3.0.3 ignores (`nullable` only applies next to `type`), so the contract now accepts the `null` the API takes. `Season` is a shared component.
    - **migration**: it also stops on a missing or blank required label (root system, light and resource type, watering frequency, pruning type and intensity) and on light hours outside 0–24. One stored resource had no `type` (`backhousia-myrtifolia`, a journal article): the migration sets it from a closed table (`RESOURCE_TYPE_FIXES`), never by guessing. A plant written while migrating fails with `PlantsChangedWhileMigratingError`. A dry run on local data (1846 plants) passes.
    - **tests**: the Jest transforms use `moduleResolution: 'bundler'` instead of the deprecated `node`, with no `ignoreDeprecations`.
  - `slug` is stored on every plant but not modeled yet: it is kept for a future lookup by slug (friendly URLs).
  - **behavior change (decided 2026-10-02)**: `PATCH /plants/:id` follows JSON Merge Patch (RFC 7396): `null` removes an optional field (aliases, starter sowing method, pollination and its agents, harvest description, watering and its conditions, light preference, pruning, ecology and its benefits, resources, notes, a propagation method or its fields); required fields keep rejecting `null`. Before, none of them could be removed without deleting the plant. See [plant.md](spec/modules/plant.md) Sec. 5.4.
  - **behavior change (decided 2026-10-02, while planning Iteration 13)**: an empty `PATCH /plants/:id` body `{}` is a no-op (`200`, version unchanged, `If-Match` still checked) instead of `400 "Empty body is not allowed"`, so Plants and Families answer an empty patch the same way (RFC 7396). The OpenAPI `UpdatePlant` drops `minProperties: 1`.
  - **behavior change (decided 2026-10-02)**: a season cannot be repeated in `knowledge.pruning[].seasons` or `knowledge.propagation.methods.*.seasons` (`PlantKnowledge` → `400`; OpenAPI `Seasons` has `uniqueItems`), as pollination types already could not; an `ecology` left without fields is removed instead of stored as `{}`, and the migration removes any stored empty `ecology`. A plant with no flowering months may keep a pollination (bamboos flower once every few decades): local data has 10 such plants (`Fargesia`, `Pseudosasa`, `Cenchrus clandestinus`, `Euphorbia leuconeura`).
  - **fifth review (2026-10-02)**:
    - **DDD**: identity is a value object, `PlantIdentity` (`name`, `scientificName`, `family`), with `update(changes)`, `toPrimitives` and `fromPrimitives`, like `PlantPhenology`. Its constructor trims `name.primary`, `scientificName` and `family`, rejects them blank (`400`) and drops empty aliases, so every plant built (create, load, update) meets the identity rules, not only `updateIdentity`. `plantIdentityMapper` and `IdentityDomain` are removed; `scientificName` is required in `IdentityPrimitives`.
    - **DDD**: `knowledge` is required in the Plant state (`knowledge: PlantKnowledge`). `Plant.create`, whose only job was to default it, is removed; the mappers load a plant stored without `knowledge` as `PlantKnowledge.empty()` (replaced on 2026-12-26: such a plant is a `500`, and `PlantKnowledge.empty()` is removed), and `Plant.updateKnowledge` compares like with like.
    - **migration**: it also stops on a missing or blank primary name, scientific name or family, which the Plant model now rejects when it loads a plant. Every local plant has them.
    - **contract**: `PATCH` documents that pollination `types` without an insect, bird or bat type drops the stored agents. The size limits of trimmed texts are measured after trimming.
    - **trimming**: the Zod schemas trim the texts they check and the value objects (`PlantIdentity`, `PlantKnowledge`) trim and validate them; `plantInputMapper.toChanges` no longer trims, it passes identity changes as sent.
    - **tooling**: `npm run typecheck` (`tsc --noEmit` over `tsconfig.json`) type-checks `tests/` too, which `build` (`tsconfig.prod.json`) and ts-jest do not; `check` and `full-check` run it.
  - **sixth review (2026-10-02)**:
    - **deployment order**: run `20261002120000-normalize-plant-knowledge` before the new code serves requests. The Plant model no longer loads the previous shapes (`pollination.type`, a single `season`, a missing `scientificName` fails with a `500`), and the previous code does not read the migrated ones (`types`, `seasons`). There is no dual-read window: with more than one instance, stop the old ones before migrating.
    - **DDD**: "trimmed and never blank" is one shared helper, `requiredText` (`shared/domain/utils`), used by `PlantIdentity`, `PlantKnowledge`, `RootSystem` and `PlantHarvest` instead of four copies.
    - `UpdatePlant` only looks up a family that changes: sending the current family (trimmed) does not query `FamilyRepository` again.
    - **migration**: it checks what the Plant model needs to load a plant, not the contract's size limits (text length, list items), which are request limits. A stored text or list beyond them still loads and is returned as stored.
  - **ecological traits (decided 2026-10-05)**:
    - **behavior change**: plants get `traits.ecological` with two optional booleans, `edible` and `toxic`, and `toxicityNotes` (Spanish text explaining the hazard: parts, doses, whether cooking reduces it), on create, `PATCH` (`null` removes a key), the response and the contract (`PlantEcologicalTraits`). It replaces the planned `edibility` + `toxicity` scale: the catalog data source, Plants For A Future, has an edibility rating but only free-text hazards, so a graded toxicity could not be filled. An absent key means "no data".
    - **listing**: `GET /plants` filters by `filter[edible][eq]` and `filter[toxic][eq]` (a new `boolean` DSL type, `eq` only). The match is exact: `toxic=false` never returns plants without data.
    - **migration** `20261005120000-plant-ecological-traits`: fills `traits.ecological` from a PFAF snapshot embedded in the file (lower-case scientific name → flags): `edible` from the edibility rating (`>= 1`), `toxic` and `toxicityNotes` from the "Known Hazards" text, read case by case (the notes summarize it in Spanish; a vague hazard gets notes but no `toxic`); cultivars and varieties take their species' values, a genus (`spp`) or an unlisted plant gets nothing. It only changes plants without `traits.ecological`, bumps `version` and the update metadata, and its `down` removes only the values it wrote.
- **Closed on 2026-12-26**:
  - **behavior change (decided 2026-09-27)**: creating a plant requires a non-empty `identity.name.primary`, `identity.scientificName`, `identity.family` and a `knowledge.rootSystem`; `null` is never accepted for them. Done for identity (Zod schema, OpenAPI, `PlantIdentity` constructor, 2026-10-02). Done for `knowledge.rootSystem` on 2026-12-26: `PlantKnowledge` requires it complete (type, depth and spread) when it is created, loaded and updated, and the contract and the output check of a full plant require `knowledge` with it. A plant loaded by hand without it answers `500`, with no logic of its own (accepted by the owner).
  - **migration**: no data fix was needed. The count of 2026-12-26 found 1889 plants in production, all with a complete root system. Identity is covered: the `normalize-plant-knowledge` migration stops on a missing or blank primary name, scientific name or family.
- **Dependencies**: Iteration 9.
- **Risks**: Breaking complex nested trait validation; loading legacy plants that lack the now-required fields.
- **Prompt for /speckit.specify**:
  ```text
  MIGRATE PLANTS ENDPOINTS TO ZOD
  WHY: Consolidating schemas prevents API contract drift for the core biological catalog.
  WHAT: Replace express-validator with Zod schemas for all Plant endpoints. Update related ATDD feature tests.
  ```

## Iteration 13: Migrate Families Endpoints to Zod

**Spec Module(s)**: [family.md](spec/modules/family.md), [validation.md](spec/modules/validation.md)

- **Status**: ✅ Delivered (2026-10-02)
- **Value delivered**: Secures taxonomy catalog endpoints with strict typing.
- **Definition of Done**: `express-validator` is retired for Families routes. Zod schemas are implemented.
- **Implementation notes**: `POST`, `GET /:idOrSlug` and `PATCH /:idOrSlug` validate with Zod schemas in `controllers/Families/requestSchemas.ts` through `validateRequest`; controllers read `getValidatedRequest`, and `UpdateFamilyController` no longer checks `idOrSlug` by hand. `routes/Family/reqSchemas.ts` is removed and the Families routes no longer use `validateBody` (`PATCH` order unchanged: `auth → isAdmin → requireIfMatch → validateRequest`). The listing keeps its query parser (Iteration 14). The schemas check shape (trimmed required text with the shared limits, new shared `requiredLongTextSchema`/`trimmedLongTextSchema`, bounded typed lists, strict `extra`); the rules live in the domain: the `Family` constructor trims and rejects blank required text, normalises `aliases`, `highlights` and `extra.subfamilies` with the new shared `uniqueTextList` (`shared/domain/utils`) and `extra` with `familyExtra`, so create, load and update apply the same rules. OpenAPI `Family`, `CreateFamily`, `UpdateFamily` (+ `UpdateFamilyExtra`, `FamilyTextList`, `FamilyHighlights`, `FamilyExtra`, `RequiredLongText`) and the `idOrSlug` parameter (`pattern: '\S'`) match. Pre-release check: no stored family fails the stricter rules (0 of 69 local families).
- **Behavior changes**:
  - creation trims required text and rejects whitespace-only values (`400`), as update already did.
  - validation messages no longer echo the submitted value; unknown fields are reported per path (`extra.<key>`, query keys) as `"Unknown field"`.
  - `extra: {}` on create is stored and returned as absent.
  - blank and repeated list entries (ignoring letter case) are dropped from `aliases`, `highlights` and `extra.subfamilies`, keeping the first occurrence.
  - `aliases` may be omitted on create (defaults to `[]`); it used to answer `400 "Family.aliases must be an array"`.
  - `PATCH {}` is a no-op (`200`, version unchanged) instead of `"Empty body is not allowed"`.
  - `GET /:idOrSlug` rejects query keys and body fields; a blank `idOrSlug` is a `400`.
  - contract: `aliases` and `extra` are no longer nullable (`aliases` is always returned).
- **Decision (2026-10-02)**: `highlights` and `extra.subfamilies` follow the alias rule (trim, drop blanks, drop case-insensitive repeats); duplicates are dropped silently, never rejected.
- **Proposal (from the Iteration 13 review, not yet decided; own PR)**: apply the family text-list rule to plant aliases. Today `PlantIdentity` only trims aliases and drops blank ones, so a plant can keep `"Tomate"` and `"tomate"` while a family cannot. To do it:
  - decide the proposal first: repeated aliases (ignoring letter case) are dropped silently, keeping the first occurrence, as in Families.
  - pre-release check: count stored plants whose `identity.name.aliases` repeat ignoring letter case. `PlantIdentity` also runs on load, so those repeats would disappear on the next write of the plant without any request asking for it; if any exist, add a data-fix migration (`migrate-mongo`) instead of relying on that.
  - domain: use `uniqueTextList(aliases, 'identity.name.aliases')` in the `PlantIdentity` constructor and in `update`; a non-string alias then fails with an `InvalidArgumentException` naming its index instead of a `TypeError`.
  - tests: unit tests for `PlantIdentity`, and a create and an update scenario in the Plants features with repeated aliases.
  - docs: `plant.md` (identity invariants and `updateIdentity`); in the OpenAPI, plant aliases point to the shared `ShortTextList`, so give them their own schema that states the rule, as `FamilyTextList` does.
- **Dependencies**: Iteration 9.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  MIGRATE FAMILIES ENDPOINTS TO ZOD
  WHY: Taxonomic updates require strict validation to maintain data integrity.
  WHAT: Replace express-validator with Zod schemas for all Family endpoints. Update ATDD tests.
  ```

## Iteration 14: Migrate Beds and Query DSL to Zod

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [query-dsl-contract.md](spec/modules/query-dsl-contract.md), [validation.md](spec/modules/validation.md), [api-layer.md](spec/modules/api-layer.md), [persistence.md](spec/modules/persistence.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-10-03)
- **Value delivered**: Completes the Zod transition, fully retiring `express-validator` and securing dynamic query parameters.
- **Definition of Done**: `express-validator` is removed from `package.json`. Beds and generic Query options (filters, pagination, sort) use Zod.
- **Implementation notes**:
  - **Listings**: `GET /plants` and `GET /families` validate `filter`, `sort` and `pagination` with `validateRequest` and a schema built by `apps/agroApi/shared/listQuerySchema.ts` from each resource's declared fields (`textField`, `identifierField`, `enumField`, `listField`, `rangeField`) and sortable keys; `listPlantsRequest` and `listFamiliesRequest` sit next to their controllers and their output is checked against `QueryOptions<PlantFilter|FamilyFilter>` at compile time. Values are typed by the field (trimmed text, UUID, enumeration, decimal, month), one operator per field, `limit` ≤ 100 (`LIST_LIMITS`), defaults page 1 / limit 25. The hand-written parsers (`apps/agroApi/query/`) and their registrations are removed.
  - **Plants**: `PlantQueryMapper` translates every declared operator (`identity` `eq`/`in`/`startsWith`/`endsWith`; `family`, `lifeCycle`, `sowingMethod` `in`; `lightType`, `rootSystem` `in`/`contains`/`startsWith`/`endsWith`), combining several `$or` clauses under `$and`; the literal-pattern rule of `MongoQueryTranslator` moved to the shared `textPatternCondition`. `PlantFilter.lightType`/`rootSystem` are `StringFilter`. Plants sort by the public keys `name` and `scientificName`, mapped to their stored paths by `MongoPlantRepository.toMongoSortField` (new hook in `MongoCrudRepository`).
  - **Plant indexes**: migration `20261003120000-plant-listing-indexes` rebuilds `plants_family_idx` and adds `plants_name_primary_idx` and `plants_scientific_name_idx`, all with the plant collation (`es`, strength 2); the `plants` block left `MongoCollectionIndexes.ts`. Checked with `explain` on the local database (1846 plants): `IXSCAN` for the family filter and both sorts, no in-memory `SORT`.
  - **Beds**: every route validates with `controllers/Beds/requestSchemas.ts` through `validateRequest`; controllers read `getValidatedRequest` and lost their manual id checks; `routes/Bed/reqSchemas.ts` is removed. New `BedName` value object (trimmed, never blank) used on create, rename and load. `UpdateBed` touches only the fields sent, so `{}` is a no-op.
  - **`If-Match`**: `apps/agroApi/shared/versionTags.ts` holds `setVersionETag`, `ifMatchSchema` (RFC 9110 entity-tag list → expected versions) and `getExpectedVersions`; `requireIfMatch` keeps the `428`/`400` split; `ensureVersion` and the five versioned use cases take a list of versions.
  - **Legacy removed**: `validateReqSchema`, `validateBody` and the `express-validator` dependency.
  - OpenAPI: per-resource listing parameters (`PlantListFilter`, `FamilyListFilter`, `PlantListSort`, `FamilyListSort`, `ListPagination`), `Bed`/`CreateBed`/`UpdateBed`, `BedId` and `IfMatch` match the behaviour.
- **Behavior changes**:
  - listings answer `400` (at the offending path) for unknown query keys and pagination keys, fields a resource does not expose (`filter[password]`; on plants `aliases`, `strategicBenefits`), operators outside the DSL (`regex`) or the field's type (`filter[name][hasAny]`, `filter[family][contains]`, range comparisons such as `filter[spacingCm][lte]`), no operator or more than one operator on a field, blank values, values of the wrong type (`filter[soilPh][eq]=abc`, `filter[lifeCycle][eq]=yearly`, `filter[sowingMonths][has]=13`, a non-UUID `id` or `family`), `pagination[limit]` above 100 or non-whole `page`/`limit`, sort directions other than `asc`/`desc`, undeclared sort keys, the JSON-string `sort` form and the stored paths as plant sort keys.
  - `has` matches by membership (`filter[aliases][has]=rose`, `filter[sowingMonths][has]=3`); text values are trimmed before matching; plant filters that were ignored now filter; `in` with several values works; plants sort by `sort[name]` and `sort[scientificName]`.
  - Beds: `name` is trimmed and never blank; unknown body fields (`userId`, `plantInstances`), any query parameter and a body on read, list or delete answer `400 "Unknown field"`; dimensions must be JSON numbers; `POST {}` lists each missing field; `PATCH {}` answers `200` with the version unchanged; `UpdateBed` lists `name`, `width`, `height`, `depth` and no longer `plantInstances`; errors no longer echo the submitted value.
  - `If-Match` on beds, plants and families: lists (`"2", "3"`) are accepted; weak tags (`W/"3"`) and tags the API never emits (`"abc"`, `"-1"`) answer `412` instead of `400` (`404` still wins for a missing resource). This reverses the "weak tag or list → `400`" rule of the If-Match feature spec.
- **Proposal (from the Iteration 10 review, not yet decided; out of scope here)**: return domain validation errors in the per-field `ApiErrorResponse` shape. Since Iteration 10 password strength is checked only by `PlainPassword`, so a weak password answers `400` with a top-level `message` such as `"<PlainPassword> must include at least one digit"`, while schema errors come per field (`errors.password`). The client gets two error shapes, and the message exposes an internal class name. Option: let value objects raise `InvalidArgumentException` with the field it applies to and a client-facing message, and have `errorHandler` map it to `errors.<field>`. It changes the body of every domain `400`, so update the features and the OpenAPI examples together.
- **Proposal (not yet decided)**: indexes for `beds` (owner lookups by `userId`), declared in a migration.
- ~~**Proposal**: move the remaining start-up indexes (`users`, `families`) from `MongoCollectionIndexes.ts` to migrations; decide on the undeclared `plants_scientificName_unique` index.~~ Resolved in Iteration 17: the start-up indexes moved to migration `20261003130000-account-family-unique-indexes`, and the undeclared case-sensitive index was replaced by the declared, case-insensitive `plants_scientific_name_unique` (migration `20261003131000-plant-scientific-name-unique`).
- **Proposal (from the Iteration 14 review, not yet decided; own PR)**: text search that scales with the catalogue. `contains`, `startsWith` and `endsWith` become case-insensitive `$regex` (`$options: 'i'`), which no B-tree index can seek (not even a collated one, and not even with a `^` anchor): Mongo scans the whole index or the collection. That is fine at today's volume, so nothing changes yet. To do it:
  - measure first: `explain` on `GET /plants?filter[name][contains]=…` and `startsWith` over a seeded catalogue, and set the response time (or document count) at which the change is due.
  - choose the replacement: a `$text` index (word matching, not substrings, so `contains` would change meaning), a stored lower-cased copy of each name searched with an anchored, case-sensitive `^` regex (keeps `startsWith` on an index; `contains`/`endsWith` still scan), or Atlas Search (needs Atlas).
  - any choice that changes what `contains` matches is a Query DSL contract change: update `query-dsl-contract.md`, OpenAPI and the features together.
- **Dependencies**: Iteration 12, Iteration 13.
- **Risks**: Dynamic filter validation using Zod records can be tricky to type correctly.
- **Prompt for /speckit.specify**:
  ```text
  MIGRATE BEDS AND QUERY DSL TO ZOD
  WHY: Query parameter validation must be strict to prevent malformed operators reaching the database.
  WHAT: Implement Zod validation for Bed endpoints and generic Query DSL options. Completely remove express-validator.
  ```

## Iteration 15: Automate Awilix Dependency Injection

**Spec Module(s)**: [api-layer.md](spec/modules/api-layer.md)

- **Status**: ✅ Delivered (2026-10-03)
- **Value delivered**: Eliminates verbose DI registration boilerplate, preventing composition-root errors during scaling.
- **Definition of Done**: Manual `container.ts` class registrations are replaced with dynamic directory scanning using Awilix `asClass` registration in `PROXY` mode with `strict: true`.
- **Implementation notes**:
  - Scanning discovers all components in `Contexts/**/application/useCases/`, `apps/agroApi/controllers/**/`, `Contexts/**/infrastructure/persistence/**/`, `Contexts/shared/plugins/`, and `shared/infrastructure/persistence/**/`.
  - Exactly 7 explicit values retained: `db`, `DBClient`, `appVersion`, `logger`, and the 3 persistence mappers.
  - Fail-fast validation with `ContainerWiringError` catching unrecognized classes and duplicate registration names before container boot.
  - Guarded by comprehensive wiring test in `tests/apps/agroApi/container.test.ts` verifying all registrations against TypeScript `ContainerCradle` properties and checking resolution of all singletons and scoped components.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  AUTOMATE AWILIX DI AUTO-WIRING
  WHY: Maintaining a massive manual registry of classes in `container.ts` is error-prone and hard to scale.
  WHAT: Refactor `container.ts` to utilize dynamic directory loading via Awilix, mapping interfaces to classes through naming convention rules.
  ```

## Iteration 16: Modularize Cucumber ATDD Step Definitions

**Spec Module(s)**: [testing.md](spec/modules/testing.md)

- **Status**: ✅ Delivered (2026-10-03)
- **Value delivered**: Improves test suite execution speed and resolves state cross-contamination.
- **Definition of Done**: Step files are split into bounded contexts. Execution state is strictly encapsulated inside Cucumber World (`this`).
- **Implementation notes**:
  - The 1,781-line `controller.steps.ts` is split into 12 `*.steps.ts` files (4 bounded contexts + CORS + 7 shared files named by purpose), each under 400 lines; helpers live behind `step_definitions/utils/index.ts`. Step wording is unchanged.
  - Per-scenario state lives on a fully typed `AgroWorld` (no index signature); per-run resources are built once and read through a read-only `suite()` registry. The login step no longer overwrites the start-up user token.
  - `cucumber.mjs` is the single loading config (`*.steps.ts` glob) and runs scenarios in random order, printing the seed (`npm run test:features -- --order random:<seed>` reproduces it).
  - A `no-restricted-syntax` lint rule rejects module-level `let`/`var` under `step_definitions/`.
  - One scenario (`Auth/update-password.feature`, _Fail when old password is incorrect_) only passed thanks to the leaked login token; its login now uses the password the Background registers.
- **Dependencies**: None.
- **Risks**: Flaky test failures during rewrite.
- **Prompt for /speckit.specify**:
  ```text
  MODULARIZE ATDD STEP DEFINITIONS
  WHY: Global test state variables in step definitions cause flaky cucumber runs and state leakage.
  WHAT: Move global variables to Cucumber World (`this`). Split massive step files into context-specific files.
  ```

## Iteration 17: Integrate Formal Schema Migrations (migrate-mongo)

**Spec Module(s)**: [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered (2026-10-03)
- **Value delivered**: Establishes robust, traceable, and versioned database schema transformations.
- **Definition of Done**: `migrate-mongo` is configured. Programmatic collection index creation is removed from repository startup routines.
- **Implementation notes** (see persistence.md Sec. 5.7):
  - **Indexes only in migrations**: `MongoCollectionIndexes.ts`, `MongoClientFactory.ensureIndexes` and the `IndexConfig`/`CollectionIndex` interfaces are removed; opening a connection only connects (unit test with a mocked driver). Migration `20261003130000-account-family-unique-indexes` declares `users_email_unique`, `users_username_unique` and `families_slug_unique` with their previous names and options, so existing databases pass unchanged.
  - **Plant scientific names unique ignoring case**: migration `20261003131000-plant-scientific-name-unique` replaces `plants_scientific_name_idx` (sort) and the undeclared `plants_scientificName_unique` (case-sensitive) with one index, `plants_scientific_name_unique` (unique, collation `es`/2), that also serves the listing sort. It looks for repeated names before dropping anything. Soft-deleted plants keep their name reserved.
  - **Flat folder**: migrations moved unchanged from `migrations/1.0.0/` to `migrations/scripts/`; the runner no longer reads the `package.json` version. The `Dockerfile` ships `migrations/scripts/*.js` in the production image (before, start-up there failed: the folder was missing).
  - **Lock**: `migrate-mongo`'s built-in lock is on (`changelog_lock`, TTL 300 s, fixed). A second instance starting while migrations run fails fast and is restarted by the orchestrator.
  - **Duplicates**: migrations stop naming the collection and index and never change data. `MongoCrudRepository.updateWithDiff` maps a duplicate key to `409` like create does.
- **Behavior changes**:
  - `PATCH` to a value that breaks a unique index (family slug, plant scientific name) answers `409` instead of `500`.
  - Creating or updating a plant with a scientific name already used, ignoring letter case, answers `409` in every environment (before, only where the undeclared index existed, and case-sensitively).
  - Start-up fails with `Could not migrate up, a lock is in place.` while another instance holds the migration lock.
- **Proposal (not yet decided)**: a repeated email on `POST /auth/register` answers `400` (registration check) while every other duplicate answers `409`; align it to `409`. Public behaviour change: update the feature and OpenAPI together.
- **Proposal (not yet decided)**: a unique index on `changelog.fileName`, so two instances passing the lock's check-then-insert window in the same instant fail fast instead of relying on re-runnable migrations.
- **Proposal (found while validating Iteration 17, not yet decided)**: `docker build` fails in the build stage (`npm run build` → `build:validate-routes` needs `PORT`, and `.env` is excluded by `.dockerignore`); it fails the same way on `develop`. Give the route validation the variables it needs at build time (or stop it from loading the env config) so the production image can be built. With the variables set, the image ships exactly the five migrations.
- **Proposal (not yet decided)**: a rollback command (e.g. `npm run migrate:down`, reusing `buildMigrationsConfig`) so each migration's `down` step can be run without manual work.
- **Dependencies**: None.
- **Risks**: Potential index deletion during deployment if migrations are misconfigured.
- **Prompt for /speckit.specify**:
  ```text
  INTEGRATE FORMAL SCHEMA MIGRATIONS
  WHY: Declaring indexes programmatically at repository startup creates race conditions and lacks schema version traceability.
  WHAT: Integrate `migrate-mongo`, write first migration scripts for active indexes, and purge index creation from repository boot.
  ```

## Iteration 18: Implement CQRS Read-Only Bypass for Catalog

**Spec Module(s)**: [architecture-boundaries.md](spec/modules/architecture-boundaries.md), [validation.md](spec/modules/validation.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-10-03)
- **Outcome**: the four catalog `GET` routes read through `PlantReadRepository` / `FamilyReadRepository` (inclusion projection, shared `MongoPageQuery` paging) and send a plain read view checked by strict Zod response schemas (strip mode; a failure logs every failing id and answers `500`). The contract publishes `FamilySummary` and the `oneOf` family relation (`PlantIdentityView`); the API keeps sending the plain id until Iteration 19. Write routes keep their bodies; `PATCH /families/{idOrSlug}` no longer calls the read use cases to turn a slug into an id: `UpdateFamily` takes `idOrSlug` and loads the aggregate once, by id (UUID) or by slug, through `FamilyRepository`.
- **Contract finding**: GET bodies already sent `metadata` (plants and families) and plant `status`/`deletedAt`, which the OpenAPI schemas never declared. They are now declared as read-only response fields, so bodies stay identical and the strict check keeps them.

- **Value delivered**: Optimizes read latency by skipping heavy domain aggregate hydration for public endpoints.
- **Definition of Done**: GET endpoints for Plants and Families bypass aggregate hydration, returning plain DTOs validated by Zod Unions. Responses must comply with the polymorphic populated schemas (`oneOf`) defined in `openapi.md`.
- **Dependencies**: Iteration 12, Iteration 13.
- **Risks**: Field leakage if Zod schemas do not strictly filter output properties.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT CQRS READ-ONLY BYPASS FOR CATALOG
  WHY: Hydrating full domain aggregates for read-only listings adds CPU and memory overhead.
  WHAT: Allow GET pathways for Plants/Families to bypass aggregate hydration. Validate responses using strict Zod schemas supporting union types and polymorphic oneOf relations.
  ```

## Iteration 19: Support JSON:API Sparse Fields in Query Parser

**Spec Module(s)**: [query-dsl-contract.md](spec/modules/query-dsl-contract.md), [api-layer.md](spec/modules/api-layer.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered. The catalog reads accept `fields[…]` and `include=family`.
- **Value delivered**: Reduces network payload sizes by allowing clients to request specific fields and relations.
- **Definition of Done**: The catalog read schemas (listings and single reads of Plants and Families) accept and normalize JSON:API `include` and `fields[type]` parameters into the query options, and the read paths apply them: only the requested top-level fields are read and sent, and `include=family` embeds the `FamilySummary` published in Iteration 18. (The original wording named `GenericQueryParser`, removed in Iteration 14; corrected 2026-10-04.)
- **Dependencies**: Iteration 14 (strict listing schemas), Iteration 18 (catalog read repositories, `FamilySummary` contract).
- **Outcome**: The four catalog `GET` routes accept `fields[plants]` / `fields[families]`. The schemas trim the list, drop repeats and keep the declared order, and `id` is always sent. The read repositories narrow their projection, so fields that were not asked for are never read. On the plant routes, `include=family` embeds `{ id, name, slug }` with one `families` read per page, through the `FamilySummaryReader` port that Plants owns; a family that is not found keeps the plain id. A single read that uses either parameter sends no `ETag`, so it never answers `304`. The contract adds `PlantFields`, `FamilyFields`, `PlantInclude`, `PlantFieldset` and `FamilyFieldset`. Measured on 100 plants: the `fields[plants]=identity` page is 11.9% of the full page, and `include=family` takes a median of 13.3 ms.
- **Contract correction (2026-12-26)**: the contract now names `slug` and `likesCount` among the fields of `fields[plants]`, declares `slug` in `PlantFieldset` and requires it in `Plant`. The API already accepted and sent both fields, so its responses do not change.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  SUPPORT JSON:API SPARSE FIELDS IN QUERY PARSER
  WHY: Fetching full entities when only a few fields are needed wastes bandwidth.
  WHAT: Update the query parser to extract and normalize JSON:API `include` and `fields` parameters into the QueryOptions model.
  ```

## Iteration 19b: Expose Primary Plant Image as a First-Level Field

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [query-dsl-contract.md](spec/modules/query-dsl-contract.md), [api-layer.md](spec/modules/api-layer.md), [persistence.md](spec/modules/persistence.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered
- **Value delivered**: Plant listings show one picture per plant without downloading the whole `knowledge` section, which was 87.5% of a 25-plant page (89,983 B against 12,439 B without it).
- **Definition of Done**: `Plant` exposes a read-only, non-null `image` (`{ url, title?, source? }`) derived from the first `knowledge.resources` entry of type `image` in stored order. Every plant has at least one image resource: create requires one, and an update cannot remove the last one (`400` at `knowledge.resources`). It is selectable in `fields[plants]` on both plant reads and is part of the full read. A read that selects `image` without `knowledge` fetches only that first image resource from MongoDB (a computed `image` key in the projection: `$first` of `$filter` with `limit: 1`). Create and update reject `image`. No new storage or migration. (Added 2026-10-10 as a follow-up of Iteration 19, outside the original plan.)
- **Dependencies**: Iteration 18 (catalog read repositories), Iteration 19 (sparse fieldsets).
- **Risks**: MongoDB rejects `$elemMatch` projections on nested fields such as `knowledge.resources` (checked on 7.0), so the first image is selected with an aggregation expression; `$filter` with `limit` needs MongoDB 5.2 or later. The read side (expression) and the write responses (`PlantKnowledge.primaryImage()`) apply the same rule in two places; an integration test keeps them equal.
- **Out of scope**: response compression (gzip/br) for the whole API, a `primary` flag on resources, and filtering or sorting by image.
- **Outcome**: `Plant` and `PlantFieldset` carry a read-only, non-null `image` (`PlantImage` in the contract), selectable with `fields[plants]=image` on both plant reads and always sent in full reads and in the `POST`/`PATCH` responses. The read projection computes it (`$first` of `$filter`, `limit: 1`), so a fieldset with `image` and without `knowledge` never reads the rest of `knowledge`; write responses derive it with `PlantKnowledge.primaryImage()`, and a repository integration test keeps both equal. Writes that send `image` answer `400` through strict body validation. During the iteration, product confirmed that every plant has an image (2026-10-10, asked by the frontend): the `Plant` aggregate now rejects knowledge without an image resource, `CreatePlant` requires `knowledge.resources`, and `image` is no longer nullable. The local catalog already met the rule (1,846 plants, all active, none deleted), so no migration was needed. Measured once on the local catalog (1,846 plants), a 25-plant page with `fields[plants]=identity,traits,image,status` is 16,604 B against 87,849 B with `knowledge` instead of `image`: 18.9% (target ≤ 20%). Response compression stays a separate transport decision. The contract assertion library moved to `pure-openapi-assert` v2.0.0, which applies OpenAPI 3.0.3 `nullable` strictly and ignores keywords next to a `$ref`: that is how the first nullable `image` schema was caught, and `PlacePlantInstance.growthStatus` now wraps its `$ref` in `allOf` so its `default: planted` is not ignored. After review (2026-10-11): `plantPersistenceMapper.fromMongoDocument` turns a domain exception on a stored plant into a `500`, so a plant broken outside the API no longer answers a misleading `400` at `knowledge.resources` to a delete or to a crop placed next to it; and the listing projection matches the image type with a regex, because under the case-insensitive plant collation `$eq` also took `Image` (caught by the repository parity test). Also from that review, `knowledge.resources[].type` became a closed enum (`image` | `article` | `video`, `PlantResourceType` in the contract): an open label let a client store `Image`, which then failed the image rule with a confusing `400`. The local catalog only held those three lowercase values (3,929 articles, 1,846 images, 163 videos), so no migration was needed.
- **Proposal (from the Iteration 19b review, not yet decided; own PR)**: MongoDB collection validators, so writes that skip the API (a manual insert, a seeder) cannot break domain rules, starting with the plant image rule (`{ 'knowledge.resources': { $elemMatch: { type: 'image' } } }`) and later the whole stored shape with `$jsonSchema`. Blocked on separate migration credentials: `collMod` needs `dbAdmin`, and migrations run at start-up with the API user, which should stay `readWrite`. Tried and dropped in 19b for that reason: it would have raised the API's runtime privileges. Tests that store broken documents on purpose would then need `bypassDocumentValidation` (a `restore`/`dbOwner` privilege) on the test user.
- **Prompt for /speckit.specify**:
  ```text
  EXPOSE PRIMARY PLANT IMAGE AS A FIRST-LEVEL FIELD
  WHY: Listings need one picture per plant but must request the whole knowledge section to get it.
  WHAT: Add a read-only `image` field to Plant, derived from the first image resource, selectable in fields[plants].
  ```

---

# Phase 1: Spatial Engine Prep

## Iteration 20: Extract PlantInstance into Standalone Collection

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [bed.md](spec/modules/bed.md), [modules-map.md](spec/modules/modules-map.md)

- **Status**: ✅ Delivered
- **Value delivered**: Resolves database size limits and enables efficient spatial queries by breaking the embedded document anti-pattern.
- **Definition of Done**: `PlantInstances` are extracted from the `Bed` aggregate into a standalone `plant_instances` collection with its own repository. Crucially, position coordinates are defined as optional/nullable from day one inside schemas, mappers, and domain entities to prevent breaking database changes when implementing Nurseries.
- **Implementation notes**: The data migration for crops embedded in `beds.plantInstances` was dropped on purpose: when this iteration shipped (2026-10-10) no environment, dev or production, held any bed or crop, so there was nothing to move. Migration `20261005140000-create-plant-instances-collection.js` only creates the collection and its indexes, and the Bed mappers ignore the legacy field.
- **Dependencies**: Iteration 17.
- **Risks**: Breaking legacy spatial validation logic during extraction.
- **Prompt for /speckit.specify**:
  ```text
  EXTRACT PLANTINSTANCE INTO STANDALONE COLLECTION
  WHY: Embedding crop records inside Beds restricts direct querying and prevents efficient spatial checks.
  WHAT: Extract PlantInstance into its own aggregate, collection, and repository, designing the position field as optional/nullable. Write a migrate-mongo script for existing embedded data.
  ```

## Iteration 21: Standardize Soft Deletion on Plant Aggregate

**Spec Module(s)**: [plant.md](spec/modules/plant.md)

- **Status**: ✅ Delivered. The stored value of a removed plant is `DELETED`.
- **Value delivered**: Prepares the unified soft-deletion contract before building complex time-travel spatial engines.
- **Definition of Done**: `Plant` aggregate uses `status: 'active' | 'removed'` and `deletedAt: Date | null`.
- **Dependencies**: None.
- **Risks**: Breaking ATDD tests asserting old boolean properties.
- **Prompt for /speckit.specify**:
  ```text
  STANDARDIZE SOFT DELETION ON PLANT AGGREGATE
  WHY: Inconsistent soft-deletion schemas make analytics error-prone.
  WHAT: Refactor Plant aggregate to use a unified status field ('active'|'removed') and a deletedAt timestamp.
  ```

## Iteration 22: Standardize Soft Deletion on Bed and PlantInstance

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [bed.md](spec/modules/bed.md)

- **Status**: 🟡 Partial. Beds and crops are soft-deleted, but the schema is not unified: `Bed` keeps `deleted`, and `PlantInstance` uses `instanceStatus` and `removedAt`.
- **Value delivered**: Completes the unified soft-deletion contract across all core aggregates.
- **Definition of Done**: `Bed` and `PlantInstance` use the unified `status` and `deletedAt` schema.
- **Dependencies**: Iteration 20, Iteration 21.
- **Risks**: Breaking existing use cases that query using old legacy statuses.
- **Prompt for /speckit.specify**:
  ```text
  STANDARDIZE SOFT DELETION ON BED AND PLANTINSTANCE
  WHY: All spatial entities must follow the exact same soft-deletion contract for the time-travel engine to work correctly.
  WHAT: Refactor Bed and PlantInstance to use the unified status ('active'|'removed') and deletedAt timestamp fields.
  ```

## Iteration 23: Add Optimistic Concurrency Control (Version) to Bed

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered
- **Value delivered**: Prepares the Bed for transactional locking to prevent spatial race conditions.
- **Definition of Done**: A `version` property is added to `Bed`. Write operations increment the version.
- **Implementation notes**: Delivered with a wider scope than planned. OCC lives in `MongoCrudRepository.updateWithDiff`, so it applies to Bed, Plant and Family. The client supplies the version it is modifying with `If-Match` (required on `PATCH` bed/plant/family and `DELETE` bed/plant; missing → `428`, malformed → `400`) and reads it from a strong `ETag` on single-resource responses. Use cases check it with `ensureVersion` after the existence check; an outdated version is rejected with `412` (`DomainStaleVersionException`), and `409` is kept for business rules. Existing documents are backfilled by migration `1.0.0/20260927120000-add-aggregate-version.js`. See persistence.md Sec. 4.3.
- **Technical debt**:
  - ~~`migrations/index.ts` sets `migrationsDir` to `migrations/${package.json version}`, so a new database started on a later version would skip earlier migration folders.~~ Resolved in Iteration 17: every migration lives in the flat `migrations/scripts/` folder.
  - SC-005 (no extra DB round trip on the success path) is only verified structurally (call counts in unit tests); end-to-end latency is covered by the "Verify Latency Budgets" item below.
  - ~~The constitution still asks for Mongo Memory in unit tests~~ Resolved in constitution 1.6.0 (2026-10-03): unit tests do no IO and may fake external libraries and drivers; repository tests use the Docker MongoDB test database; acceptance tests apply every migration. Still open: the constitution asks for `feature/<issue-id>-…` branch names while practice uses speckit `NNN-…` branches; it should be amended to match.
- **Follow-up — Verify Latency Budgets**: measure the constitution's 150 ms write / 100 ms read budgets end to end (e.g. autocannon or k6 against the Docker stack) and run the check in CI.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  ADD OPTIMISTIC CONCURRENCY CONTROL TO BED
  WHY: Concurrent crop placements in the same bed can cause overlapping errors if not locked.
  WHAT: Add a version property to the Bed aggregate. Ensure aggregate updates increment this version for OCC.
  ```

## Iteration 24: Wrap Cross-Aggregate Mutations in ACID Transactions

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [plant-instance.md](spec/modules/plant-instance.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered
- **Value delivered**: Guarantees atomic spatial placements across decoupled collections.
- **Definition of Done**: Standalone `PlantInstance` creations and associated `Bed` version increments execute atomically inside a MongoDB `ClientSession`. Deleting a bed and soft-deleting its active crops run in the same transaction: before this iteration `DeleteBed` wrote the bed first and the crops second, so an infrastructure failure between them could leave active crops in a deleted bed.
- **Dependencies**: Iteration 20, Iteration 23.
- **Risks**: Transactions require MongoDB Replica Sets, which must be perfectly configured in development.
- **Decided in Iteration 20**: placing, moving or removing a crop raises the `Bed` version through an internal conditional write (`BedRepository.conditionalIncrementVersion`). Those endpoints do not take the bed version in `If-Match`, so a concurrent bed change answers `409` (`DomainConflictException`) instead of `412`, which would report a precondition the client never sent (RFC 9110 §15.5.13). The raise runs after every rule has passed; a crop id already taken still fails after it, which this iteration's transaction resolves. See bed.md Sec. 7.2.1.
- **Implementation notes**: Use cases depend on a driver-free `UnitOfWork` port (`run(work)`, `Contexts/shared/application/interfaces`). They do every read and rule check first and only write inside `work`. The `MongoUnitOfWork` adapter runs `work` in a multi-document transaction (`snapshot` reads, `majority` writes, primary) and shares the session with repositories through an `AsyncLocalStorage` (`MongoSessionContext`), so repository interfaces did not change; `MongoRepository.sessionOptions()` forwards it to every driver call. Four units: placing a crop (bed raise + insert), moving a crop (bed raise + crop write; a details-only edit stays outside), removing a crop (bed raise + crop write) and deleting a bed (bed write + all crops removed). Retry budget: 3 attempts in total, shared between whole-unit retries (`TransientTransactionError`) and commit retries (`UnknownTransactionCommitResult`), no backoff; a `run` inside an active unit joins it. Exhausted write conflicts answer `409`, other exhausted transient errors `500`. The HTTP contract did not change. A taken crop id now leaves the bed `ETag` unchanged. Rollback is proven by integration tests on Docker MongoDB; the four operations are checked against the 150 ms write budget (median of 10 runs, bed deletion with 200 crops). See persistence.md Sec. 5.9.1 and bed.md Sec. 7.2.2.
- **Prompt for /speckit.specify**:
  ```text
  WRAP CROSS-AGGREGATE MUTATIONS IN ACID TRANSACTIONS
  WHY: Because PlantInstances and Beds are in separate collections, mutations must be atomic to preserve OCC locks.
  WHAT: Update use cases handling crop placement to wrap repository saves inside MongoDB ACID transaction sessions.
  ```

## Tooling: Faster Test Suite

**Spec Module(s)**: [testing.md](spec/modules/testing.md)

- **Status**: ✅ Delivered (branch `028-faster-test-suite`, requested by the maintainer; not a numbered iteration because it changes no product behaviour)
- **Value delivered**: The pre-PR run (`npm test`) drops from ~160 s to under 45 s with the same tests, coverage files and contract checks, and leaks fail the run instead of being hidden by `--forceExit`.
- **Definition of Done**: `test:unit` runs in parallel with coverage and without `--detectOpenHandles` / `--forceExit`; a per-file leak guard and a main-process watchdog fail the run naming `npm run test:unit:leaks`; Jest projects `no-db` and `db` (`*.db.test.ts`) can run alone, `no-db` without Docker; database tests build only the components they use (`createDbTestContext`) and the reset empties collections concurrently; the logger writes no files and is silent under `NODE_ENV=test` unless `TEST_LOGS=1`; tests hash passwords with bcrypt cost 4.
- **Dependencies**: Iteration 24 (the transaction tests keep their 150 ms write budget under parallel runs).
- **Risks**: `process.getActiveResourcesInfo()` is still experimental in Node 22; a type that is not a leak is ignored in one place with a comment.

## Tooling: Run the Test Suite Once in CI

**Spec Module(s)**: [testing.md](spec/modules/testing.md)

- **Status**: ✅ Delivered (branch `150-single-test-run-in-ci`, requested by the maintainer; not a numbered iteration because it changes no product behaviour)
- **Value delivered**: From a branch to production, the CI runs the whole suite 3 times instead of 9, with the same tests, and a new push cancels the run of the previous one.
- **Problem**: The `Build` workflow ran for the push and again for the pull request, and SonarCloud repeated the suite only to get the coverage of Jest. The same happened after each merge.
- **Definition of Done**:
  - The suite runs once per pull request and once per change of `develop`, as a safety net. It does not run after a merge to `main`, whose pull request has just run it.
  - Jest and Cucumber run in parallel, and SonarCloud reads the coverage of that Jest run.
  - The `SonarQube` check fails when the quality gate of SonarCloud fails. Before, it only said that the analysis had run.
  - The third-party actions are pinned to a full commit SHA, with the version in a comment. A new version is a manual change.
  - The required checks keep their names, and `build` fails if any of the jobs it waits for did not succeed.
  - Nobody can force push to `develop`.
- **Dependencies**: Tooling: Faster Test Suite.
- **Risks**: The deployment does not wait for the CI, so the run on `develop` warns about a problem and does not stop it.

## Tooling: Unit Tests on Vitest and a Faster CI

**Spec Module(s)**: [testing.md](spec/modules/testing.md)

- **Status**: ✅ Delivered (branch `181-vitest`, requested by the maintainer; not a numbered iteration because it changes no product behaviour)
- **Value delivered**: A pull request waits less for its checks, and the local run takes less time, with the same tests and the same guards.
- **Problem**: The unit tests were the slowest job of the CI. Splitting them between machines was not possible with Jest, because joining the coverage of its parts gave branches as uncovered that an undivided run covers.
- **Definition of Done**:
  - Every unit and database test runs on Vitest, and no dependency or setting of Jest is left.
  - The CI splits the unit tests and the acceptance tests between machines. The joined coverage of the unit tests is equal to that of an undivided run, and it is the one that SonarCloud reads.
  - The guards stay: a file that leaves something open, a run that does not end, a real connection in a no-db test and a stopped database still fail with their message.
  - The required checks keep their names, and `build` fails if any part did not succeed.
  - The refusal to connect to a hosted database during the tests has its own test.
  - The MongoDB clients no longer pass the `os` adapter that only Jest needed.
- **Dependencies**: Tooling: Run the Test Suite Once in CI.
- **Risks**: Vitest counts lines and branches in another way, so the coverage of before and after cannot be compared figure by figure.

## Tooling: SonarCloud Issues Cleanup

**Spec Module(s)**: [testing.md](spec/modules/testing.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered (branch `029-sonarcloud-issues-cleanup`, requested by the maintainer; not a numbered iteration because it changes no product behaviour)
- **Value delivered**: Resolves 50 static analysis and maintainability findings across CI workflows, application use cases, value objects, test suites, and schema migrations. Standardizes intentional suppression rules in version control and eliminates implicit package install hooks in CI.
- **Definition of Done**:
  - CI install steps in `.github/workflows/build_matrix.yml` and `.github/workflows/sonar_check.yml` execute `npm ci --ignore-scripts` to eliminate supply-chain risk from arbitrary lifecycle scripts; any tool requiring its install hook receives an explicit, named `npm rebuild <pkg>` step.
  - Bed query use cases (`GetBedById` and `ListUserBeds`) take an optional `options?: BedReadOptions` argument instead of a shared object literal default.
  - Live code maintainability findings resolved: constant `Set` lookups (`Pollination`), simplified value object boolean checks (`PlantKnowledge`), optional chaining in crop coordinates (`UpdatePlantInstance`), `String.raw` for escaped regex templates (`versionTags`, `escapeRegex`), `startsWith` in component scanner (`componentRoles`), and parallel imports/asset copies (`scripts/copy-assets.ts`, `scripts/validate-routes.ts`, `registerRoutes.ts`, `scanComponents.ts`).
  - Intentional findings are documented in version control: order-dependent loops retain sequential execution with line-scoped `// NOSONAR: <reason>` annotations, and empty component-scanner fixture shells are scoped via `sonar.issue.ignore.multicriteria` in `sonar-project.properties`. No `sonar.exclusions` or suppressions under `src/`.
  - The five never-deployed migrations (`20260927120000-add-aggregate-version.js`, `20261002120000-normalize-plant-knowledge.js`, `20261003120000-plant-listing-indexes.js`, `20261003130000-account-family-unique-indexes.js`, `20261005140000-create-plant-instances-collection.js`) are corrected in place. Because these migrations were never released to production or staging environments, in-place corrections preserve clean migration history without violating the rule against modifying deployed historical migrations.
- **Dependencies**: Tooling: Faster Test Suite.
- **Risks**: Migrations that now run independent indexes or collections concurrently can leave a different partial state after a failure (other operations may still finish). Accepted because migrate-mongo does not mark a failed migration as applied and every operation is safe to repeat, so a retried `up` reaches the same final state. Behaviour was checked with the unit, migration and acceptance suites and by running the old and new migrations side by side on copies of the local database (same collections, indexes and documents after `up`, a second `up` and `down`).

## Tooling: Shift-Left SonarJS via ESLint

**Spec Module(s)**: [testing.md](spec/modules/testing.md)

- **Status**: ✅ Delivered (2026-11-15, commit `9f0f1b23`), onboarded with option A: the `recommended` ruleset at `error` from day one, the existing findings fixed in the same change. Requested by the maintainer on 2026-11-14. Not a numbered iteration because it changes no product behaviour. The rules of AGENTS.md that ESLint can check are taken further by **Tooling: Lint the Project Conventions**.
- **Value delivered**: Moves SonarJS code-smell and bug detection into the local/CI ESLint pass (`npm run lint`, `check`, `full-check`), so findings surface inside the PR instead of on the SonarCloud web UI after the fact. Removes the recurring need to open separate alignment branches to drain accumulated findings (the reactive counterpart of this is **Tooling: SonarCloud Issues Cleanup**).
- **Scope and boundary (important)**: `eslint-plugin-sonarjs` is **not** the full SonarQube/SonarCloud engine. It reimplements the JS/TS **code-smell and bug** rules (cognitive complexity, duplicate/collapsible branches, dead code, redundant boolean/collection usage…). It does **not** cover test coverage, project-wide duplication, taint/security hotspots, or several security-category rules that live in the Sonar analyzer. SonarCloud therefore stays in CI for those; this change only shifts the rules ESLint can enforce locally.
- **Compatibility**: `eslint-plugin-sonarjs@4.x` (latest `4.2.2`) declares `peerDependencies.eslint: ^8 || ^9 || ^10` and ships a flat-config `recommended`, so it drops into the repo's ESLint 10 flat config (`eslint.config.cjs`) without the `FlatCompat` shim.
- **Open decision (resolve during implementation)**: how to onboard the `recommended` ruleset, since it will light up existing findings in `src/` and `tests/`:
  - **Dry run first**: install the plugin, run `lint` against `src`/`tests` with the ruleset active but uncommitted, and count findings per rule to size the work.
  - **Option A — `error` from day one (preferred for the portfolio showcase)**: block the build until the current findings are fixed; cleanest alignment, but requires fixing the backlog up front.
  - **Option B — `warn` first, then ratchet**: land the plugin without breaking CI, measure the volume, and promote rules to `error` group by group.
- **Definition of Done (sketch, to refine when scheduled)**: `eslint-plugin-sonarjs` added as a dev dependency; its flat `recommended` wired into `eslint.config.cjs` on the TS block; onboarding level (A or B) decided from the dry-run numbers and any intentional suppressions documented in version control (consistent with the `// NOSONAR` / `sonar-project.properties` conventions already established); `lint`, `check` and `full-check` pass; AGENTS.md / testing.md note that SonarJS rules now run in the ESLint pass and what SonarCloud still owns.
- **Dependencies**: Tooling: SonarCloud Issues Cleanup (shares the suppression conventions and the finding backlog this would otherwise re-surface).
- **Risks**: Rule overlap or disagreement between the plugin and the SonarCloud server version (a finding fixed for one may not match the other); mitigated by keeping SonarCloud authoritative for the categories the plugin does not cover and treating the plugin as the fast local gate.

## Tooling: Lint the Project Conventions

**Spec Module(s)**: [testing.md](spec/modules/testing.md)

- **Status**: ✅ Delivered (2026-12-10; requested by the maintainer the same day, before Iteration 85, which waits at its spec). Not a numbered iteration because it changes no product behaviour.
- **Value delivered**: The rules of AGENTS.md that a machine can check stop depending on review: `npm run lint` and the hooks refuse them, for people and agents alike.
- **Definition of Done**:
  - **Domain boundaries**: code under `Contexts/*/domain` cannot import Express, request validation (Zod, express-validator), the Mongo driver, `infrastructure`, `application`, `apps`, DTOs or mappers; nothing in Spatial imports persistence.
  - **No raw `Error`** thrown in `src/`: errors come from the shared error factory or the domain exceptions.
  - **No spec, plan or task ids** in test titles (`describe`, `it`, `test`) nor in Gherkin feature, rule and scenario titles.
  - **Explicit return types** on use cases, controllers, mappers and adapters.
  - **No snake_case** in file names, variables or properties, with the external names the code must keep (provider fields, Mongo `_id`) allowed where they are read.
  - **Test groups**: a test outside `*.db.test.ts` cannot import the Mongo driver or the database test context, and no test builds the application container to reach the database.
  - **Suppressions**: every `eslint-disable` names its rule and carries a `-- <rationale>`; unused directives fail the lint.
  - **Scripts**: no test script uses `--forceExit`.
  - Existing violations are fixed in the same change, with no `off` in `src/` and no excluded paths (AGENTS.md); a rule with a large backlog moves to its own follow-up instead of being weakened.
  - AGENTS.md and testing.md say which rules the lint now checks and which stay to review.
- **Stays to review** (no reliable automatic check): no persisted `null`, comments that say why and not what, Gherkin `Given` steps that build state without calling the API, factories instead of inline test objects, no business rules in request validation, PATCH semantics.
- **Dependencies**: Tooling: Shift-Left SonarJS via ESLint (suppression conventions).
- **Risks**: A rule with many existing violations turns the change into a wide refactor; the dry-run count decides the scope before specifying.
- **Scope decided from the dry run (2026-12-10)**: every rule above is in, with its existing violations fixed. The rule against exact error strings in tests had 94 (50 string literals, 44 regular expressions) and moved to **Tooling: Semantic Error Assertions in Tests**.
- **Delivered scope**: `npm run lint` runs ESLint and then `npm run lint:conventions` (`scripts/validate-conventions.ts`), so the `pre-push` hook and CI get every rule with no new step. ESLint checks domain and Spatial imports, raw `Error` in `src/`, explicit return types on every exported function and public method of `src/`, `camelcase` in `src/` and `tests/`, the Jest test groups, ids in Jest titles and the suppression policy (new dev dependency `@eslint-community/eslint-plugin-eslint-comments`; unused directives fail). The script checks file names, Gherkin titles and `--forceExit`; the id pattern is shared through `scripts/conventionPatterns.json`. Findings fixed in the same change, more than first counted: 6 domain imports (event payload schemas and the Kafka envelope moved to the application layer, `EventMapper` to the context's `mappers/`), 13 raw `Error` (now `createError.internal`, same messages), 19 test titles with user-story or contract ids, 36 missing return types, 34 snake_case identifiers (external names now live only as string values in wire-name tables at the Open-Meteo and GitHub boundaries and in test fixture factories), 6 file names, 4 no-db tests importing driver values and 48 suppressions (mocks return `Promise.resolve`/`Promise.reject` instead of being `async` without `await`). The db-test rule refuses `createAppContainer` by name: a db test may still import the container's types, and the outbox worker's integration test builds the worker's own container on purpose.
- **Proposal**: `Coordinates` (shared domain) throws a `TypeError`; it should raise `InvalidArgumentException` like the rest of the domain. Out of this change because the rule covers `Error` only.

## Tooling: Declare Every `400`, `413`, `415` and `429` Answer in the Contract

**Spec Module(s)**: [openapi.md](spec/modules/openapi.md), [api-layer.md](spec/modules/api-layer.md), [observability-pipeline.md](spec/modules/observability-pipeline.md), [testing.md](spec/modules/testing.md)

- **Status**: ✅ Delivered (2026-12-24, branch `146-declare-missing-400s`). Found on 2026-12-20 as seven missing `400`; the owner widened the scope on 2026-12-24. Not a numbered iteration because it adds no product feature.
- **Value delivered**: The contract tells clients about every refusal of these four kinds that they can receive, with its real format. The logs no longer record a fault of the client as an internal error.
- **Scope**: The `400` in the nine operations that did not declare it (location layout, profile, personal data export, account deletion, bookmark listing, deletion of an anomaly and of a garden input, session renewal and health check), each with an acceptance scenario. The `413`, the `415` and the `429` in all 103 operations. An automated check fails when an operation lacks one of the four.
- **Changes in the behaviour of the API** (closed list):
  1. Every limit by address or by account answers its `429` with the shared JSON error instead of plain text. The text, the limits and the headers of the limit stay.
  2. A body with an unsupported compression or character set gets a `415` instead of a `500`.
  3. A connection cut while the client sends the body, or a body shorter than declared, is a fault of the client (`400`) instead of an internal error.
  4. A compressed body that is cut, empty or damaged gets a `400` instead of a `500`. It covers only the damage that the decompressor detects. So does a Zstandard body with an external dictionary or a window over 128 MB.
  5. A form with more than 32 levels of nested fields gets a `400` instead of a `500`.
  6. A form with more than 1000 fields gets a `413` instead of a `500`.
  7. The `400` for a body that is not valid JSON has a fixed message that repeats nothing of the body.
  8. Every answer given before the route carries the security headers and no `X-Powered-By`. The answers to CORS preflights lose `X-Powered-By` too, and do not change in anything else.
- **Dependencies**: None.
- **Risks**: A client that reads the text of the `429` now finds it in `message`. The web client uses only the status.

## Tooling: Catch More SonarCloud Findings in the Local Lint

- **Status**: ✅ Delivered (2026-12-26, branch `152-local-sonar-lint`; agreed on 2026-12-25). The marks of this roadmap that did not match the code or their own text were corrected in the same change.
- **Value delivered**: A finding appears on the computer and not in the pull request, so nobody has to correct it after the review.
- **Problem**: SonarCloud applies 61 rules that match those of `eslint-plugin-unicorn`, and `eslint-plugin-sonarjs` does not have them. The lint also skipped `scripts/` and the TypeScript files of the root.
- **Definition of Done**:
  - The lint applies 56 of those rules, and the code follows them (91 lines, nearly all in tests).
  - It leaves out six rules of the plugin that mark correct code (827 findings), with the reason in the configuration: `consistent-function-scoping`, `numeric-separators-style`, `no-array-callback-reference`, `no-negated-condition`, `prefer-default-parameters` and `no-array-method-this-argument`. SonarCloud keeps watching five of them; it does not apply `no-negated-condition`.
  - The lint applies `@typescript-eslint/prefer-optional-chain`, which SonarCloud has as `S6582`. The plugin is already installed and the rule is not in the sets in use. The code follows it (13 lines, nearly all in tests). In a comparison with `!==` the short form can break `sonarjs/different-types-comparison`; two separate conditions satisfy both.
  - The lint also applies the other 37 rules that SonarCloud takes from `typescript-eslint`, ESLint and the import plugin, which `eslint-plugin-sonarjs` does not ship (added on 2026-12-26, after `S6557` escaped to the pull request). The three plugins were already installed. The code follows them (9 lines, none in `src/`).
  - `npm run lint` also covers `scripts/` and the root files.
  - `npm run lint:conventions` checks this roadmap: every iteration has a status written in one way, the table of phases and "Next up" agree with it, and no internal link is broken. The 32 iterations without a status get one first, checked against the code.

## Tooling: Semantic Error Assertions in Tests

**Spec Module(s)**: [testing.md](spec/modules/testing.md)

- **Status**: ⬜ Pending (split from **Tooling: Lint the Project Conventions** on 2026-12-10 because of its backlog). Not a numbered iteration because it changes no product behaviour.
- **Value delivered**: Tests stop breaking when an error message is reworded, and the rule of AGENTS.md against asserting exact error strings is checked by the lint instead of by review.
- **Definition of Done**:
  - The lint refuses exact error strings in test assertions (string literals and regular expressions matched against an error message).
  - The lint accepts one exception: the fixed texts of the refusals given while the body is read (`400`, `413`, `415`) and of the rate limiters (`429`), as [testing.md §4](spec/modules/testing.md#4-assertion-rules) states. There the exact text proves that the answer repeats no received value.
  - The other existing assertions (94 in the dry run of 2026-12-10: 50 string literals, 44 regular expressions) assert the error by type, code or a pre-defined error path instead.
  - AGENTS.md and testing.md list the rule among those the lint checks.
- **Dependencies**: Tooling: Lint the Project Conventions.
- **Risks**: Some messages are themselves the contract (OpenAPI error bodies checked by the acceptance suite); those keep being checked through the contract, not through literal strings in unit tests.

---

# Phase 2: Identity & Access

## Iteration 25: Implement Mailer Port and Local Bypass

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered
- **Value delivered**: Establishes technology-agnostic email sending infrastructure.
- **Definition of Done**: `Mailer` port defined. In-memory adapter implemented for tests. Real delivery through Resend's HTTPS API (free plan: 100 emails/day). Local development (`NODE_ENV === 'development'`) sends for real when `RESEND_API_KEY` is set and simulates delivery (logs the message) when it is not. Tests record in memory, production always sends, and any other `NODE_ENV` stops start-up.
- **Decisions taken**:
  - Resend is called over HTTPS with native `fetch`, without its SDK (no new dependency). Brevo is the documented fallback if the daily cap is ever hit.
  - In development the API key decides: with `RESEND_API_KEY` delivery is real (a start-up warning says so), without it delivery is simulated. A key without `MAIL_FROM_ADDRESS` stops start-up instead of falling back to simulation.
  - Only `development`, `test` and `production` are accepted; any other `NODE_ENV` stops start-up, so a typo cannot silently run without email or send from an undeclared environment.
  - `MailDeliveryException` (reasons `rejected`, `unauthorized`, `rateLimited`, `unavailable`, `timeout`) has no HTTP mapping yet: no endpoint can raise it. Iteration 26 decides the status (likely `503`) with its contract change.
  - Each send is bounded by `MAIL_SEND_TIMEOUT_MS` (default 5 s, at most 10 s). That is far above the 150 ms write budget: Iteration 26 must decide whether sending happens inside the request.
  - A `timeout` or network failure does not prove the email was not sent, and there is no retry yet. If Iteration 26 adds retries (e.g. "resend activation"), it must send Resend's `Idempotency-Key` header with a key the caller keeps between attempts, so a retry cannot deliver twice.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT MAILER PORT AND LOCAL BYPASS
  WHY: The system needs to send emails, but local developers must remain unblocked by external email infrastructure.
  WHAT: Build a Mailer port and adapters. Implement a bypass strictly limited to local NODE_ENV to simulate successful email delivery.
  ```

## Iteration 26: Implement Email Account Activation Flow

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-10-16)
- **Value delivered**: Secures user workspace access through verifiable identities.
- **Definition of Done**: Account creation issues an activation token. Login is blocked for unverified users in every mode.
- **Decisions taken (2026-10-16, before `/speckit.specify`)**:
  - **Activation token**: random (at least 32 bytes from a cryptographic source), single-use, with an expiry (24 hours unless the spec finds a reason to change it), and stored only as a hash on the user (unset once used or replaced, never `null`). It replaces today's behavior, where `ValidateMail` accepts the **session JWT** as activation token: that token is reusable, travels in a URL as a full session credential, and any JWT of the user validates the email. Registration does not send any token today. [Iteration 26b](#iteration-26b-implement-password-reset-by-email) reuses this same mechanism for password reset, so build it once and generic (one purpose per token: activation or reset).
  - **Email is sent in the background**: use cases do not wait for the `Mailer` before answering. Sending can take up to `MAIL_SEND_TIMEOUT_MS` (5 s), far above the 150 ms write budget, and registration without account enumeration needs the same response time whether or not the account exists. No queue yet: an in-process fire-and-forget call whose failures are caught and logged.
  - **`MailDeliveryException` gets no HTTP mapping**: with background sending it never reaches the client, so it is only logged (recipient's domain and `reason`, never the token or the body), closing the question left open by Iteration 25.
  - **`User` gets mutation methods (decided; was the Iteration 8 proposal)**: `User` is still anemic: use cases build a partial `UserPatch` and compute its audit metadata themselves, the pattern Iteration 7 removed from Bed, Plant and Family. Give `User` mutation methods that take the acting user and refresh `updatedAt`/`updatedBy` in memory (e.g. `validateEmail(user)`, `changePassword(hash, user)`, `linkAuthMethod(method, user)`, plus removing the local password when linking to an unvalidated account), persist the full state (as `updateWithDiff` does) and remove `UserPatch`. The pre-hijacking rules below become domain rules of `User`, not use-case code. User does **not** get a `version` / `If-Match`: no User endpoint needs it.
  - **Activation link (decided 2026-10-16 in the spec)**: mail clients' link scanners open links automatically, and today the link hits `GET /auth/validate/:token` directly, so a scanner would validate an account its recipient never created. The emailed link now leads to a frontend page that confirms with a `POST` carrying the token in the body; `GET /auth/validate/:token` is removed. Activation only confirms (`204`, no session token): the user logs in afterwards, as after a password reset (Iteration 26b).
- **Proposal (from the Iteration 10 review, decided 2026-09-30 to do here)**: `POST /auth/register` reveals whether an email already has an account (`400` if the email is taken, `409` if the id is, `201` otherwise). Follow OWASP: answer every well-formed registration the same way and email the owner of an existing account instead ("someone tried to register with your email"). It needs the `Mailer` from Iteration 25, changes the register contract (OpenAPI and features), and must still reject a reused `id` without saying whether it exists. Until then `authLimiter` (5 failed attempts per IP every 15 minutes) is the only mitigation.
- **Requirement (decided 2026-10-16): protect against account pre-hijacking.** Today an attacker can register locally with someone else's email and a password of their own. The account stays unvalidated, but when the real owner later signs in with Google, `AuthenticateWithGoogle` links Google to that account and marks it validated, and the attacker's password keeps working: both share one account, with the owner's data. `LoginUserLocal` does not check `emailValidated` yet, so the attacker can even log in before that. The rules, which also apply to every OAuth provider (Iteration 28) and are described in [auth.md §3.5](spec/modules/auth.md):
  - Login with a password, and token refresh, are refused while `emailValidated` is false, in every mode, so an unvalidated account never gets a session.
  - Linking a provider to an existing account whose email is **not** validated removes its local password (the `local` auth method and the stored hash, unset rather than set to `null`) before validating the email. The provider has just proved who owns the email; the password was set by someone who never did.
  - Linking a provider to an account whose email **is** validated keeps the password and emails the owner ("Google was linked to your account").
  - Registering with the email of an unvalidated account whose activation token has expired replaces that account, so a squatter cannot hold someone else's email; while the token is still valid the registration is answered like any other (no account enumeration) and nothing changes.
  - The activation email says that whoever did not create the account must not open the link.
  - Acceptance scenarios: an unvalidated local account linked with Google can no longer log in with its old password, and the response to the provider login is the usual token; a validated account keeps its password and gets the notice; an unvalidated account cannot log in or refresh.
- **Implementation notes**:
  - `UserPatch` was removed. `User` keeps its state behind getters and changes it only through `register`, `issueEmailToken`, `activate`, `changePassword` and `linkProvider` (outcomes `alreadyLinked`, `securedPendingAccount`, `linkedToActiveAccount`), each refreshing `updatedAt`/`updatedBy` with one timestamp; the actor is the account's own username.
  - Writes are a compare-and-set instead of a version: `AuthRepository.update(before, after)` writes the top-level diff (`$set`/`$unset`, never `null`) and only matches while every changed field still holds its `before` value, answering `written`, `unchanged` or `stale`. Activation answers `stale` with the uniform `400`; Google sign-in reads the account again and retries once (then `409`); password change answers `409`.
  - Registration always answers `202` with an empty body. It hashes the password on every path and checks id and username before the email. New accounts are inserted with `create` (`insertOne`), whose duplicate email answers `emailTaken` (uniform `202`, no email) and whose duplicate username or id is a `409` that never echoes the value (the old `"Duplicate document with {…}"` text is gone from registration). Expired pending accounts are replaced in one transaction (`deleteIfReplaceable` + `create`).
  - `POST /auth/activate` (body `token`, `204`) replaces `GET /auth/validate/:token`; any unusable token is `400 "Invalid or expired token"`. Tokens: 32 random bytes (base64url), SHA-256 stored in `emailTokens`, unique partial index `users_email_token_hash_unique` (migration `20261016120000-create-users-email-token-index`).
  - `registrationLimiter` (5 per IP every 15 minutes, counting every request) guards `POST /auth/register`; activation, login and Google sign-in keep `authLimiter`.
  - New required setting `FRONTEND_BASE_URL` (absolute URL of the frontend page that receives `/activate#token=…`); start-up fails without it in every mode.
  - Emails (Spanish only) are sent through `BackgroundTasks` (`InProcessBackgroundTasks`): no request waits for the mailer, failures are logged as `Account email <kind> to <domain> failed: <reason>`, and the server stop waits for pending sends up to `MAIL_SEND_TIMEOUT_MS`. `MailDeliveryException` keeps no HTTP mapping.
  - Login and refresh need a validated email in every mode (`User.canStartSession()`). The `development` bypass first planned here was dropped (2026-10-16): the console mailer already prints the activation link, and one rule for every mode is what `development` should exercise. `RefreshToken` now loads the account of the session, so a removed account is also refused.
  - Login no longer reveals accounts through timing (found 2026-10-16): a missing email, or an account without a local password, answered before bcrypt ran, so it was measurably faster than a wrong password. Those paths now run `EncrypterTool.simulateCompare`, one comparison of the same cost against a hash nobody knows.
  - Acceptance tests seed users straight into the database (`UserSeeder`, validated by default) and read mail through `settledMailbox()`, which waits for the background sends.
  - Accepted risks: an email in flight is lost if the process crashes (no queue); a pending account secured by a Google link has no password until the password reset of Iteration 26b.
- **Dependencies**: Iteration 25.
- **Risks**: Locking out existing test users. A user whose password was removed when linking a provider can only sign in through that provider until the password reset of [Iteration 26b](#iteration-26b-implement-password-reset-by-email) is available.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT EMAIL ACCOUNT ACTIVATION FLOW
  WHY: Unverified registrations lead to fake accounts and spam, and an unverified local account can be pre-hijacked when its owner later signs in with an OAuth provider.
  WHAT: Update registration to send a random, single-use, expiring activation token stored only as a hash (replacing the session JWT that ValidateMail accepts today), with a mechanism reusable for password reset. Send every email in the background and only log delivery failures. Answer every well-formed registration the same way (no account enumeration) and email the owner of an existing account. Block login and token refresh if emailValidated is false. When an OAuth provider is linked to an unverified account, remove its local password; when linked to a verified one, notify the owner by email. Let a new registration replace an unverified account whose activation token expired. Give User mutation methods that own audit metadata and the pre-hijacking rules, and remove UserPatch (no version / If-Match on User).
  ```

## Iteration 26b: Implement Password Reset by Email

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-10-16)
- **Value delivered**: Users who forgot their password, or whose password was removed when they linked an OAuth provider ([Iteration 26](#iteration-26-implement-email-account-activation-flow)), can set a new one without help. Accounts that only sign in through a provider can add a password. (Added 2026-10-16 as a follow-up of Iteration 26, outside the original plan.)
- **Definition of Done**: Two public endpoints, following the OWASP Forgot Password Cheat Sheet:
  - `POST /auth/password/forgot` with `email`: always answers `202` with the same body, whether or not the email has an account. If it has one, the owner gets an email with a reset link. The answer does not wait for the mailer, so its timing does not reveal the account either; delivery failures are logged.
  - `POST /auth/password/reset` with `token`, `password` and `repeatPassword`: checks the token, applies the `PlainPassword` rules (§3.3), stores the new hash (creating the `local` auth method if the account had none), and emails the owner that the password changed. It does not log the user in: they log in afterwards as usual.
  - The reset token is random (at least 32 bytes from a cryptographic source), single-use, valid for 30 minutes, and stored only as a hash on the user in the generic `emailTokens` list built in Iteration 26 (purpose `passwordReset`; the entry is removed once used or replaced, never `null`). Requesting a new one replaces the previous one. An expired, used or unknown token gets the same `400`; a missing or malformed one is a request-shape `400`, as decided for activation in Iteration 26.
  - Completing a reset proves the person controls the inbox, so it also sets `emailValidated: true`. On an account pre-hijacked as described in Iteration 26, the real owner's reset replaces the attacker's password and locks the attacker out.
  - `POST /auth/password/forgot` uses its own `passwordResetLimiter` (5 per IP every 15 minutes, counting every request: every answer is a `202`, so counting only failures would never stop it); `POST /auth/password/reset` keeps `authLimiter` (decided in the spec; this line first planned `authLimiter` for both). Acceptance scenarios cover: unknown email (same `202`, no email sent), reset of a local account, reset of a Google-only account (adds a password), reused and expired tokens, and the notice email.
- **Dependencies**: Iterations 25 and 26 (it reuses the one-time email token mechanism and the background sending built there).
- **Risks**: Access tokens issued before the reset stayed valid until they expired. Since [Iteration 30c](#iteration-30c-keep-the-sessions-in-the-database) a reset closes every session. Link scanners in some mail clients open links automatically, which is why the link leads to the frontend form and only `POST /auth/password/reset` uses the token.
- **Out of scope**: revoking active sessions (done later in [Iteration 30c](#iteration-30c-keep-the-sessions-in-the-database)), security questions, SMS.
- **Proposal closed (from the Iteration 26 analysis)**: login timing for password-less accounts. Already resolved in Iteration 26, which runs `EncrypterTool.simulateCompare` when the email is unknown or the account has no local password; nothing left to do here.
- **Decided (was the Iteration 26 review proposal)**: registration may reuse a username held by the pending account it replaces. When the only account holding the username is the replaceable pending account (activation token expired or absent) of the same email, it is the account being replaced, not a conflict. Any other holder, including an expired pending account of another email, an active account or a pending one with a valid link, is still `409 "Username already in use"`. The scenario "Replacing an expired account cannot reuse its username" became "Replacing an expired account keeps its own username", plus "Another email cannot take the username of an expired account". See [auth.md §3.1](spec/modules/auth.md).
- **Implementation notes**:
  - `User` gets `hasRecentResetToken(at)` and `resetPassword(tokenHash, hash, at)`: the reset stores the new hash (adding the `local` auth method if missing and keeping linked providers), sets `emailValidated: true`, and removes the reset token and any activation token, with one timestamp in `updatedAt`.
  - `EmailToken.passwordReset` lives 30 minutes. A new request within 2 minutes of the last token issues nothing and sends nothing (the answer is the same `202`); later ones replace the previous token.
  - `ForgotPassword` answers after one lookup and does the rest through `BackgroundTasks`; if the token write loses a race (`stale`), no email is sent, since its link would not work.
  - `ResetPassword` checks the password rules and the confirmation before looking up the token, so a `400` for the password leaves the token usable. Unknown, used, expired, cross-purpose (an activation token) and race-losing (`stale`) tokens all answer `400 "Invalid or expired token"`. A successful reset answers `204` with no session token.
  - The reset link is `FRONTEND_BASE_URL/reset-password#token=…`. Emails (Spanish): "Restablece tu contraseña de MiBancal" and "Tu contraseña de MiBancal ha sido cambiada".
  - Registration resolves the email's account before the username check and compares ids: the username is free only if its holder is that account and `isReplaceableAt(now)`.
  - `EncrypterTool.hash`, `compare` and `simulateCompare` became asynchronous (found in the review, 2026-10-16). They used `hashSync`/`compareSync`, which held the event loop for the whole bcrypt computation (hundreds of milliseconds at cost 12), so every login, registration or password change stalled all other requests. bcryptjs is pure JavaScript: its asynchronous form takes the same CPU time but yields between rounds. The hash of `simulateCompare` is cached as a promise, so concurrent first calls build it once.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT PASSWORD RESET BY EMAIL
  WHY: Users who forget their password, or whose password was removed when an OAuth provider was linked to an unverified account, cannot regain password access.
  WHAT: Add POST /auth/password/forgot (always 202, no account enumeration, emails a single-use 30-minute token stored hashed) and POST /auth/password/reset (validates the token and the password rules, sets or creates the local password, validates the email, notifies the owner, does not log in).
  ```

## Iteration 27: Implement Stateless Google OAuth

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-10-17)
- **Value delivered**: Enhances sign-in security and user onboarding with single-sign-on.
- **Definition of Done**: Google OAuth endpoint receives a Google ID token (`idToken`, obtained by the client through Google Sign-In), verifies its signature and audience, requires a verified email, resolves or creates the user, and issues a stateless JWT.
- **Implementation notes**: `POST /auth/google` takes `idToken`, not an authorization `code`: the client runs the Google Sign-In flow and the API verifies the token with `google-auth-library`, without storing any state. Since [Iteration 26](#iteration-26-implement-email-account-activation-flow), linking Google to an existing account by email follows the pre-hijacking rules (`User.linkProvider`).
- **Hardened in this iteration** (details in [auth.md §3.1](spec/modules/auth.md)):
  - New Google accounts are inserted with `AuthRepository.create` (built by `User.registerWithProvider`); the upsert `save` was removed.
  - A taken username no longer blocks a first sign-in: the base derived from the email, then 3 random 4-digit variants, then one 8-hex variant; only if all are taken, `409`.
  - Two simultaneous first sign-ins of the same person both succeed on one account (the losing insert resolves the account again).
  - Unique sparse index `users_auth_provider_user_id_unique` on `authMethods.providerUserId`: one Google identity per account, and `searchByProvider` no longer scans `users`.
  - The production verifier lost its `test` mode shortcut (`test-google|…`), receives the client id by injection and checks the single web client id; acceptance tests use a fake verifier registered through the container `overrides` option.
  - Google's public keys unreachable → `503` (new `DomainServiceUnavailableException`); untrusted tokens keep the uniform `401`.
  - `GOOGLE_CLIENT_ID` is required in every mode. **The Railway environment must define it before deploying**, or the application will not start.
- **Dependencies**: None.
- **Risks**: External provider changes breaking authentication.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT STATELESS GOOGLE OAUTH
  WHY: Restricting SSO to local passwords reduces accessibility.
  WHAT: Create Google OAuth credentials link, verify codes statelessly at the delivery layer, and issue lightweight identity JWTs.
  ```

## Iteration 28: Implement Stateless GitHub OAuth

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-10-17)
- **Value delivered**: Expands single-sign-on options for developer-centric users.
- **Definition of Done**: GitHub OAuth endpoint receives an authorization `code` (with the PKCE `code_verifier` the client generated), exchanges it with GitHub using the `client_secret`, reads the user's id and their **primary, verified** email from `GET /user/emails`, and issues a stateless JWT. No email that is both primary and verified means `401`. Google and GitHub resolve the user through one shared step (find by provider id, then by email, then link or create) that applies the pre-hijacking rules from [Iteration 26](#iteration-26-implement-email-account-activation-flow).
- **Implementation notes**: GitHub does not issue ID tokens (it is OAuth 2.0, not OpenID Connect), so it cannot follow Google's flow literally: the API must exchange the code server-side, and that call needs the `client_secret`. What stays common is everything after the provider has given a verified email and a stable user id. Extract that step from `AuthenticateWithGoogle` instead of copying it. Accounts are matched by GitHub's numeric user id, never by login name, which users can change.
- **Dependencies**: Iterations 26 and 27.
- **Risks**: Users whose GitHub email is private or unverified cannot sign in until they verify one.
- **Resolved (the re-check from Iteration 27)**: the value-only index `users_auth_provider_user_id_unique` (unique, sparse, on `authMethods.providerUserId`) is kept. A per-provider compound index on `{ authMethods.provider, authMethods.providerUserId }` was evaluated and rejected: because `authMethods` is one array holding both provider methods and the `local` method, a compound multikey unique index indexes every account's `local` method as `(local, null)`, colliding across all password accounts, and MongoDB does not serve the `searchByProvider` `$elemMatch` from it (COLLSCAN). The persistence-only `providerKeys` field was also rejected (no new User field). The value-only index already guarantees one identity per account; a GitHub numeric id (short integer) can never equal a Google `sub` (21 digits), so cross-provider collision is not reachable in practice.
- **Resolved (the Iteration 26 proposal)**: the "provider linked" notice now uses one reusable, method-agnostic wording ("Tus accesos anteriores siguen funcionando como hasta ahora.") that never mentions a password and never names the account's methods, so it is correct for a password, Google-only or any account and leaks nothing about which providers the account holds.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT STATELESS GITHUB OAUTH
  WHY: Multiple OAuth providers must follow a unified stateless flow to prevent fragmentation.
  WHAT: Integrate GitHub OAuth login: exchange the authorization code (with PKCE) server-side, require a primary verified email, and link it to a unified User account through a user-resolution step shared with Google that applies the account pre-hijacking rules.
  ```

## Iteration 29: User Locations Aggregate and Bed Climate Snapshot

**Spec Module(s)**: [location.md](spec/modules/location.md), [bed.md](spec/modules/bed.md), [modules-map.md](spec/modules/modules-map.md)

- **Status**: ✅ Delivered (2026-11-02). Supersedes the original "Add Geographic Fields to User Profile and Bed Aggregate" scope (see the decision note below). Branch `048-add-geographic-fields` is superseded by this model: the geographic fields it added to the `User` profile are removed, `Hemisphere`/`isValidIanaTimezone` relocated to the `Locations` context, and its `GetUserProfile`/`UpdateUserProfile` plumbing is kept (identity/roles only).
- **Value delivered**: Sets the schema foundation for localized, climate-aware rules while letting one user keep several growing sites (e.g. a year-round home garden and a seasonal holiday plot).
- **Definition of Done**:
  - A new per-user `Location` aggregate (collection `locations`, one document per location) stores a `name` plus optional `postalCode`, `country`, `timezone` and `hemisphere` — every geographic field optional. CRUD is scoped to the owner, mirroring the existing per-user Bookmarks aggregate.
  - Geographic fields do **not** live on the `User` profile: `Location` is the single source of truth. The `User` aggregate keeps only auth/identity state.
  - `CreateBed` accepts an optional `locationId`. When present, it snapshots that location's geographic fields as static, immutable properties inside the Bed document on creation (immutable climate-context history: editing or moving the `Location` afterwards never changes existing beds). Without a `locationId` the bed has no geographic context.
- **Decision (2026-11-02)**: the original model stored a single geographic context on the `User` profile and copied it into each Bed. It cannot represent a user with gardens in different places. It is replaced by a first-class, per-user `Location` aggregate; beds reference a location at creation time and snapshot its geography. Snapshot (not a live reference) is kept so a bed's climate-context history stays immutable, preserving the original iteration's intent. Geographic fields are removed from the `User` profile accordingly.
- **Dependencies**: None.
- **Risks**: Leaving the geographic fields already added to the `User` profile on branch `048` orphaned instead of removing/relocating them; the Bed snapshot drifting from the `Location` shape.
- **Prompt for /speckit.specify**:
  ```text
  USER LOCATIONS AGGREGATE AND BED CLIMATE SNAPSHOT
  WHY: A user can grow in several places (a year-round home garden, a seasonal holiday plot), so a single geographic context on the profile cannot represent them, and geography is fully optional.
  WHAT: Add a per-user Location aggregate (collection `locations`) holding a name plus optional postalCode, country, timezone and hemisphere, with owner-scoped CRUD. Remove the geographic fields from the User profile; Location is the single source of truth. CreateBed accepts an optional locationId and snapshots that location's geographic fields as static, immutable properties inside the Bed document on creation; without a locationId the bed has no geographic context.
  ```

## Iteration 30: Build Redis Cache Foundation with Memory Fallback (+ Catalog Read Caching)

**Spec Module(s)**: [persistence.md](spec/modules/persistence.md), [api-layer.md](spec/modules/api-layer.md)

- **Status**: ✅ Delivered (2026-11-13)
- **Outcome**: A domain-neutral `CacheRepository` port (`get` / `set`-with-TTL / `delete` / generation-based listing invalidation) plus a `cacheAside` helper with process-local single-flight. The resilience stack is a `ResilientCache` decorator over an `ioredis`-backed `RedisCache` and a bounded, short-lived in-memory LRU fallback: every Redis call races a 50 ms ceiling, backend errors are swallowed and logged once per state transition, and the backend auto-recovers. With no `REDIS_URL` the factory returns the in-memory cache alone, so tests and local dev need no Redis. The four reference catalogs (plants, families, anomalies, garden inputs) are cached in their read use cases with a 24 h TTL and invalidated from the write use cases (delete the affected id/slug keys and bump the catalog generation). Curator reads and sparse single-entry reads bypass the cache, so soft-deleted records never populate the public cache and single-entry keys hold only the full canonical representation. The plant `likesCount` is excluded from the cached projection and merged live on every read (single read for one plant, one batch read for a listing). Volatile aggregates (beds, plant instances, locations) are never cached. No OpenAPI change and no migration.
- **Re-scoped (2026-11-13)**: the original premise — caching the user's `Location` documents — is dropped. Location documents are tiny and owner-scoped, so caching them adds little. This iteration instead delivers (1) a reusable, resilient cache **foundation** (a storage-agnostic `CacheRepository` port backed by Redis with an immediate, short-lived local-memory fallback) and (2) caching of the **read-only reference catalogs** — plants, families, anomalies, garden inputs — with a long TTL and active invalidation on curator writes. It is the smallest slice that proves Redis + Railway + fallback end to end against endpoints that already exist, with no new external dependency.
- **Value delivered**: Removes the database from the hot path for the rarely-changing reference catalogs, and establishes the caching capability the weather and idempotence features later reuse.
- **Explicitly out of scope / deferred to reuse this foundation**: Open-Meteo weather forecasts cached ~2 h by geographic cell (needs the weather integration built first — see Iteration 83) and the consumer-idempotence TTL store (Iteration 50). Volatile aggregates — beds, plant instances, locations — are **never** cached (they can change minute to minute).
- **Definition of Done**: a `CacheRepository` port (read / write-with-TTL / delete) with an immediate, bounded, short-lived local-memory fallback; the four catalog read paths served from cache with a long TTL and invalidated on write; the API degrades gracefully (no hangs, no cache-induced errors) when Redis is unreachable, and the test suite and local dev run with no Redis provisioned.
- **Dependencies**: None blocking (the catalog endpoints already exist). Iteration 29 is no longer a prerequisite now that Location caching is dropped.
- **Risks**: Redis connection drops causing hangs (mitigated by the bounded-timeout + local-memory fallback); long-TTL staleness hiding curator edits (mitigated by invalidation on write); the plant `likesCount` projection lagging within the TTL (accepted as eventually consistent, or excluded from the cached projection).
- **Prompt for /speckit.specify**:
  ```text
  BUILD REDIS CACHE FOUNDATION WITH MEMORY FALLBACK AND CATALOG READ CACHING
  WHY: The read-only reference catalogs (plants, families, anomalies, garden inputs) rarely change yet are read repeatedly, and future features (external weather forecasts, duplicate-message suppression) need a shared, resilient cache. Operating on Railway, an unreachable cache must never make the API slower or more fragile.
  WHAT: Build a storage-agnostic CacheRepository port backed by Redis with an immediate, short-lived, bounded local-memory fallback. Cache the four catalog read paths with a long TTL and invalidate on curator writes. Never cache volatile aggregates (beds, plant instances, locations). Degrade gracefully when Redis is down; require no Redis for tests or local dev.
  ```

## Iteration 30b: Admin Manages User Roles (with Admin Account Lookup)

**Spec Module(s)**: [auth.md](spec/modules/auth.md), [api-layer.md](spec/modules/api-layer.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered. `PATCH /api/v1/users/{userId}/roles` (admin-only, `If-Match`, delta over the manageable role `admin`, idempotent, last-administrator safeguard → 409, overlapping add/remove → 422, minimal `{id, roles, metadata}` + `ETag`) and `GET /api/v1/users/lookup` (admin-only exact lookup by email XOR username → `{id, username, email, roles}` + `ETag`). The `User` aggregate gained a persisted `version`; no migration (version is in-code-defaulted and materialised by `$inc`).
- **Value delivered**: Lets an administrator grant and revoke roles on other accounts so trusted people can perform privileged actions and permissions can be withdrawn, without reaching into the database.
- **Definition of Done**: An admin-only endpoint adds and/or removes roles on a target account, identified by its stable `UserId`. The change is expressed as a delta over the _manageable_ (elevated) roles only — in this iteration just `admin`; the base role `user` is permanent and never grantable/revocable (sending it in the delta is a 400), so an account always keeps at least `user` by construction (`collaborator` is added later in Iteration 31). The delta is idempotent, guarded by optimistic concurrency (`If-Match`), recorded in audit metadata, never removes the last administrator (409), and returns a minimal payload (id + resulting roles). A separate admin-only exact lookup by email OR username returns a matching account's id plus minimal identifying fields, with no substring search or navigable user listing.
- **Dependencies**: Iteration 26 (`User` mutation methods and audit metadata). Note: `User` gets a `version` / `If-Match` for this feature, which Iteration 26 had deferred as unnecessary for its own endpoints.
- **Risks**: Accidentally exposing the user base through the lookup (mitigated by exact-match only, using the existing unique email/username indexes) or locking the platform out of administration (mitigated by the last-administrator safeguard, within the concurrency limit noted below).
- **Known limitations / follow-ups**:
  - ~~**Last-administrator safeguard is not concurrency-safe.**~~ Resolved (2026-10-18, commit `822c42f`): the administrator count and the role write now run inside one transaction with a re-check after writing, so two simultaneous revocations of the last two administrators can no longer both succeed.
  - **`countByRole` has no supporting index.** Counting accounts by role is an equality filter on `roles` with no index, so it scans the collection. It runs only when revoking `admin` (a rare operation) over a tiny set of accounts, so it is left unindexed for now. Add an index on `roles` (a migration) if role-based counts or filters become frequent.
- **Prompt for /speckit.specify**:
  ```text
  ADMIN MANAGES USER ROLES WITH ADMIN ACCOUNT LOOKUP
  WHY: There is no way to create new administrators or withdraw permissions after registration, and no in-API way for an admin to find the id of the account to change.
  WHAT: Add an admin-only endpoint to grant/revoke the manageable (elevated) roles on an account by its stable id (delta semantics over `admin` only; base role `user` permanent and non-manageable; optimistic concurrency, audit metadata, last-admin safeguard, minimal response), plus an admin-only exact lookup by email or username that returns the account id and minimal identifying fields.
  ```

## Iteration 30c: Keep the Sessions in the Database

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: 🟡 Partial. Delivered on 2026-12-25 (branch `149-database-sessions`); the checks after the release are left. It replaces the smaller change that only read the stored roles on session renewal. [ADR 0010](adr/0010-sessions-in-the-database.md) has the reasons. Missing, after the deployment: check that the API, the worker and the backup process run the new version, check the first copy without sessions, and compare the cost of the check in production 7 days before and after.
- **Value delivered**: Access can be taken away at once: a person who changes their password puts out whoever stole their session, and an account that loses the administrator role stops being an administrator at its next request.
- **Why**: The API trusted the signed token and did not look at the account, so an open session could not be closed. A stolen session stayed open after a password change and could be renewed without limit. The renewal also copied the roles of the old token, so a removed administrator kept the access and could grant themselves the role again. The only cut-off was to rotate `JWT_SECRET` and redeploy the API, which signed everybody out.
- **Definition of Done**:
  - Each sign-in (password, Google, GitHub) opens a session stored in the database, and the token names it.
  - Each authenticated request is refused with the usual `401` if its session is closed or expired, and authorization uses the roles stored for the account.
  - A password change closes the other sessions of the account, and a reset or a deletion request closes all of them.
  - A person can sign out, and sign out of all their devices.
  - Expired sessions are removed from the database by themselves.
  - Tests cover a role granted, a role removed and a session closed, each one at the next request.
  - A recovered copy of the database does not open again a session that was closed after the copy.
  - [auth.md](spec/modules/auth.md) no longer says that no account check is made per request, and the production runbook updates the steps of the alert **Administrator role granted**.
- **Dependencies**: Iteration 30b.
- **Work of the front end** (the release does not need it):
  - Call `POST /auth/logout` when the person signs out, and treat `401` as signed out. Until then, its sign-out only deletes the token of the browser.
  - Offer "sign out of all devices" with `POST /auth/logout/all`.
  - Tell the person to export the data before the deletion request, because the export is no longer possible after it.
  - Correct the two texts of the account deletion that say that the sessions close in 2 hours at most. They close at once.
  - Update its copy of the contract. If the answer of a deletion request is lost and the person repeats it, the second one gets `401`, and the front end signs out without the confirmation.
- **Out of scope**: the list of devices with an open session, in [Iteration 30d](#iteration-30d-proposal-unscheduled-see-the-devices-with-an-open-session).
- **Risks**: One more read per authenticated request, so its cost is measured. If the database does not answer, no authenticated request is served. The tokens issued before the release have no session, so everybody signs in again once. A return to the previous version accepts closed sessions again; the owner accepted it ([runbook](runbooks/production-observability.md#after-a-return-to-a-version-without-stored-sessions)).
- **Prompt for /speckit.specify**:
  ```text
  KEEP THE SESSIONS IN THE DATABASE
  WHY: The API trusts the signed token, so an open session cannot be closed: a stolen one survives a password change, and a removed administrator keeps the role while renewing.
  WHAT: Store each session, check it and the stored roles on every authenticated request, close the sessions on password change, reset and account deletion, and let a person sign out of one or all devices.
  ```

## Iteration 30d (Proposal, unscheduled): See the Devices With an Open Session

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ⬜ Pending (proposal, 2026-12-25, from the specification of [Iteration 30c](#iteration-30c-keep-the-sessions-in-the-database)).
- **Value delivered**: A person sees where their account is open and closes only the device that they do not recognise.
- **Problem**: A person can sign out of this device or of all of them. They cannot see the others or choose one.
- **To settle in specify**: what tells one device from another (the browser, an approximate place, the last use), because each of them is personal data that the sessions do not hold today, and how long it is kept.
- **Dependencies**: Iteration 30c.
- **Risks**: More personal data in the database, in the export and in the privacy policy.
- **Prompt for /speckit.specify**:
  ```text
  SEE THE DEVICES WITH AN OPEN SESSION
  WHY: Someone who suspects a stolen access can only close every session. They cannot see which device is not theirs.
  WHAT: List the open sessions of the account with enough data to recognise each device, and let the person close one of them.
  ```

## Tooling: Per-User Rate Limiting on Authenticated Routes

**Spec Module(s)**: [api-layer.md](spec/modules/api-layer.md), [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-12-27; commits `3e6eab1`, `a07c819`, branch `158-client-address-from-railway`; not a numbered iteration — cross-cutting middleware with no product-behaviour change of its own). The per-user rate limiter on authenticated routes and the client-IP resolution are in place (`middlewares/rateLimiters.ts`), on top of the `authLimiter`/`registrationLimiter`/`passwordResetLimiter` introduced in Iterations 26 and 26b.
- **Checked after the release 2.3.1 (2026-12-27)**: in dev and in prod, `client_address` is the public address of the phone that sent the requests. Before it, prod logged a CDN node for the same phone. Tests prove that two clients behind the same CDN node have separate budgets in the five limiters.
- **Dependencies**: Iteration 26 (`authLimiter`).
- **Proposal (from the Iteration 45 planning, 2026-12-14, not yet decided; own PR; required before the API runs more than one replica)**: a shared store for the rate limiters.
  - Today `express-rate-limit` keeps its counters in the memory of each process.
  - With N replicas, each limit grows N times: the five failed logins allowed per 15 minutes become 5 × N.
  - Options: a shared store such as Redis, or Cloudflare rate-limiting rules in front of the API.
  - Client IPs need no change while Railway balances its own replicas: its edge sets `X-Real-IP`. A load balancer of our own in front would have to pass that header on.
- **Decided and done (2026-12-27, branch `158-client-address-from-railway`)**: take the client address from `X-Real-IP`. It replaces the decision of 2026-12-16 below.
  - Railway can put a CDN node between the client and its edge. That node is the last `X-Forwarded-For` entry, so the API took it for the client: in the logs of prod, one address of a CDN in Paris was at once a phone using the web app, a `curl` and a scanner. Everyone behind the node shared the five failed sign-ins, registrations and password resets per 15 minutes, and could lock the others out.
  - Railway names `X-Real-IP` as the client's address and states that its edge overwrites the copy a client sends. The rate limiters, the global one included, and the logs read it through one function (`src/shared/infrastructure/http/real-ip.ts`).
  - Without a valid `X-Real-IP`, the address is the last `X-Forwarded-For` entry, never one the client wrote. If Railway stopped sending the header, clients would share budgets again, but none could choose its address.
  - The Cloudflare proxy stays off for good, because of LaLiga's blocks, so the list of Cloudflare's ranges is gone.
- **Decided and done (2026-12-16, branch `129-client-ip-cloudflare`; replaced on 2026-12-27)**: trust Cloudflare's published ranges instead of a fixed hop count.
  - The Cloudflare proxy is sometimes switched off, because LaLiga's court-ordered blocks in Spain cut access to Cloudflare addresses on match days. With the proxy off, the old `TRUST_PROXY_HOPS=2` reached into an `X-Forwarded-For` entry the client wrote itself, so any client could pick the address the rate limiters counted. A count of 1 would instead put every user behind the same Cloudflare edge into one budget.
  - Express trusted the socket peer (Railway's proxy) and, past it, only addresses in Cloudflare's published ranges. The real client is resolved with the proxy on or off, and an address the client writes is never taken unless the request already leaves from Cloudflare's published ranges (a Worker, below). WARP egress addresses are not in those ranges, so WARP users cannot forge either. `TRUST_PROXY_HOPS` is gone; the Railway variable can be deleted.
  - `CF-Connecting-IP` is not read: it is absent with the proxy off, and with the proxy off anyone can send it.
  - Requests sent from a Cloudflare Worker still show a Cloudflare address, which is where they really come from (two `.env` and WordPress scans in prod on 2026-12-16). A Worker can still forge `X-Forwarded-For` entries to the left of its own address; this is accepted. The request log now carries `cloudflare.worker` (the `CF-Worker` header, the zone that runs the Worker) so such traffic can be reported to Cloudflare.

---

# Phase 3: Taxonomy & Social

## Iteration 31: Introduce Collaborator Role in Auth Middleware

**Spec Module(s)**: [auth.md](spec/modules/auth.md), [family.md](spec/modules/family.md), [openapi.md](spec/modules/openapi.md), [plant-relation.md](spec/modules/plant-relation.md)

- **Status**: ✅ Delivered (2026-10-19, commit `9025a82`)
- **Value delivered**: Enables secure community-driven catalog updates.
- **Definition of Done**: `collaborator` role is recognized in authorization middleware and applied to catalog write endpoints.
- **Implementation notes**: `collaborator` joins `admin` and the base `user` in `UserRoles` (`USER_ROLES`); it is a manageable role alongside `admin` (`MANAGEABLE_ROLES`), so Iteration 30b's role-management endpoint grants and revokes it too. `EnsureAuthentication` recognizes it, and the five catalog write endpoints (`POST`/`PATCH`/`DELETE` on Plants and Families) now authorize `admin` **or** `collaborator`; the OpenAPI descriptions state it.
- **Dependencies**: None.
- **Risks**: Broadening access inadvertently if role hierarchy is flawed.
- **Prompt for /speckit.specify**:
  ```text
  INTRODUCE COLLABORATOR ROLE IN AUTH MIDDLEWARE
  WHY: Admin-only catalog updates restrict cooperative maintenance of botanical data.
  WHAT: Add the collaborator role to UserRoles and authorization middleware, allowing read-write access to shared botanical datasets.
  ```

## Iteration 32: Implement DeleteFamily and Enable Polymorphic Lookups for Family Mutations

**Spec Module(s)**: [family.md](spec/modules/family.md), [openapi.md](spec/modules/openapi.md)

- **Status**: 🟡 Partial. Updating a family by id or slug is delivered. The `DELETE` endpoint is missing.
- **Value delivered**: Simplifies API consumer usage by allowing slug-based updates and completes missing administrative endpoints.
- **Progress**: `PATCH /families/{idOrSlug}` already resolves the id or slug inside `UpdateFamily` (Iteration 18); `DELETE` is still pending.
- **Definition of Done**: Polymorphic `idOrSlug` lookup is extended to mutation routes (`PATCH`, `DELETE` Families). Since the administrative `DELETE /api/v1/families/:idOrSlug` usecase, controller, and repository routing are completely missing, this iteration includes implementing the full `DeleteFamily` application usecase, repository method, and Express router controller.
- **Dependencies**: Iteration 31.
- **Risks**: Accidentally overriding records if slugs collide.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT DELETEFAMILY AND POLYMORPHIC LOOKUPS
  WHY: Supporting polymorphic id/slug updates simplifies API consumer usage. Complete administrative coverage requires implementing the missing DeleteFamily flow.
  WHAT: Write DeleteFamily usecase, add its express route, and refactor Family mutations (PATCH, DELETE) to support polymorphic idOrSlug.
  ```

## Iteration 33: Implement Private User Bookmarks Collection

**Spec Module(s)**: [auth.md](spec/modules/auth.md), [plant.md](spec/modules/plant.md)

- **Status**: ✅ Delivered (2026-10-23, commits `656720a`, `3ce8631`)
- **Value delivered**: Provides a high-performance productivity tool for users to bookmark favorite plants without causing document size bloat.
- **Definition of Done**: Bookmarks are stored in a private `user_bookmarks` collection with CRUD endpoints.
- **Implementation notes**: New `Contexts/Agro/Bookmarks` aggregate (`UserBookmarks`, one document per user) with its own `MongoUserBookmarksRepository` and the `user_bookmarks` collection + indexes created by migration `20261023120000-create-user-bookmarks-collection`. Endpoints under `/api/v1/bookmarks`: list (optional `include=plant` enriches each favorite with a plant summary), add a plant (`POST /bookmarks/plants`, idempotent — a repeat returns the existing reference), remove (`DELETE /bookmarks/plants/{plantId}`) and check presence (`GET /bookmarks/plants/{plantId}`). Each user sees only their own collection (privacy feature). OpenAPI publishes the routes and the `UserBookmarksResponse`/`CheckPlantBookmarkResponse` schemas.
- **Catalog filter (spec 039)**: `GET /plants` accepts `filter[bookmarked][eq]=true|false`, resolved in `ListPlants.applyBookmarkFilter` against the user's bookmarks (`PlantFilter.bookmarked` → `id.in`/`id.nin`); it requires authentication (`401` otherwise). Known v1 limitation documented in code: two simultaneous first-ever adds for the same user can surface a write conflict instead of transparently retrying.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT PRIVATE USER BOOKMARKS COLLECTION
  WHY: Storing active users lists inside a single catalog document leads to write contention and violates MongoDB 16MB limits.
  WHAT: Create a private user bookmarks aggregate, collection, and specific CRUD endpoints isolated per user.
  ```

## Iteration 34: Project Social Interaction Counters on Plant

**Spec Module(s)**: [plant.md](spec/modules/plant.md)

- **Status**: ✅ Delivered (2026-10-24, commit `24f090f`). Its final verification steps (tests, format, lint and build) were left unchecked at the time; CI has run them on every pull request since.
- **Value delivered**: Enables social popularity ranking without heavy query joins.
- **Definition of Done**: Likes project as a read-only counter (`likesCount`) on the `Plant` aggregate. Dislikes (`dislikesCount`) are deferred to a later iteration — v1 covers likes only (decided 2026-10-23).
- **Implementation notes**: New `Contexts/Agro/PlantLikes` aggregate with the `plant_likes` collection (migration `20261023130000-create-plant-likes-collection`) recording one like per user per plant. `likesCount` is a read-only projection on the plant: stored on the document (default backfilled by `20261023140000-plants-likes-count-default`), surfaced in `PlantReadView`/`PLANT_FIELDS` and in the write responses, and never writable through any plant create/update path. Endpoints: `POST`/`DELETE /api/v1/plants/{plantId}/likes` (both idempotent, the counter never drops below zero) and `GET /api/v1/plants/{plantId}/likes/me`. OpenAPI and three acceptance features (`like-plant`, `check-plant-like`, `likes-count-projection`) cover it.
- **Dependencies**: None.
- **Risks**: Syncing projected counters with individual interaction events.
- **Prompt for /speckit.specify**:
  ```text
  PROJECT SOCIAL INTERACTION COUNTERS ON PLANT
  WHY: Dynamically aggregating likes on every catalog fetch destroys read performance.
  WHAT: Persist social actions in a separate collection, projecting them as read-only numeric counters on the Plant document.
  ```

---

# Phase 4: Botanical Enhancements

## Iteration 35: Make Plant Sowing Block Optional

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [validation.md](spec/modules/validation.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-11-13)
- **Value delivered**: Enables cataloging non-seed and vegetatively propagated plants.
- **Definition of Done**: `Plant` aggregate sowing block is refactored to be optional.
- **Dependencies**: Iteration 12.
- **Risks**: Validation failure of legacy plant seed-mandatory records.
- **Outcome**: `phenology.sowing` is an optional (omittable) value object across the domain, DTOs, mappers, Zod schemas and the OpenAPI contract. Absence is modeled by omitting the key (never a persisted `null`); `PATCH` clears with `null`, merges a partial block when sowing exists, and requires a full valid block when adding sowing to a plant that had none. No database migration (existing documents stay valid under the relaxed schema). The `starter`→`nursery` method rename remains a separate target.
- **Prompt for /speckit.specify**:
  ```text
  MAKE PLANT SOWING BLOCK OPTIONAL
  WHY: Sterile or vegetatively propagated crops lack seed characteristics. The sowing block must be optional.
  WHAT: Refactor the `Plant` aggregate and its Zod schema to make the phenology.sowing block optional.
  ```

## Iteration 36: Apply Southern Hemisphere Sowing Calendar Shift

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [bed.md](spec/modules/bed.md), [plant.md](spec/modules/plant.md)

- **Status**: ⬜ Pending. The hemisphere of a location only reaches the anomaly outlook.
- **Value delivered**: Ensures global users receive accurate planting calendars without duplicating catalog data.
- **Definition of Done**: If the applicable hemisphere is `'south'`, crop calendars shift by 6 months dynamically in-memory.
- **Note (2026-11-02, from the Iteration 29 re-spec)**: the hemisphere driving the shift comes from the bed's snapshotted geography (the `Location` chosen at creation), not the `User` profile, which no longer holds geographic fields. A calendar previewed without a bed uses a chosen `Location`.
- **Dependencies**: Iteration 29.
- **Risks**: Calculation errors in circular modular arithmetic.
- **Prompt for /speckit.specify**:
  ```text
  APPLY SOUTHERN HEMISPHERE SOWING CALENDAR SHIFT
  WHY: Southern hemisphere users require circular calendar shifts applied to the northern catalog to prevent unseasonal crop failure.
  WHAT: Apply a dynamic 6-month modular shift to Plant sowing/flowering/harvesting months if the User profile hemisphere is 'south'.
  ```

## Iteration 37: Implement PlantRelation Aggregate and Repository

**Spec Module(s)**: [plant-relation.md](spec/modules/plant-relation.md), [modules-map.md](spec/modules/modules-map.md)

- **Status**: ✅ Delivered.
- **Value delivered**: Establishes the core data structure for biological synergies.
- **Definition of Done**: `PlantRelation` aggregate and repository (`plant_relations` collection) are created.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT PLANTRELATION AGGREGATE AND REPOSITORY
  WHY: Plants interact directionally. Storing synergies as independent directed edges enables graph-based proximity checks.
  WHAT: Create a standalone `PlantRelation` aggregate root and MongoDB repository for directed ecological interactions.
  ```

## Iteration 38: Expose PlantRelation CRUD Endpoints

**Spec Module(s)**: [plant-relation.md](spec/modules/plant-relation.md), [api-layer.md](spec/modules/api-layer.md)

- **Status**: ✅ Delivered.
- **Value delivered**: Allows authorized users to manage the companion planting graph.
- **Definition of Done**: Write APIs for `PlantRelation` are implemented, restricted to Admin/Collaborator roles.
- **Dependencies**: Iteration 31, Iteration 37.
- **Risks**: Orphaned relationships if a referenced plant species is deleted.
- **Prompt for /speckit.specify**:
  ```text
  EXPOSE PLANTRELATION CRUD ENDPOINTS
  WHY: The companion graph must be manageable by authorized ecological contributors.
  WHAT: Implement CRUD endpoints for PlantRelations, restricting write operations to Admin and Collaborator roles.
  ```

## Iteration 38b (Proposal, unscheduled): Limit Propagation Methods to a Known List

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (proposal, 2026-12-26, from an idea that [Iteration 12](#iteration-12-migrate-plants-endpoints-to-zod) left open).
- **Value delivered**: Each propagation technique (seed, cutting, division…) has one name, so a client can translate it and filter by it.
- **Problem**: Any camelCase name is accepted today, so one technique can be stored with two names.
- **To settle in specify**: the list of techniques, what happens to the stored names outside it, and how a technique is added.
- **Dependencies**: Iteration 12.
- **Risks**: A new technique in the catalog needs a change in the application.
- **Prompt for /speckit.specify**:
  ```text
  LIMIT PROPAGATION METHODS TO A KNOWN LIST
  WHY: The names of the propagation methods of a plant are free, so one technique can have two names, which makes it hard to translate or to filter.
  WHAT: Accept only the propagation methods of a closed list on create and update, and publish the list in the contract. Settle the list, what happens to the stored names outside it, and how a technique is added.
  ```

---

# Phase 5: Organics & Diagnostics

## Iteration 39: Implement Anomaly Domain and CRUD Endpoints

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [api-layer.md](spec/modules/api-layer.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (features `041-anomaly-domain` and `042-anomaly-encyclopedic-content`: spec module [knowledge.md](spec/modules/knowledge.md) delivered; `Anomaly` bounded context with public-read / curator-write CRUD, soft-delete, unique-slug index, visual `SupportResource` attachments, differential diagnosis `confusedWith` pointers, and a one-directional `Plant.anomalies` slug list validated at write time; collection and endpoints fully implemented).
- **Value delivered**: Unifies crop diagnosis (pests, diseases, disorders) into a central database.
- **Definition of Done**: `Anomaly` aggregate, collection, and Admin/Collaborator CRUD endpoints are fully implemented. Spec module [knowledge.md](spec/modules/knowledge.md) is documented.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT ANOMALY DOMAIN AND CRUD ENDPOINTS
  WHY: Small-scale growers require unified diagnosis guidance for pests, diseases, and disorders.
  WHAT: Implement `Anomaly` aggregate root, collection, and CRUD endpoints (Admin/Collaborator write, Public read).
  ```

## Iteration 40: Implement GardenInput Domain and CRUD Endpoints

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ✅ Delivered (feature `043-gardeninput-domain`: `GardenInput` bounded context with public-read / curator-write CRUD, soft-delete, unique-slug index, structured recipes, dosage, and linkability; collection and endpoints fully implemented).
- **Value delivered**: Catalogs organic remedies, treatments, and bio-stimulants with structured recipes.
- **Definition of Done**: `GardenInput` aggregate and CRUD endpoints are fully implemented.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT GARDENINPUT DOMAIN AND CRUD ENDPOINTS
  WHY: Organic remedies need structured recipes and dosages to be effectively applied.
  WHAT: Implement `GardenInput` aggregate root, collection, and CRUD endpoints.
  ```

## Iteration 41: Map Therapeutic Links in Anomaly Documents

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [api-layer.md](spec/modules/api-layer.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-11-26, branch `087-anomaly-remedy-links`). An anomaly can link the garden inputs that treat it in an ordered `remedies` list, each with optional `purposes`; every input is checked active on write, `include=remedies` embeds each input's summary on the anomaly reads, and `filter[remedy]` lists the anomalies that link an input, served by the `anomalies_remedies_input` index.
- **Delivery notes** (they supersede the Definition of Done below where they differ):
  - A repeated input is refused (`400`), not deduplicated as `confusedWith` is: two entries for the same input could carry different purposes, so neither can be picked silently.
  - `AnomalyFields` in the contract now also lists `resources` and `confusedWith`, which the code already accepted in `fields[anomalies]`.
  - The planned `GET /api/v1/anomalies/:id/treatments` endpoint ([openapi.md §6.7](spec/modules/openapi.md)) is replaced by `include=remedies` and `filter[remedy]`.
  - `filter[remedy]` accepts slugs only, as its contract says. Proposal, outside this iteration: align `filter[slug]`, which still accepts any text although its contract declares `eq: AnomalySlug`.
- **Study before delivery** (2026-11-22, re-checked on 2026-11-26): `Anomaly` only carries `treatment` as free text (e.g. `mildiu`: "Caldo bordelés", "Pulverización de cola de caballo"…), and nothing links it to the `GardenInput` catalog, so a client cannot go from a diagnosis to a recipe. The remedies themselves already exist as garden inputs (54 in the local catalog, with recipes and dosage behind `GET /api/v1/garden-inputs/{idOrSlug}`); what is missing is the link. Groundwork already in place: `GardenInputReadRepository.findExistingSlugs` (active-only `$in`, no production caller yet), the slug-reference precedents `Plant.anomalies` and `Anomaly.confusedWith`, the `include=family` embedding convention on plants (`family` is the id, or the family summary with the include, as a `oneOf` in the contract) and the shared `includeSchema` / `readQuerySchema` helpers; the anomaly reads accept no `include` today (their listing schema leaves it out). `GardenInput.targets` is not a usable link: in the local catalog its 138 distinct values match an anomaly name literally only about 20 times; the rest are spelling variants (`Pulgón` / `Pulgones`, `Oídio` / `oídio` / `Cenicilla`, `Botrytis` / `botritis`), names that differ from the anomaly's (`Caracoles` and `Babosas` for `caracoles-y-babosas`, `Monilia` for `moniliosis`), pests missing from the catalog (`Procesionaria`) and indications that are not anomalies (`Floración`, `Esquejes`, `Enraizamiento`). It stays as text and feeds the curation of [Iteration 41b](#iteration-41b-curate-therapeutic-links-for-the-anomaly-catalog).
- **Value delivered**: From the page of an anomaly the grower opens its organic remedies, each labelled preventive, curative or both (`mildiu` → `caldo-bordeles`, `cola-caballo`, `infusion-manzanilla`…), with one request, and from the page of a remedy finds the anomalies it treats, without coupling the `GardenInput` catalog to anomalies.
- **Definition of Done**:
  - **Link Owned by the Anomaly (one-directional)**: optional `remedies` on `Anomaly`, an ordered list of `{ input: <GardenInput slug>, purposes?: ('preventive' | 'curative')[] }`. `GardenInput` gets no back-reference and no import from `Anomalies` (already decided in the `041-anomaly-domain` and `043-gardeninput-domain` specs; enforced by `npm run check-circular`). The free-text `treatment` list stays: it also holds cultural practices ("Eliminar hojas afectadas") and products missing from the catalog, plus dosing context ("cada 5 días").
  - **Domain Invariants**: `input` is a kebab-case slug, unique within the list; the submitted order is kept (curator priority; a reorder is a change); an empty list is stored as absent. `purposes` qualifies the link, not the input: the same input can be preventive for one anomaly, curative for another and both for a third (in `mildiu`, chamomile infusion is named under prevention and under treatment). It is a set: a repeated value is refused (`400`), the values are stored in the fixed order `preventive`, `curative` (so the order sent is never a change), an empty set is stored as absent, and absent means the link is not qualified.
  - **PATCH Semantics**: `remedies` is replaced atomically when sent; `null` clears it; omitted leaves it untouched. Mongo never stores `null` or an empty list.
  - **Write-Time Reference Check**: `CreateAnomaly` and `UpdateAnomaly` reject (`400`, same as an unknown `confusedWith` slug) any `input` that is not an active `GardenInput`, with one indexed `$in` as a non-transactional pre-check, through an Anomalies-owned `RemedySummaryReader` port in `Anomalies/application/queries/` (the `*Reader` convention, see `PlantSummaryReader`), implemented on top of the GardenInput read side.
  - **Navigation (anomaly → remedies)**: `GET /api/v1/anomalies` and `GET /api/v1/anomalies/{idOrSlug}` accept `include=remedies`, which embeds `{ id, slug, name, category, actions }` in each item's `input`, following the `include=family` convention (`input` is the slug, or the summary with the include). The summary is enough for a client to show each remedy as a link to `GET /api/v1/garden-inputs/{slug}`, which already returns its recipes and dosage. One `$in` per page, an input that is no longer active keeps its plain slug, skipped when the fieldset leaves out `remedies`, no `ETag` on the included representation. Embedding runs **after** the catalog cache read (as `GetPlant` does with its family), so renaming a remedy never leaves a stale anomaly cache entry and no cross-catalog invalidation is needed.
  - **Reverse Query (remedy → anomalies)**: `GET /api/v1/anomalies?filter[remedy]=caldo-bordeles` (exact and `in`), served by a multikey index on `remedies.input` created in a forward-only DDL migration. This answers "what does this input treat?" without storing anything on `GardenInput`.
  - **Dangling References**: soft-deleting a `GardenInput` neither is blocked nor rewrites anomalies; reads stay absent-safe (plain slug, never an error), the same rule as `confusedWith`.
  - **Contract & Tests**: OpenAPI gains `remedies` on the anomaly create/update/response schemas, the `include` and `filter[remedy]` parameters and the `oneOf` slug/summary shape of `input`; `no-db` unit tests for invariants and the reference check; a `db` test for the filter and its index (explain plan); Gherkin scenarios for create/patch/clear, a link with both purposes, a repeated purpose (`400`), unknown input (`400`), `include=remedies` and the reverse filter, with prior state built by seeders.
  - **Docs**: [knowledge.md](spec/modules/knowledge.md) §3.1 documents `remedies` and its rules, §5 the anomaly → input dependency, and the stale §7 "Current Status" note (knowledge entities "mock data only") is corrected.
- **Out of scope**: populating links for the existing catalog ([Iteration 41b](#iteration-41b-curate-therapeutic-links-for-the-anomaly-catalog)); deriving links automatically from `GardenInput.targets` (Iteration 41b only reads it for candidates a curator reviews); preferred recipe per link; the dilution calculator ([Iteration 42](#iteration-42-build-organic-dilution-calculator-service)); cleaning dangling links when a `GardenInput` is deleted (only worth an async consumer once `GardenInput` publishes domain events).
- **Dependencies**: Iteration 39, Iteration 40.
- **Risks**: Near-homonyms `treatment` (text guidance) and `remedies` (catalog links); mitigated by documenting both in knowledge.md and in the OpenAPI field descriptions. Links pointing at a deleted input; mitigated by absent-safe reads.
- **Roadmap Divergence Note**: The earlier DoD was "`treatments` property (array of `GardenInput` UUIDs)". Slugs replace UUIDs to match `Plant.anomalies`, `confusedWith` and spec 043 ("other domains reference `GardenInput` by slug"); slugs are immutable and unique-indexed, and readable in curation datasets. `remedies` replaces `treatments` to avoid a field that differs from the existing `treatment` by one letter. Object items with optional `purposes` replace bare ids because the link has its own attribute (the anomaly text already tells preventive uses, "cola de caballo como fortificante", from curative ones) and later attributes stay additive instead of a breaking change. A separate relation collection (as `PlantRelation`) was rejected: the link has no lifecycle of its own, few entries per anomaly, and is always read with the anomaly. Refined on 2026-11-26: the set `purposes` replaces a single optional `purpose`, because one input often both prevents and treats the same anomaly (in `mildiu`, chamomile infusion and thyme decoction appear under prevention and under treatment) and a single value could not tell "both" from "not stated"; a later purpose (for example a fortifying use) stays an additive enum value.
- **Prompt for /speckit.specify**:
  ```text
  MAP THERAPEUTIC LINKS IN ANOMALY DOCUMENTS
  WHY: Growers who diagnose an anomaly (e.g. powdery mildew) need to reach the organic remedies that treat it (horsetail decoction, Bordeaux mixture) and their recipes directly; today treatment is free text with no link to the GardenInput catalog.
  WHAT: Add optional `remedies` to Anomaly, an ordered list of { input: GardenInput slug, purposes?: set of preventive | curative }, one-directional (no back-reference on GardenInput). Validate every input against active GardenInputs at write time through an Anomalies-owned reader port (400 on unknown). Support `include=remedies` on anomaly reads (summary embedded after the cache read, plain slug when not active) and `filter[remedy]` on the anomaly listing for the reverse query, backed by a multikey index migration. Keep the free-text `treatment` list.
  ```

## Iteration 41b: Curate Therapeutic Links for the Anomaly Catalog

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ✅ Delivered (2026-11-27, branch `088-anomaly-remedy-curation`). The curated links were applied to the local catalog through `PATCH /api/v1/anomalies/{idOrSlug}` with `If-Match`. Dev and production take the public catalog from a dump of the local database, so no dataset or apply script is kept in the repository. **Divergence from the DoD below**: the versioned dataset, its contract test and the apply script were working material of the curation and are not kept.
- **Delivery notes**:
  - 48 of the 54 anomalies hold 142 links; the other 6 are handled by practice or have no treatment (`virosis`). The roadmap expected about 36.
  - **Sources on each link** (decided 2026-11-27, a model change added to this data iteration so a client can show why each remedy is listed): a remedy link accepts optional `resources`, the shared `SupportResource` shape, normalised like the anomaly's own `resources` (labels trimmed, an empty list stored as absent, a malformed resource refused at `remedies.<n>.resources`). OpenAPI `AnomalyRemedy` and `AnomalyRemedyView` gain it; the read view and `include=remedies` return it unchanged. Each source is stored next to the information taken from it, so a grower can reach it where the catalog shows that information (decided 2026-11-27): what it says about an input against one anomaly goes on that link, what it says about the input itself goes on the garden input. 27 links carry 27 citations of 22 distinct sources, and the UC Bordeaux-mixture sheet (copper only protects), which backs every Bordeaux link, is cited once on the `caldo-bordeles` input. All URLs were fetched and checked against the claim. The EU review reports are cited by title, as they have no stable public URL; for `oidio` → `leche-desnatada` an Embrapa technical note states the same use and is cited instead, and its "use preventively" gives the link `preventive`.
  - One literature round: 29 existing inputs (15 with a source read, 13 `none obtainable`, one covered by its components), the 16 added inputs (each backed by the regulation that admits it and an extension sheet where one names its use) and all 54 anomalies (all read).
  - Every Bordeaux-mixture link is `preventive` (copper only protects), overriding the treatment lines that name it; _Bacillus thuringiensis_ is linked only to caterpillar anomalies, never to snails and slugs, beetles or whiteflies.
  - **Garden inputs added** (decided 2026-11-27, reversing the plan to only report the gap list): the 16 products named in the anomaly lines that are admitted in EU organic production (Regulation (EU) 2021/1165, micro-organisms approved under Regulation (EU) No 540/2011, natural enemies under Regulation (EU) 2018/848) were created through `POST /api/v1/garden-inputs`, without recipes or doses (they depend on each product label). 7 products stay in the gap list with their reason, and 15 anomaly lines need a later text fix (correction list); no anomaly text was changed, and the only change to an existing garden input is that added source.
  - **Codling moth round (2026-11-29)**: the pest sheets added with Iteration 84g were curated under the same rules. `carpocapsa` gets the new garden inputs `granulovirus-carpocapsa` (CpGV, a low-risk micro-organism renewed by Regulation (EU) 2023/1756 and admitted in organic production) and `spinosad` (the spray) as `curative`, and `caolin` as `preventive` (Unruh et al. 2000, read in full); entomopathogenic nematodes stay an open lead. `mosca-de-la-cebolla` keeps no link: what works is cultural. Totals: 50 anomalies with links, 147 links, 18 added garden inputs. Applied to the local catalog.
- **Value delivered**: The anomaly catalog ships with its remedy links already filled in, so navigation from Iteration 41 is useful from day one instead of an empty field.
- **Definition of Done**:
  - **Curation Through the API**: links enter the catalog only through `PATCH /api/v1/anomalies/{idOrSlug}` as a catalog curator with `If-Match`, so each change is validated, versioned and audited. No `migrate-mongo` data migration and no direct database writes (Constitution, "Migration Data Seeding").
  - **Versioned Curated Dataset**: one data file in the repository (under `docs/runbooks/`, like the Iteration 84e dataset) keyed by anomaly slug, holding each `remedies` payload, reviewed in a PR. A `no-db` contract test checks that every entry is accepted by the anomaly update request schema and that slugs are unique per entry. Slugs absent from the catalog are not checked against a committed copy (decided 2026-11-26): the PR carries a local dry-run report with every entry `would apply` or `unchanged` and none missing or refused.
  - **Apply Script**: a runbook script of its own with the behavior of the Iteration 84e runner (which is plant-specific: it looks plants up by `scientificName` and compares `phenology.thermal`); anomalies are addressed directly by slug. Dry run by default; unchanged entries reported as such; an existing different list reported as a conflict and not overwritten without an explicit flag; per-anomaly report (applied, unchanged, conflict, missing anomaly, rejected input).
  - **Candidate Sources**: the anomaly's own `prevention` and `treatment` lines, the `targets` of every garden input read across spelling variants (`Pulgón` / `Pulgones` → `pulgones`, `Caracoles` / `Babosas` → `caracoles-y-babosas`, `Monilia` → `moniliosis`), and one bounded literature round (decided 2026-11-26): for every defence product and every input a text line or `targets` proposes, its reference source (the EU review report for a basic substance, otherwise an extension or IPM sheet), and one extension or IPM sheet per anomaly, each reading recorded in the curation log; what stays unresolved is pending for later rounds. A candidate the anomaly text does not name becomes a link only when a reliable source (official register or guide, such as the EU basic-substance approvals and the EU organic-farming input list; a university or public extension service; a peer-reviewed study) names the input against that anomaly, read in full text and cited in the curation log; otherwise it stays pending there (decided 2026-11-26: `caldo-bordeles` names 14 diseases in its targets, while the anomaly texts name it only under `mildiu`). A text-named link that a reliable source contradicts is left out and reported for correction. Neither `targets` nor the free-text lists are rewritten by this iteration.
  - **Curation Rules**: link a remedy when a `treatment` or `prevention` line names a catalog input (e.g. "jabón potásico + aceite de neem" → the combined `insecticida-jabon-neem`, "lejía ecológica casera" → `lejia-ceniza`, "decocción de tomillo" → `infusion-tomillo`) or when a reviewed `targets` candidate holds; cultural practices and products missing from the catalog stay as text only. `purposes` follows where the anomaly names the input by default: a `prevention` line gives `preventive`, a `treatment` line `curative`, both give both (e.g. `mildiu` → `cola-caballo` curative, `infusion-manzanilla` and `infusion-tomillo` both; _Bacillus subtilis_ and _Trichoderma_ stay text); a link backed only by a source carries the purposes the source supports, or none. When a reliable source supports other purposes than the line gives (decided 2026-11-26: copper in `caldo-bordeles` protects by contact and does not cure, yet `mildiu` names it only under treatment), the link stores the source's purposes and the line is reported for correction, so the preventive reminders of Iteration 84r rank it correctly. Agronomic review before linking: `bacillus-thuringiensis` is never linked to molluscs, although the `caracoles-y-babosas` text currently suggests it (spec 043 limits Bt to susceptible insects); that text line is reported for correction.
  - **Catalog Gap Report**: the run lists the products named in the text that have no `GardenInput` (local catalog on 2026-11-22: _Bacillus subtilis_, _Trichoderma_ spp., _Ampelomyces quisqualis_, potassium salts, entomopathogenic nematodes, spinosad, pyrethrins, kaolin, ferric phosphate, iron chelates, magnesium sulphate). Creating them is a separate curation decision. Decided 2026-11-27: the products admitted in EU organic production are created in this iteration as garden inputs, through the garden input API and a dataset of their own; the rest stay in the report with their reason.
- **Expected Coverage**: in the local catalog (54 anomalies, 54 inputs), about two thirds of the anomalies (≈36) have at least one treatment line that names a catalog input; the rest are disorders or pests handled by management practices or by products outside the catalog.
- **Dependencies**: Iteration 41.
- **Risks**: Wrong text-to-input matches (`infusión` vs `extracto` names, combined recipes) and `targets` that overstate a product's range; mitigated by human review of the dataset in the PR, never automatic text matching.
- **Prompt for /speckit.specify**:
  ```text
  CURATE THERAPEUTIC LINKS FOR THE ANOMALY CATALOG
  WHY: The anomaly → remedy navigation is only useful if existing anomalies already point at their catalog remedies.
  WHAT: A versioned, reviewed dataset of `remedies` per anomaly slug, with purposes, derived by a curator from the existing treatment and prevention text and from the garden inputs' targets, validated by a no-db contract test and applied through PATCH /api/v1/anomalies/{idOrSlug} with If-Match (dry run by default, idempotent, conflicts never overwritten silently). Report products named in the text that are missing from the GardenInput catalog. No migration, no direct database writes.
  ```

## Iteration 42: Build Organic Dilution Calculator Service

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ⬜ Pending. A garden input holds its dilution as text only.
- **Value delivered**: Eliminates crop-burn risk via precise, local spray-tank volumetric dilutions.
- **Definition of Done**: An application utility service calculates dilution formulas based on spray tank volume (L) and ratio strings (`1:N`).
- **Dependencies**: Iteration 40.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  BUILD ORGANIC DILUTION CALCULATOR SERVICE
  WHY: Simple dilution math ensures safe application of bio-stimulants, standardizing spray tank dosing.
  WHAT: Build a calculation utility mapping input liters and ratio factors (1:N) to milliliters and water liters.
  ```

---

# Phase 6: Observability

> **Revised 2026-12-11 ([ADR 0006](adr/0006-opentelemetry-and-grafana-observability.md)).** The earlier plan streamed logs through a Kafka topic (`agro.app.logs`) to Vector and Loki. It is replaced by OpenTelemetry instrumentation that sends logs, metrics and traces to the Grafana stack (Loki, Prometheus, Tempo). Iterations 43–45 keep their numbers with new scope; 43b and 43c are new.

## Iteration 43: Ship Structured Logs to Loki Through OpenTelemetry

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Value delivered**: Every process's logs can be searched, filtered and charted in Grafana instead of read from files or from the `logs` collection.
- **Status**: ✅ Delivered (2026-12-11, branch `117-observability-otel-lgtm`). See [observability-pipeline.md §3.1](spec/modules/observability-pipeline.md#31-logs-current-state-done-in-iteration-43-local-stack-only) and the [runbook](runbooks/local-observability-logs.md). Shipped: the `agro-api-lgtm` container (`grafana/otel-lgtm` pinned, ports bound to the local machine, its data in a named volume) with the provisioned `Agro · Logs` dashboard; a per-process `instrumentation.ts` loaded with `--import` by every dev, start and Docker command, which starts the Node SDK for logs only (no spans, metrics or instrumentations; no `service.instance.id`) when an OTLP endpoint is set and `NODE_ENV` is not `test`; a Winston OTLP transport whose format maps the logger to `component` and the error to `exception.*`, with export-only fields under symbol keys so files, console and MongoDB keep their shape; request attributes (method, route template or `unmatched`, status, duration in ms, request id, aborted flag); one console warning per outage and one on recovery; start failures, uncaught exceptions and unhandled rejections logged through the logger and flushed before exiting; a bounded queue (`OTEL_BLRP_*` honoured) and a flush of at most 5 s on stop, including new `SIGTERM`/`SIGINT` handlers in the API that only flush. Follow-ups: metrics (43b), traces and log–trace correlation (43c), masking (44), export from Railway and retirement of the file and MongoDB transports (45). Proposed separately: a graceful API stop (`AgroBackApp.stop` on `SIGTERM`: close the server, wait for mail, close Mongo), which the API still lacks.
- **Definition of Done**: `docker/docker-compose.yml` runs a `grafana/otel-lgtm` container (Grafana, Loki, Prometheus, Tempo and an OTLP endpoint) with `npm run docker:infra`. Each process (API, outbox worker, consumer worker, weather worker) starts the OpenTelemetry Node SDK with its own `service.name` and sends its Winston entries as OTLP log records; the exporter is off in `test` and when no endpoint is configured. The request logger writes method, route, status, duration and request id as fields, not only inside the message text. Loki indexes only its default OTLP labels (`service_name` and fixed resource attributes such as the environment); the level is structured metadata, not a label. A Grafana dashboard stored in the repo shows log volume and errors per service and the slowest routes, and a runbook in `docs/runbooks/` lists the LogQL queries it uses. The file and MongoDB transports stay until Iteration 45.
- **Later change** (2026-12-27, branch `161-quiet-health-check-logs`): the API no longer logs the health checks that pass. Railway sends one every 30 seconds, about 2,880 entries a day that hid the useful ones and inflated the request panels. The ones that fail or are aborted are still logged.
- **Dependencies**: None.
- **Risks**: Labels with many distinct values (user ids, request ids) degrade Loki; they go as fields or structured metadata. The SDK must load before the app's modules, which changes each process's start command.
- **Prompt for /speckit.specify**:
  ```text
  SHIP STRUCTURED LOGS TO LOKI THROUGH OPENTELEMETRY
  WHY: Logs in rotated files and in a Mongo collection cannot be searched across processes, charted or alerted on.
  WHAT: Run the grafana/otel-lgtm stack locally, start the OpenTelemetry SDK in every process, send Winston logs over OTLP to Loki with structured request fields, and ship a dashboard and a LogQL runbook.
  ```

## Iteration 43b: Expose Request and Outbox Metrics to Prometheus

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md), [event-bus.md](spec/modules/event-bus.md)

- **Value delivered**: Request rate, error rate and latency per route, and the delay of the outbox, are visible and can raise alerts.
- **Definition of Done**: The API exports the OpenTelemetry HTTP server metrics (request count and duration by method, route and status), including requests rejected before the request logger (the global rate limiter's `429`, and the `400` and `413` from a malformed or oversized JSON body), which leave no log line today. The outbox worker exports the outbox lag (age of the oldest unpublished event) and the consumer worker the number of events sent to retry and to the DLQ. A dashboard stored in the repo shows rate, errors and duration per route and the outbox lag, and Grafana alert rules fire when the outbox lag passes its threshold or a message reaches the DLQ.
- **Dependencies**: Iteration 43.
- **Risks**: Raw URLs as metric attributes multiply the series; only the route template is recorded.
- **Status**: ✅ Delivered (2026-12-11, branch `118-otel-metrics-prometheus`). See [observability-pipeline.md §3.2](spec/modules/observability-pipeline.md#32-metrics-current-state-done-in-iteration-43b-local-stack-only) and the [metrics runbook](runbooks/local-observability-metrics.md). Shipped: a periodic OTLP metric reader in the API, the outbox worker and the consumer worker (not the weather worker), on under the same rules as the logs plus `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`, with `OTEL_METRIC_EXPORT_INTERVAL`/`_TIMEOUT` honoured (`15000` ms locally) and one console warning per outage and one on recovery per signal; the `http.server.request.duration` histogram recorded by a middleware mounted before CORS, the global rate limiter and the body parsers (so `429`, `400` and `413` count), with the method (`_OTHER` for non-standard ones), the route template or `unmatched`, the status, and `error.type = aborted` for cut requests, and bucket edges at the 100 ms and 150 ms budgets; the `agro.outbox.lag` gauge, read at each export from the oldest pending outbox event through the existing index, with no value (not a stale one) when MongoDB does not answer; retry and DLQ counters by event name (bounded to the consumed ones) and level or reason (`exhausted`, `non-retryable`, `corrupt`), counted in `RetryRouter` after the broker acknowledged and started at `0`; the provisioned `Agro · Metrics` dashboard and three Grafana alert rules (outbox lag over 5 minutes, any DLQ message in 5 minutes, 5xx above 5 % over at least 10 requests). The alert for MongoDB or Kafka unreachable moves to Iteration 45.
- **Prompt for /speckit.specify**:
  ```text
  EXPOSE REQUEST AND OUTBOX METRICS TO PROMETHEUS
  WHY: Logs do not show rates and latencies, and the outbox lag the event bus spec requires has nowhere to live.
  WHAT: Export HTTP server metrics, outbox lag and retry/DLQ counters over OpenTelemetry, with a dashboard and alert rules in Grafana.
  ```

## Iteration 43c: Trace a Request Through the Outbox and Kafka to Its Consumers

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md), [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-12-14, branch `124-otel-traces-tempo`). See [observability-pipeline.md §3.3](spec/modules/observability-pipeline.md#33-traces-current-state-done-in-iteration-43c-local-stack-only) and the [runbook](runbooks/local-observability-traces.md). Follow-ups: masking (44), export from Railway (45).
- **Value delivered**: One trace shows a request, its database work, the event it staged, its publication to Kafka and the consumers that handled it, with a link from each span to its logs.
- **Definition of Done**: The API traces its requests and, with the outbox and consumer workers, its MongoDB operations through the OpenTelemetry instrumentations. Publication and consumption get manual spans, because their parent comes from the outbox and the message headers, not from the running call. The trace context is stored with each outbox event, injected into the Kafka message headers by the relay and forwarded by the retry topics, so the consumer's spans join the request's trace. Every log record exported from inside a span carries `trace_id` and `span_id`, and Grafana links Tempo traces to Loki logs.
- **Dependencies**: Iteration 43.
- **Risks**: The change stream breaks the automatic context propagation between the request and the relay; without the stored context the consumer starts a new trace. Tracing every request costs storage; sampling is decided in the spec. `@opentelemetry/instrumentation-http` also emits `http.server.request.duration`, already recorded by the API's own middleware since Iteration 43b: drop the instrumentation's metrics with a `Drop` view for its scope, or every request is counted twice.
- **Prompt for /speckit.specify**:
  ```text
  TRACE A REQUEST THROUGH THE OUTBOX AND KAFKA TO ITS CONSUMERS
  WHY: When a side effect fails or is slow, nothing connects it to the request that caused it.
  WHAT: Trace HTTP requests, MongoDB and Kafka with OpenTelemetry, carry the trace context through the outbox document and the Kafka headers, and link traces to logs in Grafana.
  ```

## Iteration 44: Add PII Masking Formatters for Telemetry

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ✅ Delivered (2026-12-14, branch `125-pii-masking-telemetry`). See [observability-pipeline.md §4](spec/modules/observability-pipeline.md#4-boundary-rules-critical). One rule set masks log fields, log text and span attributes; weather cells are truncated and client addresses are kept in full; authentication logs name the user by `userId`; request data moved from the message to fields. Open: a rule for connection URIs with credentials in free text.
- **Value delivered**: Passwords, tokens, emails and exact coordinates never leave the process in a log record, a span attribute or a metric.
- **Definition of Done**: A Winston formatter masks the values of keys matching password, token, authorization, email and position or coordinates before any transport, and the same rules apply to span attributes. Before this iteration only the `token` query parameter was masked, in the request logger; the authentication logs left the query out. Personal data now travels in named fields that key rules can reach: `username` (sign-in, registration and password logs), `client.address` (authentication and error logs), `latitude`/`longitude` (Open-Meteo requests, `debug` only). The client IP is also inside the request log's message text, where no key rule reaches it: the spec decides whether to move it to a field or drop it. Tests prove each sensitive key is masked at every log level.
- **Dependencies**: None; it must be delivered before Iteration 45 sends data outside the machine.
- **Risks**: Over-aggressive masking hides useful diagnostic data.
- **Prompt for /speckit.specify**:
  ```text
  ADD PII MASKING FORMATTERS FOR TELEMETRY
  WHY: Personally identifiable information and exact coordinates must never leak to an observability backend.
  WHAT: Build a Winston formatter and span attribute rules that mask passwords, tokens, emails and location fields before any log or trace leaves the process.
  ```

## Iteration 45: Export Telemetry From Production and Retire the File and MongoDB Log Transports

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Value delivered**: Production logs, metrics and traces reach a managed Grafana stack, and logging stops writing into the transactional database.
- **Definition of Done**: The services of both Railway environments (dev and prod) export over OTLP to one managed stack (Grafana Cloud's free tier, unless the spec finds a better fit), configured only through the standard OpenTelemetry variables, set as shared variables per environment: same endpoint, one access token per environment, and `OTEL_RESOURCE_ATTRIBUTES=deployment.environment.name=dev|prod`. `NODE_ENV` never tells the environments apart. Dashboards filter by environment, alert rules fire for prod only, and the trace sampling rate is set per environment. The file and MongoDB transports are removed in every environment; the console transport writes JSON lines that Railway's log viewer keeps showing. Every line on standard output goes through the logger, so it is JSON too: `MongoClientFactory` stops writing to `console` directly, and the extra `console.error` of a fatal error (kept today because the production logger has no console) is removed. The `winston-mongodb` dependency and its `overrides` entry in `package.json` are removed, and the `logs` collection is dropped by a migration.
- **Dependencies**: Iterations 43 and 44.
- **Also in scope (from Iteration 43b)**: an alert for MongoDB or Kafka unreachable; whether `host.name` stays a metric label (Railway gives each deploy a new host name, which would start new series); an instance id per replica, so two replicas do not write the same series; and the metric export interval and the 5xx alert threshold, tuned with real traffic.
- **Risks**: The free tier's ingestion limits; the spec sizes the volume and the sampling against them.
- **Status**: ✅ Delivered 2026-12-15. Release A merged (PR #143) and deployed in dev and prod; release B on branch `128-drop-logs-collection`. Release A: all gates, the local quickstart checks and the local alert test (MongoDB and Kafka unreachable fired) passed. Shipped in code: the file and MongoDB log outputs and their two dependencies removed; masked JSON console lines with `NODE_ENV=production`; every raw console writer routed through the logger (`no-console` lint); the environment gate (`local` default, a deployed process needs `dev` or `prod`) and the instrumentation check; `service.instance.id` from `RAILWAY_REPLICA_ID` on metrics only, no host detector; the dependency heartbeat gauge and three new alert rules (MongoDB and Kafka unreachable, MongoDB connection failed at start); dashboards and rules filtered by environment, with `npm run grafana:upload` for Grafana Cloud; constitution 1.12.0. See the [production runbook](runbooks/production-observability.md).
  - **Done, owner (prod cut-over, confirmed 2026-12-15)**: prod OTLP token, prod variables and start commands, Cloud datasource UIDs, both environments deployed (prod live with release 2.0.0), `npm run grafana:upload`. Alerts notify through a Telegram contact point set up by hand (see the runbook's [Alert notifications](runbooks/production-observability.md#alert-notifications)).
  - **Release B (2026-12-15)**: migration `20261215230000-drop-logs-collection` drops `logs` (`down` recreates it empty with its TTL index; dropped entries cannot be restored). Runbook pre-check passed on 2026-12-15: in dev all four services run a commit after release A and the newest `logs` entry is 2026-12-15T00:28Z, before it; in prod three services run v2.0.1 and the outbox worker runs `8badaf9e` (after release A, not redeployed by its watch paths), and the newest `logs` entry is 2026-12-15T04:50Z, before the API's release A deploy (2026-12-15 21:01Z).
  - **Follow-up, one week after the prod deploy (does not block closing)**: compare the weekly logs GB, traces GB and active series with the free-tier limits; ~~review the 5xx threshold~~ (not needed: [Iteration 45r](#iteration-45r-alerts-that-work-with-the-api-down-or-with-little-traffic) replaced that rule); compare `RAILWAY_REPLICA_ID` before and after one redeploy; compare p95 read and write latency with the 100 ms and 150 ms budgets.
  - **Before opening to the public**: the privacy policy names Grafana Labs as a processor, and the owner signs Grafana Labs' data processing agreement.
- **Prompt for /speckit.specify**:
  ```text
  EXPORT TELEMETRY FROM PRODUCTION AND RETIRE THE FILE AND MONGODB LOG TRANSPORTS
  WHY: Production telemetry must reach Grafana, and diagnostic logs must stop competing with transactional writes in MongoDB.
  WHAT: Point the production OTLP exporters at a managed Grafana endpoint, remove the file and MongoDB transports and the winston-mongodb dependency, and drop the logs collection.
  ```

## Iteration 45a (Proposal, unscheduled): Extract the Logger Into Its Own Package

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ⬜ Pending (proposal).
- **Value delivered**: Another service could log the same way (field names, error shape, OTLP export, console format) by installing one package, and the logger gets its own versioned tests.
- **Definition of Done**: The `buildLogger`/`AppLogger` interface, the OTLP and console formats and the telemetry start and stop live in a package with its own repository, CI and semantic versions; this API installs it and keeps no copy. App-specific pieces (the MongoDB transport until Iteration 45, the request log fields) stay in the API.
- **Dependencies**: Iteration 45, which removes the file and MongoDB transports and settles the production console format; extracting earlier would publish an interface that is about to change.
- **Risks**: With a single consumer, a separate package adds release work (publish, bump, upgrade) to every logging change and gains nothing yet. Schedule it only when a second service needs it.
- **Prompt for /speckit.specify**:
  ```text
  EXTRACT THE LOGGER INTO ITS OWN PACKAGE
  WHY: A second service should log with the same fields, formats and OpenTelemetry export without copying code.
  WHAT: Move the logger interface, its OTLP and console formats and the telemetry start and stop into a versioned package with its own repository and CI, and install it in the API.
  ```

## Iteration 45f: Alert on a Consumer Group That Keeps Rebalancing

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ✅ Delivered (2026-12-16, branch `128-kafka-rebalance-alert`). `agro.consumer.group.joins` counts the group joins of the consumer worker, the `Agro · Metrics` dashboard shows them and the prod alert `Consumer group keeps rebalancing` fires above 10 joins (a first threshold of 6 fired on five consecutive redeploys, whose 5 real joins `increase` extrapolated to 6.07) in 15 minutes.
- **Follow-up (2026-12-16, not blocking closure)**: review the threshold of 10 against the joins of real redeploys in Grafana Cloud and adjust it in the rule file, the runbook and the module spec together.
- **Value delivered**: A consumer worker stuck rejoining its Kafka group, and so barely processing events, raises an alert instead of passing unnoticed among warnings.
- **Why now**: kafkajs logs a broker's error reply at `error` and then retries it, so every redeploy added about 36 errors (`Response Heartbeat` during a rebalance) to the dev dashboard. `kafkaLogCreator` now writes those replies as warnings. The consumer, the producer and the broker pool still log their own failures as errors (a consumer crash, `Failed to send messages`, `Failed to connect to broker`), so a failure the client cannot recover from still reaches the error level, but a rebalance loop does not crash the consumer, so today it would show only as a steady flow of warnings: nothing measures consumer lag or group joins.
- **Definition of Done**: The consumer worker counts its group joins (kafkajs `consumer.events.GROUP_JOIN`) as a metric with no unbounded labels, the dashboard shows it, and a prod alert rule fires when the joins in a window exceed what a redeploy causes (threshold set with real traffic).
- **Dependencies**: Iteration 45 (alert rules in Grafana Cloud).
- **Prompt for /speckit.specify**:
  ```text
  ALERT ON A CONSUMER GROUP THAT KEEPS REBALANCING
  WHY: A consumer stuck rejoining its Kafka group processes almost nothing and logs only warnings, so nobody notices.
  WHAT: Count the consumer worker's group joins as a metric, show it on the dashboard and add a prod alert when joins exceed what a redeploy causes.
  ```

## Iteration 45g: Watch Attacks and Unusual Requests

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ✅ Delivered (2026-12-18, branch `131-watch-attacks`). Each mounted rate limiter writes one `warn` `Rate limit reached` per client and window with its name in `agro.rate_limiter`, the prod alert `Failed sign-ins above 50 in 15 minutes` counts `401` answers of sign-in over all clients, and the **Security** row of `Agro · Logs` separates scanning, probing, rate limits reached and the clients with most failed requests.
- **Follow-up (2026-12-18, not blocking closure)**: by 2027-01-31, review the threshold of 50 against real failed sign-ins in Grafana Cloud and adjust it in the rule file, both runbooks and the module spec together.
- **Value delivered**: The clients that push hardest against the API are visible by address, a distributed attack on sign-in raises an alert, and the dashboard separates background scanning from targeted probing.
- **Why**: Since branch `129-client-ip-cloudflare`, `client.address` is the real client with the Cloudflare proxy on or off, and the `Agro · Logs` dashboard ranks the clients with most failed requests. Three gaps remain:
  - The global rate limiter runs before the request logger, so its `429` answers reach only the request metric, which has no client address: a client disappears from the logs exactly when it turns aggressive. The `429` answers of the sign-in, registration and password-reset limiters are logged, but nothing says which limiter fired.
  - The sign-in limiter counts per address (5 failed attempts in 15 minutes). Credential stuffing spread over many addresses never trips it, and no alert counts failed sign-ins overall.
  - Scanners (`unmatched` paths such as `/.env`, `/wp-admin`, `/firebase-key.json`, all `404`) and probing of real routes (`401`/`403` on route templates) share one panel today.
- **Definition of Done**:
  - Each rate limiter (global, sign-in, registration, password reset, per user) writes one `warn` `Rate limit reached` when a client uses up its budget, with `client.address`, the limiter name, `http.route` and `url.path`: one entry per client and window, not one per rejected request, so a flood cannot exhaust the Grafana Cloud log quota.
  - A prod alert rule fires when failed sign-ins (`401` on the sign-in routes, all clients together) exceed a threshold in 15 minutes (first value 50, tuned with real traffic). Scanners get no alert: they are constant background noise.
  - A **Security** row in `Agro · Logs` shows `unmatched` requests over time (the scanning baseline), `401` and `403` on real routes by client, rate limits reached by limiter, and the clients with most failed requests (moved from the API row).
  - The runbook lists the LogQL queries and what to do with each finding (report a Cloudflare Worker zone, block at Cloudflare's edge when the proxy is on).
- **Decisions**: the alert counts local, Google and GitHub sign-in only (activation and password reset answer `400` and stay out); the threshold is 50, provisional; `Rate limit reached` feeds no metric.
- **Dependencies**: Branch `129-client-ip-cloudflare` (trusted client address and `cloudflare.worker`); Iteration 45 (alert rules in Grafana Cloud).
- **Prompt for /speckit.specify**:
  ```text
  WATCH ATTACKS AND UNUSUAL REQUESTS
  WHY: Rate-limited clients leave no address in the logs, sign-in attacks spread over many addresses raise no alert, and scanners hide targeted probing.
  WHAT: Log once per client and window when a rate limiter fires, alert in prod on failed sign-ins across all clients, and add a Security row to the logs dashboard with scanning, probing and rate-limit panels.
  ```

## Iteration 45h: Answer Unknown Paths With the API's JSON Error

**Spec Module(s)**: [openapi.md](spec/modules/openapi.md), [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ✅ Delivered (2026-12-20, branch `137-json-404-unknown-paths`). A middleware with no path, mounted after the router and before the error handler, answers every path and method the API does not serve (`/` included, `OPTIONS` excluded) with `404` and `{ "message": "Not found" }`; those requests keep the route label `unmatched` in the metric, the request log and the span. Since [Iteration 45s](#iteration-45s-stop-the-clients-that-sweep-unknown-paths), an address that asks for 10 of them in 15 minutes gets `429` before the global rate limiter and the request logger. See [openapi.md §7](spec/modules/openapi.md#7-error-contract).
- **Value delivered**: A request to a path the API does not serve gets the same JSON error as the rest of the API, so the answer no longer names the framework behind it.
- **Why**: No handler answers unmatched paths, so Express answers its own HTML page (`<pre>Cannot GET /</pre>`), root included. That page tells any scanner the stack at a glance. While the Cloudflare proxy is off (match days), these requests reach the Railway origin directly.
- **Definition of Done**:
  - A catch-all after the routes answers every unmatched path, `/` included, with `404` and `{ "message": "Not found" }` (`ApiErrorResponse`), never HTML.
  - Unmatched requests keep going through the metrics, the global rate limiter and the request logger, with `http.route` `unmatched`, so the **Security** row of `Agro · Logs` ([Iteration 45g](#iteration-45g-watch-attacks-and-unusual-requests)) still counts scanning.
  - Acceptance scenarios check the JSON `404` on `/` and on an unknown path, and that the API's own routes keep their answers.
- **Dependencies**: Iteration 45g.
- **Risks**: The Railway health check of the API must not point at `/`. Confirmed on 2026-12-20: it targets `/api/v1/health`.
- **Not in scope (decided 2026-12-20)**: dropping known scanner paths (`/.env`, `/.git`, `/wp-admin`…) in a middleware placed before metrics and logging. It would empty the scanning panel of Iteration 45g, a path denylist is never complete, and those files are not served anyway. If the weekly log volume of [Iteration 45](#iteration-45-export-telemetry-from-production-and-retire-the-file-and-mongodb-log-transports) shows scanners eating the Grafana Cloud free tier, the alternative to study is to keep counting them in metrics and log unmatched requests sampled or aggregated.
- **Prompt for /speckit.specify**:
  ```text
  ANSWER UNKNOWN PATHS WITH THE API'S JSON ERROR
  WHY: Express's default HTML 404 page names the framework to every scanner, and the origin is reachable directly while the Cloudflare proxy is off.
  WHAT: Add a catch-all after the routes that answers every unmatched path, root included, with 404 and the ApiErrorResponse JSON body. Unmatched requests stay measured, rate limited and logged as http.route unmatched.
  ```

## Iteration 45i: Watch Heavy Readers and Crawlers

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ✅ Delivered (2026-12-21, branch `138-watch-heavy-readers`). The Security row of `Agro · Logs` gains three panels for successful requests, self-declared bots and catalog detail reads, and the production alert `Mass catalog scraping above 150 pages in 1 hour` fires when a client reads more than 150 distinct catalog pages in one hour.
- **Follow-up (2026-12-21, not blocking closure)**: by 2027-02-15, review the threshold of 150 against real catalog reading traffic in Grafana Cloud and adjust it in the rule file, both runbooks and the module spec together.
- **Value delivered**: A client that reads the public catalog page by page (a crawler, or someone copying the curated data) shows up on the dashboard and raises an alert, even though every one of its requests succeeds.
- **Why**: The **Security** row of `Agro · Logs` ([Iteration 45g](#iteration-45g-watch-attacks-and-unusual-requests)) only looks at failures: unmatched paths, `401`/`403`, rate limits reached. A scraper gets `200` on every request and stays under the global limiter (300 requests in 15 minutes per address), so it appears on no panel. On 2026-12-21 `ExaSearchBot` read about 500 catalog pages in three hours, and it was found by reading a single log line. The catalog is published under CC BY-NC 4.0 since that day (front legal notice): copying it for commercial use is not allowed, and that cannot be enforced if nobody sees it happen.
- **Definition of Done**:
  - The **Security** row gains three panels: the clients with most successful requests, by `client.address` and by `user_agent.original`; requests from self-declared bots (user agent matching `bot`, `crawler` or `spider`) by user agent; and reads of catalog detail routes (`/plants/:id`, `/families/:id`, `/anomalies/:id`, `/garden-inputs/:id`) by client.
  - A prod alert rule fires when one client reads more than a threshold of distinct catalog detail pages in one hour (first value set from the 2026-12-21 crawl and tuned with real traffic, like the failed sign-in alert). The query counts distinct `url.path` per `client.address`, so a gardener who opens the same sheet many times does not trip it.
  - The runbook lists the LogQL queries and what to do with each finding: a known search crawler is left alone or handled in `robots.txt` (front), an unknown one is blocked at Cloudflare's edge when the proxy is on.
- **Dependencies**: Iteration 45g.
- **Risks**: The user agent is set by the client, so the bot panel only shows the crawlers that declare themselves; the per-address panels are the ones that catch the rest. A crawler spread over many addresses stays under a per-address alert. Counting distinct paths per address over one hour is a heavier LogQL query: check its cost in Grafana Cloud before choosing the evaluation interval.
- **Prompt for /speckit.specify**:
  ```text
  WATCH HEAVY READERS AND CRAWLERS
  WHY: The security panels only show failed requests, so a client that reads the whole public catalog with 200 answers is invisible and raises no alert.
  WHAT: Add panels for the clients with most successful requests, self-declared bots and catalog detail reads per client, and a prod alert when one client reads more than a threshold of distinct catalog pages in one hour.
  ```

## Iteration 45j: Log and Alert on Sensitive Account Changes

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ✅ Delivered (2026-12-23, branch `143-sensitive-account-alerts`; proposed 2026-12-21). The rules are in Grafana Cloud since 2026-12-25. Checked on the local stack on 2026-12-26: 20 registrations and 20 password-reset requests in 15 minutes fire nothing and the 21st of each kind fires only its own rule, every grant of the administrator role fires its own alert, the three panels show the activity of their environment only, and the three rules go back to normal after 15 quiet minutes.
- **Value delivered**: Granting the administrator role, or a burst of new accounts or password-reset emails, raises an alert, and every change of roles leaves an entry that says who changed what.
- **Why**: Sign-in, registration, password changes and account deletion already write an `info` entry, but `ChangeUserRoles` writes none: a new administrator leaves no trace in the logs. The registration and password-reset limiters count per address (5 in 15 minutes), so a burst spread over many addresses never trips them and nothing counts them overall, while each request may send an email.
- **Definition of Done**:
  - `ChangeUserRoles` writes one `info` entry `User roles changed` with the acting user, the target user and the roles added and removed as fields.
  - A prod alert rule fires on any grant of the `admin` role: in this app it almost never happens, so every one is worth a look.
  - A prod alert rule fires when registrations or password-reset requests, all clients together, pass a threshold in 15 minutes, each with its own rule. The owner chose a provisional 20 for both on 2026-12-23, without real traffic data.
  - The **Security** row of `Agro · Logs` shows role changes, registrations and password-reset requests over time.
- **Dependencies**: Iteration 45g.
- **Risks**: These entries come from use cases, which have no request, so they carry no client address. The request log line of the same request does, and both share the `trace_id` since Iteration 43c. Grafana Cloud's free tier keeps logs for a short time: check the retention before relying on these entries as an audit trail, and keep the audit metadata already stored on the user as the lasting record.
- **Follow-ups**:
  - By 2027-02-28, review the three thresholds against real traffic: both of 20, and the one of 50 of Iteration 45l. Adjust the rule file, the runbooks and the module spec together.
  - A slow trickle could spend the daily email quota without an alert: solved in [Iteration 45l](#iteration-45l-daily-alert-on-the-email-quota), whose rule counts the emails sent in 24 hours.
  - A removed administrator kept the role while the session was renewed: solved in [Iteration 30c](#iteration-30c-keep-the-sessions-in-the-database), where a role change applies at the next request.
- **Prompt for /speckit.specify**:
  ```text
  LOG AND ALERT ON SENSITIVE ACCOUNT CHANGES
  WHY: A new administrator leaves no log entry, and bursts of registrations or password resets spread over many addresses raise no alert.
  WHAT: Log every change of user roles with actor, target and the roles added and removed, alert in prod on any admin grant, and alert on registrations and password-reset requests across all clients above a threshold.
  ```

## Iteration 45k (Proposal, unscheduled): Receive Browser Security and Error Reports

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (proposal).
- **Value delivered**: A blocked script injection (a Content Security Policy violation) or an unexpected error in a user's browser reaches Grafana next to the API logs, instead of staying in that browser's console.
- **Why**: The front enforces a Content Security Policy in production, but a violation is only visible in the browser that hit it. Its unexpected errors are reported with `console.error` and are lost too. Both are the only signal of an attack or a breakage that happens on the client side.
- **Definition of Done**:
  - `POST /api/v1/client-reports`, without authentication, accepts the browser's CSP violation reports (Reporting API) and the front's own error reports, in the OpenAPI contract, and answers `204`.
  - Its own per-address rate limiter and a small body limit: anyone can call it, so a flood must not exhaust the Grafana Cloud log quota.
  - Each report is validated, reduced to a fixed list of fields (kind, page path without query, blocked directive and source or error name and message) and written as one `warn` `Client report received`; nothing else from the body is logged.
  - The **Security** row of `Agro · Logs` shows reports by kind and by blocked directive.
- **Dependencies**: Iteration 45g. The front sends the reports in its own roadmap («Protección y vigilancia del sitio»).
- **Risks**: Browser extensions cause many CSP violations that are not attacks: the panel groups by blocked source so they can be told apart. The page path and the client address are personal data in a log: review the privacy policy before publishing.
- **Prompt for /speckit.specify**:
  ```text
  RECEIVE BROWSER SECURITY AND ERROR REPORTS
  WHY: Content Security Policy violations and unexpected errors in users' browsers never reach the logs, so client-side attacks and breakages go unseen.
  WHAT: Add an unauthenticated, rate-limited endpoint that accepts CSP violation reports and the front's error reports, logs a fixed set of sanitized fields, and shows them in the Security row of the logs dashboard.
  ```

## Iteration 45l: Daily Alert on the Email Quota

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ✅ Delivered (2026-12-27, branch `157-daily-email-quota-alert`, released in 2.3.0).
- **Value delivered**: A slow trickle of emails raises an alert before it spends the day's quota, so real users keep receiving their activation and reset emails.
- **Why**: The rules of Iteration 45j fire above 20 requests of one kind in 15 minutes. Resend's free plan allows 100 emails a day. With 19 registrations every 15 minutes, the quota is gone in 75 to 90 minutes and no rule fires.
- **Definition of Done**:
  - One prod alert rule counts the emails that the provider accepted, of every kind and over all clients, in the last 24 hours. It fires above 50, with severity `warning`. It does not count requests.
  - The **Security** row of `Agro · Logs` shows the emails sent over time, with the same filter as the rule.
  - A test compares the rule and the panel with the text that the mailer logs.
  - The production runbook states the threshold, the steps and what the count leaves out.
- **Dependencies**: Iteration 45j.
- **Risks**: The threshold is provisional, chosen without real traffic: a normal busy day can pass it. The alert can stay active after the quota is renewed at 00:00 UTC, and it does not say that the quota is spent ([Iteration 45m](#iteration-45m-proposal-unscheduled-alert-when-the-email-quota-is-spent)). Each evaluation reads 24 hours of logs, and Grafana Cloud includes queries of up to 100 times the written logs: by calculation, the rules together read up to about 364 times.
- **Follow-ups**:
  - One day after the upload, check the query volume of logs in the usage page of Grafana Cloud. It does not block the change to ✅.
  - By 2027-02-28, review the threshold of 50 together with the two of Iteration 45j. Review it also if the email plan changes.
- **Prompt for /speckit.specify**:
  ```text
  DAILY ALERT ON THE EMAIL QUOTA
  WHY: A slow trickle of activity can spend the 100 daily emails without passing 20 requests in 15 minutes, and real users stop receiving their emails with no alert.
  WHAT: Add one prod alert on the emails that the provider accepted in the last 24 hours, of every kind, that fires above 50, with a panel of the emails sent and its steps in the production runbook.
  ```

## Iteration 45m (Proposal, unscheduled): Alert When the Email Quota Is Spent

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ⬜ Pending (proposal).
- **Value delivered**: The owner learns that users have stopped receiving their emails from an alert, not from the users.
- **Why**: Once the daily quota is spent, the provider refuses every email until 00:00 UTC and does not send it later. No alert says so. The alert of Iteration 45l warns before that point, but it can stay active from the day before and say nothing when the renewed quota is spent.
- **Definition of Done**:
  - One prod alert rule fires when the provider refuses an email because the daily quota is spent.
  - The production runbook states the steps: what users miss, until when, and how to get more emails that day.
  - A test compares the rule with the text and the detail that the mailer logs.
- **Dependencies**: Iteration 45l.
- **Risks**: `ResendMailer` already logs `Email delivery failed` with `429/daily_quota_exceeded` in `detail`, so no code change is expected. A `429` for too many requests per second has another error name and must not fire the rule. The name comes from the provider: if it changes, the rule goes silent.
- **Prompt for /speckit.specify**:
  ```text
  ALERT WHEN THE EMAIL QUOTA IS SPENT
  WHY: When the 100 daily emails are spent, the provider refuses every email until 00:00 UTC, users cannot activate their account or reset their password, and no alert says so.
  WHAT: Add one prod alert that fires when the provider refuses an email with daily_quota_exceeded, with its steps in the production runbook.
  ```

## Iteration 45n: Restart the Consumer Worker When Its Kafka Consumer Stops for Good

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md), [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: 🟡 Partial. Delivered on 2026-12-27 (branch `160-restart-stopped-consumer`), with the restart limit of the worker already set to 300 in Railway. Released in 2.4.0, in production since 2027-01-01. The owner uploaded the alert rule to Grafana Cloud that day, and the 19 rules there match those of `main`. Missing: restart the worker once, which must exit with code 0 and fire no alert.
- **Value delivered**: After a Kafka failure that the client library does not retry, the consumer worker returns to work by itself, and nobody has to restart it by hand.
- **Why**: When kafkajs ended with an error that it considers non-retriable, such as `KafkaJSNonRetriableError: Failed to find group coordinator` with an overloaded broker, it emitted `consumer.events.CRASH` with `restart: false` and did not start again, and `ConsumerWorkerApp` did not listen to that event. The process stayed alive without reading events, and its reconciliation sweep, which does not use Kafka, kept writing normal entries, so its logs looked healthy. The alert `Kafka unreachable` fired, but it repaired nothing.
- **Definition of Done** (delivered, [life cycle](spec/modules/event-bus.md#34c-life-cycle-of-the-consumer-worker)):
  - On a `CRASH` with `restart: false`, the worker logs the error, waits 3 minutes, closes in order within 15 s and exits with code 1, so that the platform restarts it. A failure while closing does not prevent the exit. On a `CRASH` with `restart: true` it does nothing.
  - When Kafka is unavailable at start, the worker tries again in the same process, with waits of 5 to 60 s and no maximum, and spends no restart. Its periodic tasks run meanwhile.
  - A normal shutdown also has the limit of 15 s to close.
  - `Kafka unreachable` reads the highest age of the last 10 minutes and fires above 120 s for 1 minute, so a restart during an outage does not resolve it. The [production runbook](runbooks/production-observability.md#kafka-unreachable) has its steps.
- **Dependencies**: None pending.
- **Risks**: Several long outages of a Kafka that comes and goes can add up to 300 restarts, because Railway does not document that its count returns to 0; `Consumer worker stopped sending data` then warns, after about 5 minutes without an active alert. While Kafka comes and goes, each restart delays the periodic tasks. The alert can fire with an outage of 2 to 3 minutes and resolves up to 10 minutes late.
- **Out of scope**: an alert on short outages that repeat ([Iteration 45o](#iteration-45o-proposal-unscheduled-alert-on-repeated-kafka-outages)) and spaced attempts when the database is unavailable at start ([Iteration 45p](#iteration-45p-proposal-unscheduled-space-the-attempts-of-the-consumer-worker-when-the-database-is-unavailable-at-start)).
- **Prompt for /speckit.specify**:
  ```text
  RESTART THE CONSUMER WORKER WHEN ITS KAFKA CONSUMER STOPS FOR GOOD
  WHY: After an error that kafkajs does not retry, the consumer worker stays alive without reading events until someone restarts it by hand.
  WHAT: On a consumer crash that kafkajs will not restart, log the error, close in order and exit with a failure code so that the platform restarts the process. Do nothing when kafkajs restarts by itself. Decide how a long broker outage avoids spending the platform's maximum number of restarts.
  ```

## Iteration 45o (Proposal, unscheduled): Alert on Repeated Kafka Outages

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ⬜ Pending (proposal). Optional, with lower priority than [Iteration 45n](#iteration-45n-restart-the-consumer-worker-when-its-kafka-consumer-stops-for-good).
- **Value delivered**: Short Kafka outages that repeat for hours raise an alert, so an unstable broker is seen before it stops the delivery of events.
- **Why**: `Kafka unreachable` fires after 2 to 3 minutes without contact, so that it does not fire at each redeploy, and it misses shorter outages, even when they repeat for hours. `Consumer group keeps rebalancing` needs more than 10 joins in 15 minutes, and it misses them too when they are spread over hours.
- **Definition of Done**:
  - One prod alert rule fires when the consumer worker loses Kafka several times in a few hours. The starting point is 3 times in 3 hours, to adjust in its spec.
  - Normal redeploys do not fire it.
  - The runbook states the threshold and the steps.
- **Dependencies**: None pending.
- **Risks**: A redeploy also makes the worker join its group again, so a count of joins alone can confuse both. The spec must first check whether the existing metric `agro.consumer.group.joins` is enough, before it adds another one.
- **Prompt for /speckit.specify**:
  ```text
  ALERT ON REPEATED KAFKA OUTAGES
  WHY: Short losses of Kafka that repeat for hours fire neither the alert of an unreachable Kafka nor the one of a rebalancing consumer group.
  WHAT: Add one prod alert that fires when the consumer worker loses Kafka several times in a few hours, starting from 3 times in 3 hours, without firing on normal redeploys. Check first whether the existing metric of consumer group joins is enough.
  ```

## Iteration 45p (Proposal, unscheduled): Space the Attempts of the Consumer Worker When the Database Is Unavailable at Start

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ⬜ Pending (proposal).
- **Value delivered**: A long outage of the database does not leave the consumer worker stopped once the database is back.
- **Why**: When the database is unavailable at start, the worker tries a few times, exits with code 1 and spends one restart of the platform. A long outage could spend the limit of 300. It is unlikely: it must coincide with a start of the worker, and the application does not work without its database either, so the owner notices it soon.
- **Definition of Done**:
  - While the database is unavailable at start, the worker tries again in the same process with spaced attempts, and spends no restart.
  - A start that fails for another reason, such as claims that expire before the topic retention, still ends at once.
  - A shutdown request interrupts the wait.
  - An alert stays active during the outage, and the runbook states it.
- **Dependencies**: Iteration 45n.
- **Risks**: The alert `MongoDB connection failed at start` looks for a text that each failed start logs. The spec must keep it working when the process no longer exits.
- **Prompt for /speckit.specify**:
  ```text
  SPACE THE ATTEMPTS OF THE CONSUMER WORKER WHEN THE DATABASE IS UNAVAILABLE AT START
  WHY: Each start without the database ends the process and spends one restart of the platform, so a long outage could leave the worker stopped after the database is back.
  WHAT: While the database is unavailable at start, try again in the same process with spaced attempts, as the worker already does with Kafka. Keep the immediate end for any other failure, and keep an alert active during the outage.
  ```

---

## Iteration 45q: Latency Targets That Tell a Slow Route From a Normal One

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: ⬜ Pending (asked by the owner on 2026-12-28).
- **Value delivered**: The dashboards mark as slow only what is slow, so a real problem stands out.
- **Why**: Every latency panel uses the budgets of 100 ms for reads and 150 ms for writes, and most of the catalog routes go over them. The table of the slowest routes also shows the highest p95 of any moment of the range: with little traffic, one slow request is enough to give that value. On 2026-12-28 it showed 755 ms for `/api/v1/plants/:id`, 427 ms for `/api/v1/plant-relations/` and 257 ms for `/api/v1/plants/`.
- **Definition of Done**:
  - The traces of the slowest catalog routes are read first, to know how much is the database, the network and the code. A cause that can be corrected is corrected or gets its own entry; a target is never raised to hide it.
  - The targets come from at least 7 days of production data and are written in one place, by kind of route (detail, listing, write, computed read).
  - The table of routes shows the usual time and the p95 of the whole range, with the number of requests. A route with too few requests is told apart.
  - The panels of both dashboards, the search of slow traces, the histogram buckets and the runbooks use the new targets.
- **To settle in specify**:
  - The value of each target and the least number of requests.
  - Whether an alert is added. Today no alert reads the latency.
- **Dependencies**: None.
- **Risks**: Targets chosen with the traffic of one person may need a review when there are more.
- **Prompt for /speckit.specify**:
  ```text
  LATENCY TARGETS THAT TELL A SLOW ROUTE FROM A NORMAL ONE
  WHY: Nearly every catalog route is painted as slow, so the panel does not tell which one has a problem, and its table shows the worst moment instead of the usual time.
  WHAT: Study the slowest routes with their traces, set latency targets by kind of route from a week of production data, and show the usual time, the p95 and the number of requests of each route in the dashboards and runbooks.
  ```

# Phase 7: Distributed Event Bus

> **Sequencing note (revised 2026-11-13):** The event bus is built **foundation-first**. Iterations 45b–45d deliver a fully functional **in-process** event bus (domain-event primitives, the `EventBus` port and the synchronous `InMemoryEventBusAdapter` described in [event-bus.md](spec/modules/event-bus.md) §2.1–2.2), so every cross-module consumer can be authored and tested with **zero broker infrastructure**. The Transactional Outbox (Iterations 46–48) then adds delivery _reliability_, and Kafka (Iterations 49–51) adds _distribution_ — each as a swap-in behind the **same** `EventBus` port, never a prerequisite for the consumer business logic. Consequently Kafka is a late transport detail, not the thing that makes events work.

## Iteration 45r: Alerts That Work With the API Down or With Little Traffic

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md)

- **Status**: 🟡 Partial (built on 2027-01-01, branch `176-low-traffic-alerts`, merged in PR #211). The owner created the [outside check](runbooks/production-observability.md#outside-check-of-the-health-route) by hand on 2027-01-01. Release 2.4.0 is in production since that day, when the owner also uploaded the rules to Grafana Cloud, together with the one of 45n: the 19 rules there match those of `main`. Left: to try that check with a wrong path and see its alert, which is not recorded yet; the check that the first redeploy of the API raises nothing; and the review of the threshold by 2027-02-28.
- **Value delivered**: The owner learns from an alert, and not by opening the application, that the API is down or that something fails again and again.
- **Why**: Two cases raised no alert.
  - An API that stops sends no data, and its rules stay quiet without data. The outbox worker and the consumer worker already had a rule for that case.
  - `API 5xx responses above 5 %` needed at least 10 requests in 5 minutes. With one or two people using the application, a route that always fails does not reach that number.
- **Definition of Done**:
  - A prod alert rule fires when the API has sent no data for 15 minutes, a time that a redeploy does not reach.
  - A prod alert rule fires on 3 `5xx` answers in 15 minutes, whatever the traffic.
  - Both are seen firing on the local stack and going back to normal.
  - The runbooks and the module spec state the thresholds and the steps.
- **Decisions** (agreed with the owner on 2027-01-01):
  - The new `5xx` rule replaces the percentage one, so that one burst raises one alert. One or two failures among a few requests no longer raise any.
  - It adds all routes together, and the failures of outside providers (`503`) count.
  - It counts from the request log and not from the metric, which can miss the first failures of a route.
  - The threshold of 3 is provisional: it is reviewed by 2027-02-28, with the others.
  - An outside check of the health route completes the rule of the silent API, because missing data can also mean that only the export of telemetry failed. It lives only in Grafana Cloud, where the owner created it on 2027-01-01.
  - Left out: restarting the API automatically, because this iteration only warns, and a health route that asks the database, because `MongoDB unreachable` already warns of that failure.
- **Dependencies**: None. It went out in release 2.4.0.
- **Risks**: Alerts at each redeploy, which would teach the owner to ignore them.
- **Prompt for /speckit.specify**:
  ```text
  ALERTS THAT WORK WITH THE API DOWN OR WITH LITTLE TRAFFIC
  WHY: When the API is down no rule fires, because there is no data to count. With little traffic, repeated errors do not reach the least number of requests of the 5xx rule.
  WHAT: Raise an alert when the API stops sending data, and another one on a few 5xx answers whatever the traffic. A redeploy fires neither. Settle how the new 5xx rule lives with the percentage one.
  ```

## Iteration 45s: Stop the Clients That Sweep Unknown Paths

**Spec Module(s)**: [observability-pipeline.md](spec/modules/observability-pipeline.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2027-01-01, branch `175-stop-path-sweeps`). Released in 2.4.0, in production since that day.
- **Value delivered**: A robot that tries names at random is cut off after a few attempts, and the logs keep about ten lines of it instead of hundreds.
- **Why**: The global limiter lets each address make 300 requests in 15 minutes, so a sweep writes up to 300 lines before it stops. The application never asks for a path that does not exist.
- **Definition of Done**:
  - An address that asks for 10 unknown paths in 15 minutes gets `429` until the window ends. An unknown path is a request that nothing in the API serves. It is not the label `unmatched`, which also holds the documentation, the refusals of the global limit and the bodies that cannot be read.
  - Only unknown paths count. A `404` for a record that does not exist never does.
  - Requests with the `Origin` of the web application neither count nor are stopped by this limit, so a person who shares the address of a robot keeps using the application. They keep the global limit, and the refused requests do not use it.
  - It writes one `Rate limit reached` per client and window, with the limiter name `unknownPath`.
  - Under `/docs`, only the page of the documentation and its files answer. Any other path there gets the JSON `404` and counts as unknown. Before, it got the page with a `200`.
- **Decisions**:
  - Agreed with the owner on 2027-01-01: a refused address gets `429` on everything without the `Origin` of the application, except the health check; `/favicon.ico` and `/robots.txt` neither count nor are refused; the limit applies in every environment except the automatic tests.
  - Accepted: the build of the sitemap and a person who reads `/docs` also get `429` if they share the address of a robot, until the window ends.
  - `Origin` is a hint, not a lock: any script can write it. Requests without it are not refused for that reason, and the access to private data never depends on it.
  - No fixed list of addresses: they change often, and the list would always be late.
  - No false answers (honeypot): a robot that gets answers stays, and they protect nothing.
- **Dependencies**: [Iteration 45g](#iteration-45g-watch-attacks-and-unusual-requests) and [Iteration 45h](#iteration-45h-answer-unknown-paths-with-the-apis-json-error). It went out in release 2.4.0.
- **Risks**: Each instance of the API counts on its own, and a deployment starts the count again, as with the other limiters.
- **Prompt for /speckit.specify**:
  ```text
  STOP THE CLIENTS THAT SWEEP UNKNOWN PATHS
  WHY: Robots try hundreds of paths that do not exist, and each one is a line of the log until the global limit stops them.
  WHAT: Answer 429 to an address after a few unknown paths in one window, with one log entry for each window. Count only unknown paths without the Origin of the web application, and do not stop requests that carry it. A 404 for a missing record never counts.
  ```

## Iteration 45b: Establish Domain Event Primitives and Aggregate Recording

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md), [architecture-boundaries.md](spec/modules/architecture-boundaries.md)

- **Status**: ✅ Delivered (2026-11-13, branch `060-domain-event-primitives`). Base `DomainEvent` at `src/Contexts/shared/domain/events/DomainEvent.ts` (+ barrel) and `AggregateRoot.record()` / `pullDomainEvents()` in place; pure in-memory, zero infrastructure coupling. This is the base the EventBus port (45c) and use-case publishing (45d) build on.
- **Value delivered**: Gives every aggregate a first-class, technology-agnostic way to emit domain events — the precondition for any event-driven side effect.
- **Definition of Done**: A base `DomainEvent` type (UUIDv7 `eventId`, `occurredAt`, `aggregateId`, `eventName`, typed `payload`) lives in `shared/domain`. `AggregateRoot` gains `record()` and `pullDomainEvents()` so aggregates buffer events without any persistence or transport coupling. No infrastructure (Mongo, Kafka, Express) is touched.
- **Dependencies**: Iteration 3 (UUIDv7 generation), Iteration 7 (state mutations encapsulated in aggregates).
- **Risks**: None (pure domain, in-memory).
- **Prompt for /speckit.specify**:
  ```text
  ESTABLISH DOMAIN EVENT PRIMITIVES AND AGGREGATE RECORDING
  WHY: Aggregates must be able to express what happened as first-class domain events before any transport or persistence concern exists.
  WHAT: Add a base DomainEvent value object (UUIDv7 eventId, occurredAt, aggregateId, eventName, typed payload) in shared/domain and extend AggregateRoot with record()/pullDomainEvents() buffering, with no infrastructure coupling.
  ```

## Iteration 45c: Define EventBus Port and In-Process InMemory Adapter

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-11-14, branch `061-eventbus-port-adapter`). `EventBus` port (`publish`/`subscribe`) in `src/Contexts/shared/application/eventBus/`, synchronous `InMemoryEventBusAdapter` in `src/Contexts/shared/infrastructure/eventBus/`, and a central subscriber registry (`src/apps/agroApi/wiring/eventSubscriptions.ts`) wired once at container assembly. The registry list is empty this iteration; the first real consumer arrives in 45d.
- **Value delivered**: A working, synchronous event bus for local builds, unit tests and Cucumber ATDD — the entire event-driven architecture becomes exercisable without any broker.
- **Definition of Done**: The `EventBus` port (`publish(events)`, `subscribe(eventName, handler)`) is defined in the application layer and the synchronous `InMemoryEventBusAdapter` (spec §2.2) implements it. A subscriber registry is wired in the Awilix container; handlers dispatch in-process within the current request.
- **Dependencies**: Iteration 15 (automated Awilix DI), Iteration 45b.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  DEFINE EVENTBUS PORT AND IN-PROCESS INMEMORY ADAPTER
  WHY: Consumers must talk to a technology-agnostic port so Kafka can later be swapped in without touching business logic.
  WHAT: Define the EventBus port (publish/subscribe) in the application layer, implement a synchronous InMemoryEventBusAdapter, and register a subscriber map in the Awilix container.
  ```

## Iteration 45d: Publish Domain Events from Use Cases and Wire First In-Process Consumer

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-11-14, branch `062-publish-domain-events`). Two real cross-module producer/consumer pairs run in-process on the shared seam: `Beds.DeleteBed` records `bed.deleted` → `PlantInstances.RemoveCropsOnBedDeleted` removes the bed's crops; `PlantLikes.LikePlant`/`UnlikePlant` publish `plant.liked`/`plant.unliked` only on a genuine change → `Plants` reactors adjust the like counter. Publishing happens as the last step inside `unitOfWork.run()`, so each reactor joins the producing transaction via the ambient Mongo session (commit/abort as one). Reactors are wired by one row each in `EVENT_SUBSCRIPTIONS`; producers reference only the `EventBus` port. The follow-up `PlantLike` demotion is [Iteration 45e](#iteration-45e-demote-plantlike-from-aggregate-root-to-relationship-record).
- **Value delivered**: End-to-end event-driven side effects with zero infrastructure: use cases publish recorded events through the bus and a first real consumer reacts. Unblocks all later consumer iterations (69, 76, 80, 81, 82) so their business logic can be built and tested now, before any broker exists.
- **Definition of Done**: Application use cases pull aggregate events after a successful mutation and publish them via the `EventBus` port; at least one real cross-module consumer runs in-process and is covered by unit + ATDD tests.
- **Dependencies**: Iteration 45c, Iteration 24 (ACID transactions).
- **Risks**: In-process handlers share the request lifecycle; long-running side effects must stay deferrable to the async tiers added in Iterations 46–51.
- **Prompt for /speckit.specify**:
  ```text
  PUBLISH DOMAIN EVENTS FROM USE CASES AND WIRE FIRST IN-PROCESS CONSUMER
  WHY: The event-driven side effects must be demonstrably working in-process before reliability (outbox) or distribution (Kafka) are introduced.
  WHAT: Have use cases pull and publish recorded aggregate events through the EventBus after a successful mutation, and implement one real cross-module consumer with unit and Cucumber ATDD coverage.
  ```

## Iteration 45e: Demote PlantLike from Aggregate Root to Relationship Record

**Spec Module(s)**: [architecture-boundaries.md](spec/modules/architecture-boundaries.md), [domain-core.md](spec/modules/domain-core.md)

- **Status**: ⬜ Pending (hygiene cleanup raised while planning 45d, branch `062-publish-domain-events`, 2026-11-14).
- **Value delivered**: Removes an anemic-aggregate smell. `PlantLike` (`id`, `userId`, `plantId`, `likedAt`) protects no invariant and has no state transition — it is a user↔plant relationship record, not a true aggregate root. It was made to extend `AggregateRoot` for no earned reason; once 45d emits `plant.liked`/`plant.unliked` as **use-case-level interaction events** (not facts pulled from the aggregate's buffer), nothing relies on its `record()`/`pullDomainEvents()`, so the inheritance is dead weight that misrepresents the model.
- **Definition of Done**: `PlantLike` no longer extends `AggregateRoot`; it is modelled as a plain relationship record (entity or value object) with its existing fields and `toPrimitives`. The event-recording API is no longer reachable on it. Its persistence mapper, repository (`add`/`remove`/`find`) and the like/unlike use cases keep working unchanged (the events are already owned by the use cases after 45d). No collection, schema, migration, OpenAPI or endpoint change — this is an internal domain-shape cleanup only.
- **Dependencies**: Iteration 45d (must land first: it moves `plant.liked`/`plant.unliked` ownership to the use cases, which is what frees `PlantLike` from needing the aggregate event buffer).
- **Risks**: None functional — behaviour is identical. Only risk is forgetting a caller that still expects `record()`/`pullDomainEvents()` on `PlantLike` (none expected after 45d); the wiring test and unit tests guard it.
- **Prompt for /speckit.specify**:
  ```text
  DEMOTE PLANTLIKE FROM AGGREGATE ROOT TO RELATIONSHIP RECORD
  WHY: PlantLike holds no invariant and no state transition — it is a user↔plant relationship record, and extending AggregateRoot misrepresents the model and leaves a dead event-recording API on it once like/unlike events are owned by the use cases.
  WHAT: Stop PlantLike extending AggregateRoot; model it as a plain relationship record keeping its fields and toPrimitives, with no change to its persistence mapper, repository, use cases, collection, contract or endpoints.
  ```

## Iteration 46: Create Transactional Outbox Collection

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered. The collection comes from the migration `20261114120000-create-outbox-collection`.
- **Value delivered**: Adds a **reliability** layer to the existing in-process event bus: a database staging area so events survive crashes and are delivered at-least-once (no ghost events, no lost events). The `EventBus` port and its consumers from Iterations 45c–45d are unchanged.
- **Definition of Done**: An `outbox` collection is added to MongoDB schema.
- **Dependencies**: Iteration 45d.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  CREATE TRANSACTIONAL OUTBOX COLLECTION
  WHY: Publishing events directly to an external broker before DB commits succeed causes ghost events.
  WHAT: Create an outbox database collection to store serialized domain events temporarily.
  ```

## Iteration 47: Write Domain Events to Outbox within Transactions

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md), [cultivation-logs.md](spec/modules/cultivation-logs.md)

- **Status**: ✅ Delivered (2026-11-14, branch `065-write-outbox-transactions`). Staging is delivered generically behind the `EventBus` port: an `OutboxEventBusAdapter` decorates the in-process bus and, on `publish`, stages every event into the `outbox` collection through a new `OutboxRepository` (joining the active unit-of-work session via `MongoSessionContext`) before dispatching to in-process handlers — so the outbox write commits or rolls back atomically with the aggregate mutation, with zero per-use-case wiring. `DomainEvent.toPrimitives()` serialises the self-contained event; each record stores `_id` = UUIDv7 `eventId`, `eventName`, `aggregateId`, `occurredAt`, the complete `payload`, and `createdAt`, omitting `processedAt` entirely (never `null`). `DeleteBed` was made retry-safe (events drained once before `unitOfWork.run`). No new migration, no OpenAPI/contract change. Forwarding (Change Stream tailer) and cleanup stay in Iterations 48+.
- **Value delivered**: Guarantees atomic domain state and event logging without ghost events.
- **Definition of Done**: Application use cases write target aggregates and outbox event records atomically within single MongoDB client sessions.
- **Dependencies**: Iteration 24, Iteration 46.
- **Risks**: Increased write latency.
- **Prompt for /speckit.specify**:
  ```text
  WRITE DOMAIN EVENTS TO OUTBOX WITHIN TRANSACTIONS
  WHY: Events must be persisted in the exact same transaction as the state mutation they represent.
  WHAT: Update application use cases to persist aggregates and log serialized events into the outbox atomically via ClientSessions.
  ```

## Iteration 48: Implement MongoDB Change Stream Tailer for Outbox

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-11-14, branch `066-outbox-change-stream-tailer`). A standalone worker (`src/apps/outboxWorker/`, a second composition root fully decoupled from the Express API — run exactly 1 replica) watches the `outbox` collection with a Change Stream filtered to inserts and forwards each staged event, in ascending `_id` (UUIDv7 commit) order carrying its full stored representation, to a technology-agnostic `EventForwarder` seam (this iteration's only adapter is a `LoggingEventForwarder` no-op; Kafka is Iteration 49). Progress is persisted after each forward in a new singleton `outbox_progress` collection (DDL migration `20261114130000-create-outbox-progress-collection`) as two artifacts: the change-stream resume token (seamless restart resume, no replay) and the `_id` high-water mark. On an unresumable change stream (`ChangeStreamHistoryLost` 286 / `CappedPositionLost` 136 — classified by code, never message text) it drains the stranded backlog via an index-served `find({ _id: { $gt: lastForwardedId } }).sort({ _id: 1 }).hint('outbox_processedAt_id')` (verified by `explain` to use `IXSCAN` with no `SORT` stage), then re-establishes a fresh live watch from now without replaying the drained backlog; a transient drop with a still-valid token reconnects and resumes live without entering fallback. **Known loss window (closed in [Iteration 49](#iteration-49-route-events-to-kafka-domain-topic-by-partition-key)):** draining _before_ reopening the live watch leaves a brief gap — events committed between the catch-up query finishing and the fresh watch's start point are skipped, and a crash mid-catch-up (only the high-water mark is persisted, the resume token is cleared) reopens live from now without re-draining the remainder. Harmless while the only forwarder is the no-op `LoggingEventForwarder`; the at-least-once closure (open the live watch before draining and tolerate the overlap) lands with the Kafka adapter. `processedAt` is never read or written (reserved for the Iteration 49+ cleanup). npm scripts `worker:dev` / `start:worker`.
- **Value delivered**: Enables decoupled, high-performance asynchronous event dispatching.
- **Definition of Done**: A background worker tails the `outbox` collection via Change Streams, processing unpublished entries.
- **Dependencies**: Iteration 46.
- **Risks**: Change stream socket drops.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT MONGODB CHANGE STREAM TAILER FOR OUTBOX
  WHY: Tailing database writes asynchronously ensures at-least-once non-blocking delivery.
  WHAT: Build a Change Stream tailer to poll the outbox collection for new inserts, including a fallback polling query for rotated oplogs.
  ```

## Iteration 48b: Recover a Stalled Outbox Worker via Watchdog Self-Exit

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered. `OutboxWatchdog` runs in the outbox worker.
- **Value delivered**: Gives the standalone outbox worker (Iteration 48) **automatic recovery from an _alive-but-stuck_ state** — process up, change stream silently dead, no forwards progressing — which today nothing detects or fixes. The worker is a Singleton (exactly 1 replica), so a silent stall has no second replica to cover it. The worker already `process.exit(1)`s on `uncaughtException`, `unhandledRejection` and `start()` failure, cases the hosting platform's restart policy already recovers; the only uncovered gap is the stall with **no crash**. This iteration closes it with a **watchdog that turns "stuck" into "crash"**: an in-process timer that, when the tailer has not made progress within a configured window (distinguishing a quiet-but-healthy idle worker from a stuck one), logs and calls `process.exit(1)`, letting the platform restart policy bring the worker back. Resume token + fallback catch-up mean a restart loses nothing.
- **Why this shape (Railway deployment reality)**: The API and the worker run as **separate Railway services**. Railway's `healthcheckPath` gates the zero-downtime traffic switch of a deploy, and a worker serves no traffic. Railway also calls it on a running service (every 30 s, seen in the API on 2026-12-27; this text said before that it did not), but nothing shows that a failed check restarts the service. The only known thing that restarts an already-running Railway service is the **restart policy, which fires on process exit (code ≠ 0)**. A `/health` endpoint returning non-2xx could therefore **not be relied on for an automatic restart**, and a worker service typically exposes no public networking to poll anyway. Self-exit is the platform-idiomatic recovery mechanism here; an HTTP endpoint is not.
- **Definition of Done**: The worker (`src/apps/outboxWorker/`) runs a watchdog that reads tailer liveness state (`running`, timestamp of the most recent successful forward) through the existing `OutboxTailer` seam (or a small status port) **without coupling the watchdog to the change-stream internals**. When the tailer is not running, or a forward-progress deadline elapses while there is pending work (idle ≠ stuck — a quiet outbox with no new events must **not** trip it), the watchdog logs a diagnostic and calls `process.exit(1)`. The stall threshold is configurable (e.g. `OUTBOX_WORKER_STALL_TIMEOUT_MS`) and documented, along with the expectation that the Railway restart policy performs recovery. Graceful shutdown (`SIGTERM`/`SIGINT`) stops the watchdog cleanly. No HTTP server and no exposed port are added.
- **Out of scope / deferred**: A `/health` HTTP endpoint and external alerting (an uptime check pinging the worker to warn before the backlog grows) is **observability, not recovery**, and is deferred to a separate optional iteration — it would require exposing worker networking and an external monitor, and buys nothing for auto-restart on Railway.
- **Dependencies**: Iteration 48.
- **Risks**: A naive watchdog that treats a legitimately idle worker (no new events to forward) as stalled would crash-loop a healthy worker; the deadline must be armed only against **pending, un-forwarded work**, not elapsed wall-clock. A too-short threshold restarts during normal reconnect/backoff windows.
- **Prompt for /speckit.specify**:
  ```text
  RECOVER A STALLED OUTBOX WORKER VIA WATCHDOG SELF-EXIT
  WHY: The singleton outbox worker can enter an alive-but-stuck state (dead change stream, no forwards) with no crash, so the Railway restart policy never recovers it; a failed Railway health check is not known to restart a running service, so only a process exit is sure to trigger a restart.
  WHAT: Run an in-process watchdog that reads tailer liveness through the existing seam and calls process.exit(1) when the tailer is stopped or has made no forward progress against pending work within a configured, documented threshold, distinguishing a quiet-but-healthy idle worker from a stuck one, with no HTTP server added.
  ```

## Iteration 49: Route Events to Kafka Domain Topic by Partition Key

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-11-15, branch `069-kafka-event-routing`). The outbox worker now forwards every staged event to the single Apache Kafka topic `agro.domain.events` through a real `KafkaEventBusAdapter` (`kafkajs` producer, `acks: all`) swapped in behind the unchanged `EventForwarder` seam. The message key is a dynamic partition key derived by the pure application function `derivePartitionKey` with strict precedence `payload.plantInstanceId → payload.bedId → record.aggregateId`, so same-aggregate events share one partition in UUIDv7 commit order; the value is the record's unaltered stored representation (`eventId`, `eventName`, `aggregateId`, `occurredAt`, `payload`). The Iteration 48 catch-up loss window is closed: the tailer opens the fresh live Change Stream **before** draining the rotated-oplog backlog and tolerates the overlap (at-least-once; duplicates acceptable, loss not). Each record is flagged `processedAt` (a `Date`, never `null`, never on publish failure) only after the broker durably acknowledges, via a dedicated `OutboxDispatchRepository`. A single-node Apache Kafka (KRaft) broker was added to the shared Docker Compose stack (same engine local/CI/prod; only `KAFKA_BROKERS` differs), governed solely by the worker's own config slice (fail-fast on missing `KAFKA_BROKERS`). The topic is ensured idempotently (default 6 partitions; replication factor configurable via `KAFKA_TOPIC_REPLICATION_FACTOR`, default 1) at worker startup as a best-effort step (skips creation when present, non-fatal when topic administration is denied, so a managed broker can provision the topic out-of-band); the producer connects on start and disconnects on stop.
- **Value delivered**: Adds **distribution**: the `KafkaEventBusAdapter` (spec §2.3) is swapped in behind the same `EventBus` port used since Iteration 45c, so no consumer business logic changes. Guarantees strict chronological processing order for specific crops or beds via partitioning.
- **Definition of Done**: The tailer publishes events to `agro.domain.events` using dynamic partition keys (`plantInstanceId` or `bedId`). Processed outbox events are flagged.
- **Also closes the Iteration 48 catch-up loss window**: with a real at-least-once consumer behind the seam, the tailer opens the live Change Stream _before_ draining the rotated-oplog backlog and tolerates the overlap (duplicates are acceptable under Kafka at-least-once — loss is not), eliminating the gap between the fallback query and the fresh watch, and the crash-mid-catch-up stranding. Consumer-side dedup is Iteration 50.
- **Dependencies**: Iteration 48.
- **Risks**: Broker connection failures. Over-draining duplicates on the overlap window (bounded, and absorbed by the Iteration 50 idempotence store).
- **Prompt for /speckit.specify**:
  ```text
  ROUTE EVENTS TO KAFKA DOMAIN TOPIC BY PARTITION KEY
  WHY: To prevent race conditions, events for the same bed or plant must be routed to the same physical Kafka partition.
  WHAT: Implement a Kafka EventBus adapter routing messages via plantInstanceId or bedId partitions, and flag them as processed in the outbox.
  ```

## Iteration 49b: Local Kafka Web UI for Developer Observability

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-11-16, branch `070-local-kafka-web-ui`). Developer-tooling only; no application code.
- **Value delivered**: Inspect topics, messages, partitions, consumer groups and lag on the **local** broker from a browser, so published `agro.domain.events` (with their partition key) can be verified locally without waiting for a dev deployment.
- **Definition of Done**: A `kafbat-ui` (Apache-2.0, maintained fork of the former provectus/kafka-ui) service is added to the development Docker Compose stack (`docker/docker-compose.yml`) on `http://localhost:8080`, pointing at the broker through an **internal** listener. The broker is reconfigured with a dual listener — `INTERNAL://agro-api-kafka:29092` for in-network containers and `HOST://localhost:9092` for host clients — in a backward-compatible way, so the host-run outbox worker keeps connecting on `localhost:9092` unchanged. Dev-only: the service is absent from the production stack and off the production request path.
- **Rationale**: The current single listener advertises `localhost:9092`, which an in-network UI container cannot reach (it would resolve the broker's advertised address to its own localhost). The dual-listener split is the standard fix and the only broker change required.
- **Dependencies**: Iteration 49 (needs the broker and the `agro.domain.events` topic).
- **Risks**: None at application runtime — a read-only observability tool outside the production path.
- **Prompt for /speckit.specify**:
  ```text
  ADD LOCAL KAFKA WEB UI FOR DEVELOPER OBSERVABILITY
  WHY: Developers must inspect local topics, messages and consumer lag without deploying to dev.
  WHAT: Add a kafbat-ui service to the development Docker Compose stack and give the broker a dual listener (internal for containers, host for the worker) so the UI can connect in-network while host clients keep localhost:9092. Dev-only, absent in production.
  ```

## Iteration 50: Implement Consumer Idempotence with TTL Store

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-11-16, branch `071-consumer-idempotence-ttl`). Standalone `consumerWorker` app (`src/apps/consumerWorker/`) subscribes to `agro.domain.events` and dedups via a TTL-backed `processed_events` collection (migration `20261116120000-create-processed-events-collection`, TTL 14 days ≥ 7-day topic retention). Each event is claimed and the counter side-effect applied inside one `MongoUnitOfWork` transaction; re-deliveries are skipped as no-ops. The like/unlike counter was migrated off the API's in-process bus onto this consumer; the API's `plant.liked`/`plant.unliked` subscriptions were removed. Deployed on Railway as `dev-consumer-worker`. The Kafka consumer group was renamed from the feature-specific default to the domain-level `agro-domain-events-consumer` (see [Iteration 50b](#iteration-50b-consumer-dispatch-registry-and-event-fan-out) for the one-worker-many-handlers rationale).
- **Value delivered**: Protects asynchronous side-effects against duplicate message processing.
- **Definition of Done**: Kafka consumers implement an idempotence check, tracking processed UUIDs in a store with a TTL.
- **First / reference consumer**: the like-counter handler (`IncrementLikeCountOnPlantLiked` / `DecrementLikeCountOnPlantUnliked`, on `plant.liked` / `plant.unliked`) is migrated to the first real Kafka consumer as the validation case for the idempotence store. It is the lowest-criticality side-effect (a miscounted like is cosmetic), and because a counter increment is itself **not** idempotent, it genuinely exercises the TTL-backed dedup. The higher-criticality bed-deletion crop cascade is deliberately deferred to [Iteration 51b](#iteration-51b-migrate-bed-deletion-crop-cascade-to-async-kafka-consumer), after the full safety net (idempotence + retry/DLQ) is in place.
- **Dependencies**: Iteration 49.
- **Risks**: Redis/Store drops causing idempotence failures.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT CONSUMER IDEMPOTENCE WITH TTL STORE
  WHY: At-least-once delivery guarantees duplicates. Consumers must be strictly idempotent.
  WHAT: Build consumer idempotence validation using a TTL-backed event store (Redis/Mongo) to track processed message UUIDs.
  ```

## Iteration 50b: Consumer Dispatch Registry and Event Fan-Out

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-11-17, branch `072-consumer-dispatch-registry`). Enabling refactor; no new business behavior. `ConsumerWorkerApp.eachMessage` now delegates every parsed `KafkaDomainEventEnvelope` to a single injected `ConsumerDispatcher` that fans it out to all registered consumers whose declared `eventNames` match. Adding a reaction is now "write a handler + append one key to `CONSUMER_REGISTRATIONS`" — the worker's start/stop lifecycle is untouched.
- **Problem**: `ConsumerWorkerApp.start()` wired a **single** handler by hand (`container.resolve('plantLikesCounterConsumer')` → `plantLikesCounterConsumer.handle(envelope)`). Every new reaction (the bed-deletion cascade in [Iteration 51b](#iteration-51b-migrate-bed-deletion-crop-cascade-to-async-kafka-consumer), the seed stock then planned and later replaced by [Iteration 52](#iteration-52-seed-lots-sowing-holes-and-germination-ratio), the Reminder consumers in Iterations 80–82) would otherwise require editing the worker's lifecycle code, which does not scale and couples the app shell to each domain reaction.
- **Value delivered**: Adding an async reaction becomes "write a handler class + register one row", with **zero** changes to `ConsumerWorkerApp`. Mirrors the API-side `EVENT_SUBSCRIPTIONS` registry pattern established in Iterations 45c–45d, bringing the Kafka consumer side to parity with the in-process bus.
- **Definition of Done** (all met):
  - A `DomainEventConsumer` interface + `ConsumerDispatcher` (in `src/Contexts/shared/application/consumers/`) receive each parsed `KafkaDomainEventEnvelope` and fan it out to **all** matching registered consumers; `ConsumerWorkerApp` resolves and delegates to the single `consumerDispatcher` instead of a hardcoded consumer.
  - Each consumer **declares** the event names it handles via `readonly eventNames: ReadonlySet<string>`; the **dispatcher** does the filtering (`eventNames.has(envelope.eventName)`) and only invokes matching consumers. The per-handler self-filter guard is **retained** (now reading the instance `this.eventNames` set instead of the old module-level `SUPPORTED_EVENTS`): it is redundant with the dispatcher on the worker path, but stays load-bearing for the acceptance replay harness (`processStagedEvents`), which calls `consumer.handle` directly for every outbox doc, bypassing the dispatcher's filtering.
  - Consumers are registered one key each in `src/apps/consumerWorker/wiring/consumerRegistry.ts` (`CONSUMER_REGISTRATIONS`, mirroring `EVENT_SUBSCRIPTIONS`); `buildConsumerDispatcher(container)` resolves them. These live in the separate `ConsumerContainerCradle`, not the agroApi cradle, so `EXPLICIT_NAMES` / `validate-wiring` are untouched.
  - **No fail-fast**: the dispatcher runs every matching consumer sequentially, accumulates errors, emits one `error`-level log per failing consumer (`{ consumer, eventId, eventName }`), and throws a dispatch failure (an `AggregateError` in 50b, upgraded to a `ConsumerDispatchFailure` carrying per-consumer failures in Iteration 51) so the message is **not** acknowledged (offset not committed) — the seam the Iteration 51 retry/DLQ flow plugs into. All-succeed (or no-match) resolves and the offset advances.
  - Unit tests cover fan-out to multiple consumers, dispatcher-side event-name filtering, idempotence preserved per consumer (no dispatcher-level dedup), and the no-fail-fast + aggregated-throw contract.
  - The like-counter consumer is registered through the new seam with byte-for-byte identical behavior; its unit + Cucumber suites pass unchanged (regression-safe).
- **Topology decision (recorded 2026-11-17)**: **one worker, one consumer group (`agro-domain-events-consumer`), many in-process handlers.** The consumer group is domain-level, not per-reaction; all handlers share the single group and advance one offset. Rationale: the worker receives the entire `agro.domain.events` stream regardless of group name — Kafka does **not** filter by group, the dispatcher's `eventNames` match does — so fan-out in-process is the simplest correct model and keeps one deployment.
  - **Deferred alternative — group-per-reaction**: give a reaction its own `kafka.consumer({ groupId })` (same process or a separate deployment) only when it needs **offset or fault isolation** (a slow/failing handler must not block others' offset commits) or independent scaling. Distinct groups each receive a full copy of the stream; a shared group load-balances partitions, so a second consumer added to the **same** group would starve the first of half the events — the exact symptom seen on 2026-11-17 when the outbox-worker briefly joined this group via a shared group/client-id. Keep group-id and client-id distinct per service.
- **Dependencies**: Iteration 50.
- **Risks**: In the single-group model a slow or failing handler blocks the shared offset commit for all handlers (accepted at current scale; group-per-reaction is the escape hatch). Handler execution order within one envelope must not be relied upon for correctness.
- **Prompt for /speckit.specify**:
  ```text
  CONSUMER DISPATCH REGISTRY AND EVENT FAN-OUT
  WHY: The consumer worker hardcodes a single handler; each new async reaction must not require editing the worker's lifecycle code.
  WHAT: Introduce a consumer dispatch registry in the consumerWorker app that fans each parsed domain-event envelope out to all registered consumers, each self-filtering by the event names it declares. ConsumerWorkerApp delegates eachMessage to the dispatcher instead of resolving one consumer. Register the existing like-counter consumer through the new seam with no behavior change, and keep a single domain-level consumer group (agro-domain-events-consumer) with group-per-reaction documented as the deferred isolation option.
  ```

## Iteration 51: Build Progressive Retry and DLQ Consumer Flows

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (branch `073-progressive-retry-dlq`, 2026-11-17). The `consumerWorker` moved to an `eachBatch` loop with manual offset resolution; retryable failures republish up a fixed ladder (`retry.5s → retry.30s → retry.5m`, attempt count in Kafka headers) with non-blocking pause+seek+timed-resume delay gating; exhausted budgets, non-retryable domain-validation errors, and corrupt attempt counts route to `agro.domain.events.dlq` with failure metadata and exactly one `domain-event.dead-lettered` structured-log alert. Retry state is Kafka-header-only (no Mongo schema change). The administrative **DLQ replay tool** remains deferred / out of scope.
- **Value delivered**: Secures event processing against transient drops and poison pills without blocking partitions.
- **Definition of Done**: Processing failures are redirected to progressive retry topics (`retry.5s`) and eventually to a DLQ.
- **Dependencies**: Iteration 50.
- **Risks**: Infinite message loops if offset commits fail.
- **Prompt for /speckit.specify**:
  ```text
  BUILD PROGRESSIVE RETRY AND DLQ CONSUMER FLOWS
  WHY: Poison pills or transient DB drops must not block healthy messages in the same partition.
  WHAT: Route consumer exceptions through progressive delay topics. If retries are exhausted, route to a Dead Letter Queue (DLQ).
  ```

## Iteration 51b: Migrate Bed-Deletion Crop Cascade to Async Kafka Consumer

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (branch `074-async-crop-cascade`, 2026-11-17). First business side-effect moved off the in-process bus onto Kafka. `RemoveCropsOnBedDeletedConsumer` (consumer `bed-deleted-crop-cascade`, registered in the worker's `CONSUMER_REGISTRATIONS`) zod-parses the payload with `bedDeletedPayloadSchema` and runs the `processed_events` claim + `markAllInBedAsRemoved` in one unit of work; a malformed payload is non-retryable and dead-letters. `OrphanedCropSweeper` runs in the same worker every `CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS` (default 5 min), taking over only beds deleted more than 10 minutes ago (past the default retry ladder) and attributing removals to the bed's deleter at its `deletedAt`, served by the partial index `beds_soft_deleted_deletedAt` (migration `20261117120000`). The in-process subscription, its wiring and the `RemoveCropsOnBedDeleted` handler are removed, so `EVENT_SUBSCRIPTIONS` is empty again. Decision: [ADR 0005](adr/0005-async-bed-deletion-crop-cascade.md); operations: [runbook](runbooks/bed-deleted-crop-cascade.md). The end-to-end latency histogram (`occurredAt` → `removedAt`) remains a future observability task; consumer lag is the operational proxy for the p99 < 30 s target.
- **Value delivered**: Decouples PlantInstances from Beds **at runtime** — deleting the crops of a bed stops happening synchronously inside the bed-deletion request and becomes an asynchronous consumer of `bed.deleted`. The bed-deletion API no longer blocks on, or fails because of, the crop cascade.
- **Consistency-model change (the real crux, not just "unplug/plug")**: Today `DeleteBed.execute` publishes **inside** its `unitOfWork.run`, so the in-process `RemoveCropsOnBedDeleted` runs in the **same Mongo transaction** as the bed soft-delete — bed removal and crop removal are atomic all-or-nothing. Moving async **deliberately gives up cross-aggregate atomicity** (an anti-pattern under "one transaction = one aggregate") and replaces it with the correct DDD guarantee: the only atomicity that matters — _event persisted iff bed deleted_ — is preserved by the existing transactional outbox (`stage` is inside the same transaction); delivery to the cascade becomes reliable-eventual (at-least-once + idempotence). This trade is captured in a short ADR before implementation.
- **Definition of Done**:
  - A dedicated `DomainEventConsumer` (pattern of `PlantLikesCounterConsumer`) consumes `bed.deleted`, registered in `CONSUMER_REGISTRATIONS` / the consumer cradle (not the API container). The consumer **zod-parses the loose envelope payload** into a typed bed shape — the shared `kafkaDomainEventEnvelopeSchema.payload` only types `plantId`/`userId`/`likedAt`, so `ownerId`/`deletedBy` must be parsed explicitly (no `any`); `bedId` comes from `envelope.aggregateId` and the removal timestamp from `envelope.occurredAt`.
  - The `processed_events` claim and `markAllInBedAsRemoved` run inside **one** `unitOfWork.run`, so a crash between claim and removal cannot mark the event processed without applying it. (`markAllInBedAsRemoved` is naturally set-to-state idempotent; the Iteration 50 store reinforces it.)
  - The API's in-process subscription for `bed.deleted` is removed (`removeCropsOnBedDeleted` registration in `container.ts`, the now-unused `BedDeleted` import, and the matching `EXPLICIT_NAMES` entry in `scripts/wiringIntrospection.ts`, all in the same change).
  - **Reconciliation sweeper (self-healing safety net)**: a periodic job removes crops still `ACTIVE` whose bed is soft-deleted, reusing `markAllInBedAsRemoved`. This turns the DLQ worst case from "crops orphaned indefinitely and silently" into "orphaned until the next sweep" — the system converges even if the consumer or DLQ fails.
  - **DLQ observability**: an alert on DLQ depth / consumer lag and a reprocessing runbook, so a terminal cascade failure is visible (it no longer surfaces in the HTTP request).
  - Acceptance/contract tests updated to the **async semantics** (drain staged events before the `Then`, rather than asserting synchronous removal in the `When`), plus a reconciler test.
- **Why after Iteration 51 (not earlier)**: the crop cascade is a data-integrity concern, so the full safety net — idempotence **and** retry/DLQ — must exist before the logic moves async. Its natural idempotence gives headroom but does not justify jumping ahead of the DLQ.
- **Rollout (expand-contract, not big-bang)**: Phase 1 — deploy the consumer **with** the in-process subscription still active (double execution, but idempotent → zero risk); observe it processes cleanly. Phase 2 — remove the in-process subscription. A Phase 1 regression reverts to just backing out the consumer.
- **Pre-production timing**: the service has not yet shipped to production (`beds`/`plant_instances` empty), so there is **no backfill and no data at risk** — the ideal moment to change a consistency model.
- **Dependencies**: Iteration 51.
- **Risks**:
  - **Loss of cross-aggregate atomicity** (see Consistency-model change) — accepted consciously, documented in the ADR, and backstopped by the reconciliation sweeper + DLQ alerting.
  - **Terminal DLQ failure** leaves crops `ACTIVE` under a soft-deleted bed — mitigated by the sweeper (convergence) and the DLQ alert/runbook (visibility).
  - **Eventual-consistency window** — a bed is deleted while its crops are still active until the consumer processes the event; must be acceptable to the read models and clients that observe both. Define an explicit target (e.g. p99 removal < N s) and confirm `PlacePlantInstance` rejects placement into a soft-deleted bed, so no crop is added into the window after the cascade has already run.
- **Prompt for /speckit.specify**:
  ```text
  MIGRATE BED-DELETION CROP CASCADE TO ASYNC KAFKA CONSUMER
  WHY: Deleting a bed's crops should not run synchronously inside the bed-deletion request; decouple PlantInstances from Beds at runtime. This intentionally trades cross-aggregate transactional atomicity for the correct DDD model: eventual consistency between aggregates, with the transactional outbox preserving the only atomicity that matters (event persisted iff bed deleted).
  WHAT:
  - Add a bed.deleted DomainEventConsumer (pattern of PlantLikesCounterConsumer) that zod-parses the loose payload into a typed bed shape (ownerId/deletedBy from payload; bedId from aggregateId; timestamp from occurredAt), and runs the processed_events claim + markAllInBedAsRemoved inside one unitOfWork transaction. Register it in CONSUMER_REGISTRATIONS / the consumer cradle.
  - Remove the API's in-process bed.deleted subscription (removeCropsOnBedDeleted in container.ts, the unused BedDeleted import, and the EXPLICIT_NAMES entry in wiringIntrospection.ts).
  - Add a reconciliation sweeper that removes still-ACTIVE crops whose bed is soft-deleted, reusing markAllInBedAsRemoved, so the system self-heals even when the consumer or DLQ fails.
  - Add DLQ-depth / consumer-lag alerting and a reprocessing runbook.
  - Update acceptance/contract tests to async semantics (drain staged events before asserting), and add a reconciler test.
  - Record an ADR for the consistency-model change (atomic -> eventual) with alternatives considered.
  - Roll out expand-contract: deploy consumer alongside the in-process subscription first (idempotent double-run), then remove the in-process subscription.
  ```

## Iteration 51c: Harden the Consumer Idempotence Seam (Review Follow-ups of 51b)

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (branch `075-harden-consumer-idempotence`, 2026-11-18). The consumer idempotence protocol lives in IdempotentDomainEventConsumer, lost claims are told apart from write conflicts and business errors via EventAlreadyClaimedException and DomainConcurrentModificationException, the orphaned-crop query is owned by PlantInstances through OrphanedCropReader, and the sweeper isolates per-bed failures.
- **Value delivered**: The idempotence invariant of [ADR 0003](adr/0003-idempotent-consumers-ttl-claims.md) lives in one place instead of being re-implemented per consumer. A business conflict raised by a consumer's effect can no longer be mistaken for a lost claim and silently acknowledged. The orphaned-crop query moves out of the `Beds` aggregate repository.
- **Definition of Done** (one commit per item, in this order):
  1. **`refactor(events)`: extract the idempotent consumer skeleton.** `PlantLikesCounterConsumer` and `RemoveCropsOnBedDeletedConsumer` repeat the same steps: ignore foreign event names, skip when `processedEventsRepository.has(...)`, run `claim` and the effect in one `unitOfWork.run`, treat a lost claim as a duplicate, log and rethrow anything else. Extract an abstract `IdempotentDomainEventConsumer` (precedent: the abstract `MongoRepository`) in `src/Contexts/shared/application/consumers/`, so each consumer only implements its effect (`protected abstract apply(envelope): Promise<log context>`), plus payload parsing for the crop cascade. Behaviour, log messages and claim stamping (processing time, no `processedAt` argument) stay identical, so the existing consumer tests pass unchanged except for construction. The skeleton gets its own unit tests, and the consumer tests keep only their effect-specific cases.
  2. **`fix(events)`: tell a lost claim apart from any other conflict.** `isDuplicateClaimError` accepts any `DomainConflictException` (and a raw Mongo `code: 11000`) thrown inside the unit of work. A conflict raised by the effect would then be acknowledged as a duplicate while the transaction rolls back the claim and the effect: the event is lost with no error and no DLQ. No current effect raises one (`increment`/`decrement` do not upsert, `markAllInBedAsRemoved` bypasses `handleMongoError`), so the bug is latent. Add a dedicated `EventAlreadyClaimedException` that only `MongoProcessedEventsRepository.claim` throws on the duplicate key, make `isDuplicateClaimError` check only that type, and drop the raw `11000` branch, which leaks a Mongo code into the application layer. Regression test: a `DomainConflictException` thrown by the effect is rethrown, not acknowledged. Update ADR 0003 decision 3.
     2b. **`fix(events)`: retry transactions that gave up on concurrent writes.** An exhausted write conflict inside the unit of work is mapped to `DomainConcurrentModificationException`, a subtype of `DomainConflictException`. It is classified as retryable by `FailureClassifier` so consumers retry transient concurrency collisions through progressive backoff topics before dead-lettering, while preserving 409 Conflict in HTTP API endpoints.
  3. **`refactor(crops)`: move the orphaned-crop query to a PlantInstances read port.** `BedRepository.findSoftDeletedWithActiveCrops` makes the Beds repository know the `plant_instances` collection and `PlantInstanceLifecycleStatus`, and `BedRepositoryMock` cannot honour it (it rejects). Following the `application/queries/*Reader` convention (owned by the consuming module, see `PlantRelations/application/queries/PlantSummaryReader.ts`), add `PlantInstances/application/queries/OrphanedCropReader.ts` (the interface plus `OrphanedCropBed`, today's `SoftDeletedBedRef`) and a Mongo implementation in `PlantInstances/infrastructure/persistence/` with the same aggregation (it still starts from `beds` and uses the partial index `beds_soft_deleted_deletedAt`). Remove the method from `BedRepository`, `MongoBedRepository` and `BedRepositoryMock`. `OrphanedCropSweeper` depends on `orphanedCropReader`, and the consumer worker registers it instead of `bedRepository`. Move the `findSoftDeletedWithActiveCrops` db tests, including the explain-plan test, to the reader's own db test. Update ADR 0005 and the runbook where they name the method.
  4. **`fix(crops)`: stop a single bed from blocking the sweep.** `OrphanedCropSweeper` stops at the first bed whose crops fail to retire. A failure that is permanent for one bed (only seen with corrupted data, e.g. a malformed `deletedAt` that becomes `Invalid Date` and makes `toISOString()` throw) would block every bed deleted after it on every tick. Catch per bed, log the error with the `bedId`, continue, and fail the sweep at the end when any bed failed, so the `Reconciliation sweep failed` alert still fires. Replace the test "stops and propagates a failure to retire the crops of a bed".
- **Out of scope**: an upper bound for `CONSUMER_RECONCILIATION_SWEEP_INTERVAL_MS` (no other interval in the codebase has one).
- **Dependencies**: Iteration 51b. Item 2 builds on item 1, so the fix lands in one place. Item 3 is independent.
- **Validation per commit**: `npm run typecheck`, `npm run lint`, the affected Jest suites (including the `db` project) and the Cucumber features `Beds/delete-bed`, `Beds/reconcile-orphaned-crops` and `plant-likes/likes-count-projection`.

## Iteration 51d: Cascade Location Deletion to Its Greenhouses and Beds

**Spec Module(s)**: [location.md](spec/modules/location.md), [bed.md](spec/modules/bed.md), [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-12-17, branch `130-location-deletion-cascade`)
- **Value delivered**: Deleting a location soft-deletes its greenhouses and beds asynchronously via domain events and worker consumers, cleanly cascading down to crop retirements and reminder dismissals without blocking the HTTP request.
- **Definition of Done**:
  - `DeleteLocation` stages `location.deleted` in the outbox in the same transaction as the location's soft delete.
  - `DeleteContentsOnLocationDeletedConsumer` consumes `location.deleted` in `consumerWorker` and deletes active greenhouses and beds, staging `bed.deleted` events.
  - `LocationContentsCascade` encapsulates atomic loading, soft-deleting, diff updates, and outbox staging.
  - Event lineage propagates ambient `causationId` and W3C trace context across downstream events.
  - `DeletedLocationSweeper` periodically reconciles soft-deleted locations after a 10-minute grace period.
  - Runbook `location-deleted-cascade.md` guides operator triage and DLQ replay.
- **Dependencies**: Iteration 51b, Iteration 58c.

## Iteration 51e: Never Skip the First Message of an Unread Partition

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-12-24, branch `145-prevent-event-loss`, together with [Iteration 51f](#iteration-51f-never-lose-a-domain-event-in-silence)). Found on 2026-12-20 while testing the reminders that follow logged work by hand; the bug predated that change. A saved position that the broker already deleted had the same effect and is corrected too. The catch-up of a new consumer is in the [runbook](runbooks/event-delivery-recovery.md#let-a-new-consumer-catch-up).
- **Value delivered**: No event is lost when the consumer worker starts after it was published, so the reactions of every consumer (cascades, reminder dismissals and completions) always happen.
- **Problem**: `ConsumerWorkerApp` subscribes with `fromBeginning: false`. When a consumer group has no committed offset for a partition yet (a new consumer, a new group or a partition it never read), it starts at the end of the partition. A message written while the worker was stopped is then skipped with no error and no retry.
- **Definition of Done**: A consumer group with no committed offset reads its partitions from the earliest message still kept, and consumer idempotence absorbs the messages it already handled. A test with a real broker publishes while the worker is stopped and checks that the message is handled at start-up. The deploy note says how a new consumer catches up with the messages already kept.
- **Dependencies**: Iteration 50 (consumer idempotence), Iteration 51.
- **Risks**: A new consumer replays every message still kept on its topics; its idempotence and its guards for old events must make that harmless. The retention period of the topics bounds what can be recovered.

---

## Iteration 51f: Never Lose a Domain Event in Silence

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md), [reminders.md](spec/modules/reminders.md), [observability-pipeline.md](spec/modules/observability-pipeline.md), [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-12-24, branch `145-prevent-event-loss`). One pull request with Iteration 51e.
- **Value delivered**: Every change that announces an event produces its effect: the reminders of a crop that was removed go away, the crops of a deleted bed are retired. A failure delays the effect, or an alert tells about it.
- **Problem**: The outbox worker recovered its backlog by id (`_id > lastForwardedId`) and only when the change stream could not resume. An event stored after another one with a higher id, or skipped by the stream, was never sent, and the watchdog did not see it either, because it compared ids too. One event that the broker refused also stopped all the events after it.
- **Outcome**:
  - A periodic search sends every event with no delivery record: at start, after each reconnection and every 30 s. It shares each send with the live reader.
  - An event that the broker refuses stays pending and no longer stops the others.
  - The watchdog restarts the worker when overdue events are not sent, or when the change stream stops receiving events with no error.
  - The consumers read a partition with no valid saved position from its oldest message (Iteration 51e).
  - Late events give the correct result: the like counter stores the number of likes that exist, and a late event about an emptied bed does not dismiss newer reminders.
  - Processed-event claims last 35 days instead of 14 (migration `20261224120000-extend-processed-events-claims`), because the broker can keep a message for about 14 days.
  - A thirteenth alert fires when the consumer worker sends no data for 15 minutes.
  - New runbook: [event-delivery-recovery.md](runbooks/event-delivery-recovery.md).
- **Accepted by the owner (2026-12-24)**: the configuration of Kafka does not change, so an event sent very late can keep a username in the broker after the 90 days ([auth.md §7.1](spec/modules/auth.md#71-account-deletion--right-to-be-forgotten-gdpr-currently-implemented-iteration-91)); a replanted bed keeps its old reminders if the event is late; one watering too many can be planned during the 21 days after the deployment.
- **Closed by [Iteration 51g](#iteration-51g-back-up-the-production-database-and-recover-it)**: after a restore of the database or a change of cluster, the saved position of the outbox worker can be invalid with no error from MongoDB. The worker now discards it by itself.
- **Dependencies**: Iterations 48, 48b, 49, 50 and 51.

---

## Iteration 51g: Back Up the Production Database and Recover It

**Spec Module(s)**: [persistence.md §5.10](spec/modules/persistence.md#510-backups-and-recovery), [event-bus.md](spec/modules/event-bus.md), [auth.md §7.1](spec/modules/auth.md), [location-sharing.md](spec/modules/location-sharing.md)

- **Status**: ✅ Delivered (2026-12-26). In production since 2026-12-25 (release 2.2.0), with its alerts, and rehearsed the same day. The owner checked the first copy made by the schedule (2026-12-26, 03:15 UTC): it is correct.
- **Value delivered**: If the database is lost or damaged, the growers recover their gardens as they were at most about a day before.
- **Problem**: The database provider makes no backups for a cluster of this size. A mistake or the loss of the cluster would destroy every garden for ever.
- **Outcome** ([ADR 0009](adr/0009-encrypted-backups-outside-the-database-provider.md)):
  - A daily process copies the whole database at one single moment, encrypts it and stores it in Cloudflare R2 for about 30 days.
  - Commands restore a copy on a computer, load it into an empty database, mark again the accounts to delete and cancel old passwords.
  - Four alerts: no copy in 26 hours, a copy with far fewer records, a copy that could not be compared, and a reminder every 3 months to restore one.
  - The outbox worker discards by itself a saved position that a recovery made invalid.
  - Runbook: [database-backup-and-recovery.md](runbooks/database-backup-and-recovery.md).
- **Checked on Atlas (2026-12-25)**: a dry run on the development cluster read 28 collections and 8,060 documents at one single moment in 6.6 s.
- **Rehearsed on production (2026-12-25)**: data was changed in the application on purpose. Then the owner stopped the services, deleted the production database and loaded the last copy into the same cluster. The 28 collections, 6,082 documents and every index matched, the application showed the data as before the changes, and a new copy was stored. The services were stopped for about 8 minutes, from 07:55 to 08:03 (CET). **Not rehearsed**: a new cluster with a change of the variables in Railway, and the commands that mark accounts and cancel passwords.
- **Accepted by the owner (2026-12-25)**: the data of an erased account and the invited emails can stay in the encrypted copies for up to about 30 days; a recovery loses up to about 24 hours; the key is checked by hand every 3 months.
- **Later, unscheduled**: the local and CI image of MongoDB is 7.0 and production runs 8.0, so the local image could move to 8.0.
- **Dependencies**: Iterations 45 (alerts), 48, 51f, 91 and 94.

## Iteration 51h (Proposal, unscheduled): Repeat After a Recovery the Changes That the Copy Does Not Have

**Spec Module(s)**: [persistence.md §5.10](spec/modules/persistence.md#510-backups-and-recovery), [auth.md §7.1](spec/modules/auth.md), [location-sharing.md](spec/modules/location-sharing.md)

- **Status**: ⬜ Pending (proposal, 2026-12-25, from the first rehearsal of a recovery).
- **Value delivered**: After a recovery, an erased account stays erased, a stolen password stays useless and an ended access stays ended, with no identifiers copied by hand in the middle of an emergency.
- **Problem**: The load prints four log queries. The operator runs them, copies each account into two commands, and corrects the roles and the shared accesses by hand in the database. It is slow and easy to get wrong when there are many changes.
- **To settle in specify**: how the command reads the logs (a credential that only reads them), what it does when the logs do not reach the date of the copy, and whether it applies everything or asks for each kind of change. It always shows the list and asks before writing.
- **Dependencies**: Iteration 51g.
- **Risks**: A log entry that is missing looks like no change. The command must say from when to when it read, and stop if the logs do not cover that time.
- **Prompt for /speckit.specify**:
  ```text
  REPEAT AFTER A RECOVERY THE CHANGES THAT THE COPY DOES NOT HAVE
  WHY: A recovery brings back erased accounts, old passwords, old roles and ended accesses. Repeating those changes by hand is slow and easy to get wrong in an emergency.
  WHAT: One command that reads from the logs the changes made after the copy (deletion requests, passwords, administrator roles and accesses to shared gardens), shows the list and applies it after a confirmation. It stops if the logs do not cover the time since the copy.
  ```

---

## Iteration 51i (Proposal, unscheduled): Run the Database Migrations Outside the Start of the API

**Spec Module(s)**: [persistence.md](spec/modules/persistence.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28, from the former ideas backlog).
- **Value delivered**: A migration runs once and before the new version, whatever the number of copies of the API.
- **Why**: The API applies the pending migrations when it starts. With one copy that is enough. With several, they start at the same time and only the lock of `migrate-mongo` keeps them apart.
- **Definition of Done**:
  - The migrations run in their own step of the deployment, and the new version starts only if they succeed.
  - The API starts without changing the schema, and says so when a migration is missing.
  - Local start-up and the recovery of a copy keep working with one command.
- **To settle in specify**:
  - How the hosting platform runs a step before the deployment.
- **Dependencies**: None. It is needed before the API runs with more than one copy.
- **Risks**: The recovery runbook relies today on the API applying the missing migrations.
- **Prompt for /speckit.specify**:
  ```text
  RUN THE DATABASE MIGRATIONS OUTSIDE THE START OF THE API
  WHY: The API applies the migrations when it starts, which is unsafe when several copies start at the same time.
  WHAT: Run the migrations in a step of the deployment before the new version starts, keep the local start-up and the recovery simple, and stop the API from changing the schema.
  ```

# Phase 8: Seed Lots & Germination

## Iteration 52: Seed Lots, Sowing Holes and Germination Ratio

**Spec Module(s)**: [seed-bank.md](spec/modules/seed-bank.md), [plant-instance.md](spec/modules/plant-instance.md), [openapi.md](spec/modules/openapi.md), [modules-map.md](spec/modules/modules-map.md)

- **Status**: ✅ Delivered (2026-12-12, branch `120-seed-lots-germination`). `SeedLot` CRUD under `/api/v1/seed-lots` (soft delete, `If-Match`, list filtered by plant); crops carry `seedLotId` and `holeId` from sowing (single and batch) and `germinatedAt`; removal reasons `not_germinated` and `thinned`; `GET /api/v1/seed-lots/{id}/germination-ratio` with `?include=holes`; lots in the personal data export and erased with the account after the crops. Migrations `20261212120000-create-seed-lots-collection` and `20261212121000-plant-instances-seed-lot-index`. See [seed-bank.md](spec/modules/seed-bank.md) and [plant-instance.md §5.1, §5.4](spec/modules/plant-instance.md). A lot that is not the user's live lot of the crop's plant answers `400` even on a removed crop, because the lot check runs before the crop's own rules.
- **Value delivered**: A gardener knows which packet each crop came from, which seeds shared a hole, which seeds never sprouted and which were thinned, and gets a germination percentage per packet and per sowing batch, with no seed counting at the packet (tiny seeds such as oregano cannot be counted).
- **Roadmap Divergence Note** (2026-12-12): replaces the former Iterations 52–55 and 76 (`SeedBatch` with `remainingQuantity`, nested `GerminationTest` trials, a germination rate computed from tests and a Kafka consumer that decremented and refunded stock). Counting seeds in a packet is impossible for small seeds, so the packet is only a record of what it is and where it came from. The germination figure now comes from what the gardener actually sowed, one crop per seed. Stock tracking and lab-style germination tests are not planned; a coarse packet state (full, half, nearly empty, used up) or tests can be added later on the same `SeedLot` without a new entity. The `linkToSeedBank` flag of the layout save (Iteration 67) goes with the stock.
- **Definition of Done**:
  - **`SeedLot`** (user-owned aggregate): `id`, `plantId`, optional `variety`, `origin` (`purchased` | `own` | `exchange`), optional `supplier`, optional purchase or harvest day, optional packet season or expiry day, optional `notes`, `metadata`, `version`. No quantity. CRUD under `/api/v1/seed-lots` with soft delete and `If-Match` like the other resources; paginated list filterable by `plantId`. A lot that has crops is never physically deleted. Included in the personal data export and removed with the account.
  - **Crop at sowing** (single and batch placement): optional `seedLotId` (the lot must be the user's and of the same plant, otherwise `400`) and optional `holeId` (UUID made by the client and shared by the seeds of one hole). Neither is accepted with `boughtSeedling` (`400`). Both come back in `PlantInstanceResponse` and in the history and survive a transplant. `seedLotId` can be corrected by a partial update; `holeId` never changes after sowing. Seeds of one hole follow the usual spatial rules (in a seedbed, different positions).
  - **Germination**: optional `germinatedAt` on the crop (a day, not before `sownAt`, not in the future), set and corrected by a partial update. `CropEndReason` gains `not_germinated` (the seed never sprouted) and `thinned` (discarded when thinning or pricking out). Neither counts for crop rotation; both show in the history. A crop removed as `thinned` counts as germinated even without `germinatedAt`.
  - **Germination ratio computed by the server**, per lot and per batch (batch = same lot, same bed and same `sownAt`): seeds sown, germinated, not germinated and pending (no `germinatedAt`, not removed and still `seeded`), and the percentage germinated / (germinated + not germinated), pending excluded from the denominator. Bought seedlings and crops removed with `mistake` are left out. Optional breakdown per hole (`holeId`: seeds and germinated).
  - **Compatibility**: existing crops have no lot and no hole, stay as they are and never enter a ratio.
  - OpenAPI contract with examples, schemas, mappers, read views, migration for any new index, and acceptance tests.
- **Dependencies**: Iteration 74 (sowing days, seedbeds), Iteration 75 (transplant keeps the new fields), Iteration 84w (crop removal reason), Iterations 91 and 92 (account deletion and data export).
- **Risks**: Several crops share one position-less hole, so the hole is only a grouping label and carries no geometry. The ratio is only as good as the gardener's records: pending crops are shown but never counted.
- **Prompt for /speckit.specify**:
  ```text
  SEED LOTS, SOWING HOLES AND GERMINATION RATIO
  WHY: In a seedbed every sown seed is its own crop (for example a tray of lettuce with 4 holes of 3 seeds, 12 crops, of which 8 sprout and are later transplanted). Today nobody can tell which seeds shared a hole or which packet they came from, nor tell "did not sprout" from "died" or "thinned", so the germination percentage cannot be computed. Seeds in a packet cannot be counted (oregano), so the packet carries no quantity.
  WHAT: (1) User-owned SeedLot (plantId, optional variety, origin purchased/own/exchange, optional supplier, purchase or harvest day, season or expiry day, notes, metadata, version), CRUD with soft delete and OCC, paginated and filterable by plantId, kept while it has crops, included in the data export and deleted with the account. (2) Crop at sowing, single and batch: optional seedLotId (user's lot, same plant, else 400) and optional client-generated holeId; neither with boughtSeedling (400); both in PlantInstanceResponse and history, kept on transplant; seedLotId correctable by PATCH, holeId immutable; spatial rules unchanged. (3) Optional germinatedAt (day, not before sownAt, not in the future), settable and correctable by PATCH, and CropEndReason values not_germinated and thinned that do not count for rotation and appear in the history; thinned counts as germinated. (4) Server-computed germination ratio per lot and per batch (same lot, bed and sownAt): sown, germinated, not germinated, pending, and percentage germinated/(germinated+not germinated), excluding bought seedlings and mistake removals, with optional per-hole breakdown. Existing crops have neither lot nor hole and stay out of the ratios. Document everything in OpenAPI with examples.
  ```

---

## Iteration 52b: Several Seeds in One Hole of an Open Bed

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md), [plant-instance.md](spec/modules/plant-instance.md), [seed-bank.md](spec/modules/seed-bank.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: A gardener who sows directly in a bed puts several seeds in a hole and thins them later, as they do in the ground.
- **Why**: Outside a seedbed every crop keeps its spacing with the others, also with the seeds of its own hole, so the second seed of a hole is refused with `409`.
- **Definition of Done**:
  - Crops with the same `holeId` do not check the spacing between them. The hole keeps the normal spacing with every other crop of the bed.
  - The rule is the same in every operation that checks positions: placement, batch, move, transplant, handover, bed copies and the change of type of a bed.
  - The seeds of a hole stay within a short distance of each other, so a `holeId` cannot be used to skip the spacing of a whole bed.
  - After thinning, the crop that is left is a normal one. Nothing has to be switched back on.
  - Seeds are thinned one by one, with the reasons that exist today.
- **To settle in specify**:
  - The greatest distance between two seeds of a hole.
  - Whether a hole can mix species (for example maize and beans). Proposal: only one species.
  - What a transplant does with a hole that moves whole, as a clump of leeks. Proposal: it stays a hole.
  - The growth status of a seed sown in an open bed. The germination ratio counts as pending only the crops that are still `seeded`.
- **Dependencies**: Iteration 52.
- **Risks**: A flag that turns the spacing off for a crop was discarded: anything could then be planted on top of it, and somebody would have to remember to turn it on again.
- **Prompt for /speckit.specify**:
  ```text
  SEVERAL SEEDS IN ONE HOLE OF AN OPEN BED
  WHY: Sowing several seeds in a hole and thinning later is usual in direct sowing, but the spacing check refuses the seeds of one hole.
  WHAT: Crops that share a holeId do not collide with each other, while the hole keeps its spacing with the rest of the bed. Limit how far apart the seeds of a hole can be, and apply the rule in every operation that checks positions.
  ```

## Iteration 52c: Germination That Counts What the Gardener Sees

**Spec Module(s)**: [seed-bank.md](spec/modules/seed-bank.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: The germination percentage is right without marking every seed.
- **Why**: A seedling that is transplanted without its sprouting day leaves the ratio, although it clearly sprouted. A seed that nobody marked stays pending for ever.
- **Definition of Done**:
  - A crop sown from a lot and transplanted counts as germinated, with or without `germinatedAt`. No day is invented.
  - A pending seed older than the longest germination time of its plant (`phenology.sowing.germinationDays`) is told apart as overdue in the ratio and in the crops of the bed. It is never counted as failed by itself.
  - The ratio can be read also by bed, not only by lot, so a tray has its own percentage.
  - The seeds of one hole can sprout on different days: `germinatedAt` of each crop already allows it, and the tests cover it.
- **To settle in specify**:
  - Whether the seeds without a lot enter the percentage of a bed. Proposal: yes, because the question there is about the tray.
- **Dependencies**: Iteration 52.
- **Risks**: The percentages that the user already sees can change. The release says so.
- **Prompt for /speckit.specify**:
  ```text
  GERMINATION THAT COUNTS WHAT THE GARDENER SEES
  WHY: Transplanted seedlings without a sprouting day are left out of the germination ratio, and seeds that nobody marked stay pending with no notice.
  WHAT: Count a transplanted seed as germinated, tell apart the pending seeds that are past the germination time of their plant without counting them as failed, and give the ratio of a bed besides that of a lot.
  ```

## Iteration 52d (Proposal, unscheduled): Sowing in Rows or Broadcast

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28; the owner left it for later).
- **Value delivered**: A gardener records a row of carrots or a patch of rocket without placing plants one by one.
- **Why**: A crop is one plant with a position. Carrots, rocket or cut-and-come-again spinach are sown in a line or over an area, and nobody counts them.
- **Definition of Done**:
  - A row or an area of a bed can be sown with a species and a day, and thinned, harvested and removed as a whole.
- **To settle in specify**:
  - How it takes space in the bed, enters the rotation and the log, and becomes single plants if some are transplanted.
- **Dependencies**: Iteration 52b.
- **Risks**: It is a new concept for the spatial engine, the layout and the reminders.
- **Prompt for /speckit.specify**:
  ```text
  SOWING IN ROWS OR BROADCAST
  WHY: Some species are sown in rows or broadcast and nobody counts their plants, but the application only knows plants with a position.
  WHAT: Let a gardener sow a row or an area of a bed as one crop, and settle its space, its thinning, its harvest and its rotation.
  ```

## Iteration 52e (Proposal, unscheduled): Warn Before a Seed Lot Loses Its Strength

**Spec Module(s)**: [seed-bank.md](spec/modules/seed-bank.md), [plant.md](spec/modules/plant.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28, from the former ideas backlog).
- **Value delivered**: A gardener uses the old seeds first and sows more of them, before a whole tray fails.
- **Why**: Seeds lose strength with the years, and each species does it at its own pace. The application knows the germination of a lot but does not relate it to its age.
- **Definition of Done**:
  - A lot says when it is near the usual life of the seeds of its plant, or past it.
  - The germination of its own sowings weighs more than its age: a lot that still sprouts well is not marked as bad.
  - It is a hint. It never blocks a sowing nor discards a lot.
- **To settle in specify**:
  - The source of the usual life of the seeds. The field `seedViabilityYears` is marked as not planned in [plant.md](spec/modules/plant.md), and [seed-bank.md](spec/modules/seed-bank.md) leaves these alerts out, so both change.
  - Which date of the lot is used, and how many seeds are needed to trust its own germination.
- **Dependencies**: Iteration 52c.
- **Risks**: Without a curated value for each species, the hint is noise.
- **Prompt for /speckit.specify**:
  ```text
  WARN BEFORE A SEED LOT LOSES ITS STRENGTH
  WHY: Seeds lose strength with age and the gardener learns it when a sowing fails.
  WHAT: Tell when a seed lot is near or past the usual life of the seeds of its plant, giving more weight to the germination of its own sowings, only as a hint.
  ```

# Phase 9: Spatial Engine Core

## Iteration 52f (Proposal, unscheduled): Tell Planned Crops From Real Ones

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (proposal, asked by the owner on 2026-12-30).
- **Value delivered**: The gardener plans the season on the canvas, and a plan never passes for something that was done.
- **Problem**: A crop with a future `sownAt` is a plan only until that day. From then on it looks like any other crop, although nobody sowed it, and nothing in its data says that it was a plan.
- **Definition of Done**:
  - A crop says whether it is planned or real, and the client can list the planned ones.
  - When its day comes, the gardener says that it was done, moves the day or discards the plan. Nothing becomes real by itself.
- **To settle in specify**:
  - What a planned crop does to the space of the bed, the rotation, the reminders, the pest outlook and the seed lot.
  - What happens with the crops with a future day that already exist.
  - Whether a planned transplant or a planned purchase works in the same way. Since [Iteration 72j](#iteration-72j-record-the-planting-of-bought-seedlings), the planting of a bought seedling placed for a later day is confirmed by saving its `boughtSeedling` again once the day comes, and only then is it in the log. That confirms the entry, not the crop: the state "planned" is still pending.
- **Dependencies**: Iteration 72f (`sownHere` confirms a sowing).
- **Risks**: Many rules read the crops of a bed, and each one has to choose what a plan means for it.
- **Prompt for /speckit.specify**:
  ```text
  TELL PLANNED CROPS FROM REAL ONES
  WHY: A crop placed for a future day becomes real when that day comes, even if nobody sowed it.
  WHAT: Keep whether a crop is planned or real. When its day comes, let the gardener confirm it, change the day or discard it. Settle what a planned crop means for space, rotation, reminders, pests and seed lots.
  ```

## Iteration 56: Build 2D Euclidean Proximity Calculator

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md)

- **Status**: ✅ Delivered. The distance lives in `CropSpatialService`.
- **Value delivered**: Provides the math foundation for spacing validation.
- **Definition of Done**: `SpatialService` calculates distances between crops based on mature spacing constraints.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  BUILD 2D EUCLIDEAN PROXIMITY CALCULATOR
  WHY: Ground and raised beds require precise proximity math to enforce plant spacing constraints.
  WHAT: Implement the core 2D Euclidean distance calculation in `SpatialService` matching distances against plant spacing requirements.
  ```

## Iteration 57: Implement SFG 30cm Virtual Grid Snapping

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending. Nothing snaps to cells yet.
- **Value delivered**: Supports highly optimized urban Square Foot Gardening layouts.
- **Definition of Done**: Continuous centimeter placements snap to virtual 30cm cell centers if `isSfg` is enabled.
- **Dependencies**: Iteration 56.
- **Risks**: Snapping logic breaking continuous geometry assumptions.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT SFG 30CM VIRTUAL GRID SNAPPING
  WHY: Urban setups are highly optimized for standardized Square Foot Gardening grids.
  WHAT: Add snapping math to `SpatialService` that quantizes continuous coordinates into 30cm cell centers if `isSfg` is true.
  ```

> **Split on 2026-12-11** (decided with the owner): Iteration 58 was one iteration for the bed shape and the container volume. The front end is blocked on the shape alone (drawing pots and, later, greenhouses), while the volume still has to settle which catalog fields feed it. It is now **58a** (shape, next up) and **58b** (volume). **58c** (greenhouses on the layout) is a front-end request that builds on 58a. The shape contract also changed that day: the 2026-12-10 `circle` with `diameterCm` is replaced by the front end's `shape: { kind }` with `width`/`height` as the bounding rectangle (reasons in 58a).

## Iteration 58a: Round Beds and an Extensible Bed Shape

**Spec Module(s)**: [bed.md](spec/modules/bed.md) §5.2, [spatial.md](spec/modules/spatial.md), [location.md](spec/modules/location.md)

- **Status**: ✅ Delivered (2026-12-12, branch `119-round-bed-shape`). Shipped: `shape` (`rectangle` | `circle`) on every bed, stored by migration `20261211120000-beds-shape` (raises the version only), in every bed read, summary and the personal data export; geometry shared in `Agro/shared/domain/spatial` (`Figure`, `figureContainsPoint`, `figuresOverlap`) with `BedFootprint` in the Beds domain; crops bounded by the real shape on place, batch, update and transplant, with `conflictType: bounds` on single placements too; layout and single placement overlaps by real footprints (a circle's rotation always `0`); `Bed.reshape` and `PATCH /beds/{id}` refusing a shape or size change with `409 bounds` when an active crop would fall outside and with `409` when a placed bed would overlap a neighbour. Removed the unused `BasicSpatialService`. Unblocks the front end.
- **Decided in specify (2026-12-11, with the owner)**: any `PATCH /beds/{id}` that changes `shape`, `width` or `height` is refused with `409` (`conflictType: bounds`) if an active crop would fall outside the result, which folds in [Iteration 65](#iteration-65-block-bed-resizing-if-active-crops-overflow-boundaries). The same change on a placed bed re-checks its footprint against its neighbours (`409`, as when it is moved). Crop bounds keep today's rule: the crop's centre within the shape, edge included. Every read returns `shape`, and a bed without a stored one reads `{ kind: rectangle }`.
- **Value delivered**: A grower can draw a round pot or round raised bed on the location canvas, crops are checked against the real circle, and round beds collide with their real footprint. The contract can take more shapes later (triangles, polygons) without breaking clients.
- **Contract (front-end proposal adopted 2026-12-11; replaces the 2026-12-10 `circle` with `diameterCm`)**:
  - `Bed` gains `shape`, an object discriminated by `kind` (the same pattern as other `kind` fields in the contract). Values now: `{ kind: 'rectangle' }` and `{ kind: 'circle' }`. Optional on create; omitted means `rectangle`. Existing beds stay rectangles (whether reads return `shape` on a bed that never stated one, or the stored document gets it, is settled in specify, keeping the no-persisted-null rule).
  - `width`/`height` stay required on every bed and are always the bed's **bounding rectangle**, whatever the shape. For `circle`, `width == height` (the diameter); otherwise `400`. The front end shows it as "diameter".
  - The contract states that a client treats an unknown `kind` as its bounding rectangle, so a later `polygon` (with `vertices` in the bed's local coordinates) can be added without breaking clients. `polygon` is **not** implemented here.
  - **Why this replaces `diameterCm`**: one size model for every shape (no field that is required for one shape and forbidden for another), and an old client can still draw any future shape by its box.
  - Exposed on `Bed`, `CreateBed`, `UpdateBed`, `PlacedBedSummary`, `UnplacedBedSummary`, `LocationBedSummary` and `ExportedBed`.
  - Any `bedType` can have any shape.
- **Rules**:
  - **Geometry by shape**: the geometry is organised per shape (point containment with a radius; intersection between shapes) so crops, beds and, later, greenhouses (58c) share the same rules.
  - **Crops** (single and batch placement and update, transplant): coordinates still run from 0 to `width` and 0 to `height`; bounds are checked against the real shape (a circle centred at `width/2, height/2`) with today's radius rule. Plant spacing and the `seedbed` rules do not change.
  - **Changing `shape` with `PATCH /beds/{id}`** is allowed; if an active crop would fall outside → `409` with `conflictType: bounds`. To decide in specify: whether the same check also covers `width`/`height` changes, which today are not checked against crops (it would close [Iteration 65](#iteration-65-block-bed-resizing-if-active-crops-overflow-boundaries)).
  - **Bed-to-bed overlap** in `PATCH /locations/{id}/beds-layout` uses the real geometry (circle–circle, circle–rotated rectangle), not the bounding box. A circle's rotation is always stored and returned as `0` (front-end suggestion adopted 2026-12-11): a valid rotation sent for it is accepted and replaced by `0`, and turning a bed into a circle resets it. Overlap keeps today's response (`400`); the contract description of that endpoint, which still says "Axis-Aligned Bounding Box", is corrected.
- **Definition of Done**: `shape` stored, validated and returned everywhere listed above; crop bounds and bed overlaps use the real circle; acceptance scenarios for a round bed (create, crop on the edge inside/outside the circle, shape change refused by a crop, round–round and round–rectangle overlap in the layout); OpenAPI updated and contract-tested; existing beds untouched.
- **Dependencies**: Iteration 56 (proximity), Iteration 67 (layout batch save).
- **Risks**: the new overlap geometry touches the layout check of every bed (regressions on rectangles); the crop radius rule near a curved edge.
- **Prompt for /speckit.specify**:
  ```text
  ROUND BEDS AND AN EXTENSIBLE BED SHAPE
  WHY: The front end cannot draw pots or round raised beds, and the contract must accept more shapes later (polygons) without breaking clients.
  WHAT: Add shape to Bed, an object discriminated by kind: { kind: rectangle } or { kind: circle }; optional on create, omitted means rectangle; existing beds stay rectangles. width/height remain required and are always the bed's bounding rectangle; a circle needs width == height (its diameter), otherwise 400. The contract documents that clients treat an unknown kind as its bounding rectangle (a future polygon with vertices in local bed coordinates; not implemented now). Organise the geometry per shape (point containment with radius, shape intersection) so crops, beds and later greenhouses share it. Crops (POST/PATCH /plant-instances, batch, transplant) keep coordinates from 0 to width/height but are bounded by the real shape (circle centred at width/2, height/2) with today's radius rule; spacing and seedbed rules unchanged. PATCH /beds/{id} may change shape; if an active crop would fall outside, 409 with conflictType bounds (decide whether width/height changes get the same check, closing Iteration 65). Bed overlaps in PATCH /locations/{id}/beds-layout use real geometry (circle-circle, circle-rotated rectangle); a circle's rotation is always stored as 0 (a valid one sent is accepted and replaced by 0). Expose shape in Bed, CreateBed, UpdateBed, PlacedBedSummary, UnplacedBedSummary, LocationBedSummary and ExportedBed. Any bedType can have any shape. Follow roadmap Iteration 58a and bed.md §5.2.
  ```

## Iteration 58b: Implement Container Volumetric Capacity Validation

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md), [bed.md](spec/modules/bed.md)

- **Status**: ⬜ Pending. A bed stores no volume and no depth.
- **Value delivered**: Prevents root-bound stress and soil exhaustion in pot gardening, with the measurements a gardener actually knows: a pot is bought by its diameter and its litres, not by its depth.
- **Container model (decided 2026-12-10 with the owner; replaces the earlier `volumeLiters` + `depthCm` instead of width/height; the footprint comes from 58a)**:
  - **Footprint**: the bed's shape and size from [Iteration 58a](#iteration-58a-round-beds-and-an-extensible-bed-shape) (a round pot is a `circle` whose `width`/`height` is its diameter; a planter is a rectangle).
  - **Containers state their litres**: a `container` bed requires `volumeLiters`, the figure printed on the label, next to its footprint.
  - **Depth is optional and inferred**: the gardener may send a measured `depthCm`. Without it, the depth is computed from the litres and the footprint area, corrected by a fixed taper factor (about ×1.3, a pot whose bottom is about ¾ of its top): a straight cylinder would under-estimate it (a 30 cm, 15 L pot gives 21 cm against the usual 27 cm). Reads say whether the depth was measured or estimated, and an estimated depth makes the root-depth check orientative.
- **Definition of Done**: `SpatialService` compares the plant's root depth with the container depth (measured or estimated, labelled as such) and tracks total soil capacity against `volumeLiters`. Which catalog fields feed the check (`knowledge.rootSystem.depthCm` or `knowledge.soil.availableDepthCm`, and a minimum soil volume per plant, which the catalog does not hold yet) is settled when the iteration is specified.
- **Dependencies**: Iteration 57, Iteration 58a.
- **Risks**: an estimated depth far from the real one (very flared or very straight pots), mitigated by the measured `depthCm` and the orientative label; existing `container` beds without `volumeLiters` (how they are handled is settled in specify).
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT CONTAINER VOLUMETRIC CAPACITY VALIDATION
  WHY: Container gardening relies on finite soil volumes rather than endless 2D planes, and gardeners know a pot by its diameter and litres, not by its depth.
  WHAT: Using the bed shape and size from Iteration 58a as the footprint, a container bed requires volumeLiters and accepts an optional measured depthCm; without it the depth is estimated from litres and footprint area with a fixed taper factor and reported as estimated. SpatialService compares the plant's root depth with that depth (orientative when estimated) and tracks total soil capacity against volumeLiters. Follow bed.md §5.2.
  ```

## Iteration 58c: Greenhouses on the Location Layout

**Spec Module(s)**: [location.md](spec/modules/location.md), [bed.md](spec/modules/bed.md), [spatial.md](spec/modules/spatial.md)

- **Status**: ✅ Delivered. Proposal from the front end (2026-12-11), specified, planned and implemented 2026-12-15 on branch `127-layout-greenhouses`; merged into `develop`. Open questions settled with the owner: the environment stays one stored field, set to `greenhouse` by any write that leaves a bed inside a greenhouse, `409` on changing it while inside, never reset when the bed leaves or the greenhouse goes (the front end patches it); the combined batch replaces `beds-layout` with `PATCH /locations/{id}/layout` (`{ beds, greenhouses }`, every spatial conflict `409`); deleting or unplacing a greenhouse leaves its beds unchanged (deleting the parent location cascades to both, soft-deleting the greenhouse and its beds via Iteration 51d).
- **Value delivered**: A grower draws their greenhouse on the location canvas and puts beds in it; those beds count as greenhouse beds everywhere without setting it bed by bed.
- **Front-end proposal**:
  - New resource inside a location: a greenhouse with `id`, `name`, `width`, `height`, `shape` (the 58a object; only `rectangle` in this iteration), `position` (nullable: not placed) and `rotation`. Own CRUD with ETag/If-Match like beds. Leave room for other structure types later (e.g. a type field with value `greenhouse`) without implementing them.
  - `GET /locations/{id}/layout` returns greenhouses, placed and not placed; the layout ETag counter also covers their changes.
  - `PATCH /locations/{id}/beds-layout` (or an equivalent endpoint) accepts beds and greenhouses in the same atomic batch, so moving a greenhouse with its beds is one valid operation.
  - Spatial rules with the 58a geometry: greenhouses do not overlap each other. A bed is either wholly inside a greenhouse or wholly outside; crossing the wall → `409` with a new `conflictType` (e.g. `structureBoundary`) naming the bed and the greenhouse.
  - **Derived environment**: a placed bed inside a greenhouse reads as `environment: greenhouse` everywhere (Bed, layout, anomaly outlook, thermal progress, export). Outside, the bed's stored `environment` applies (for `indoor`, or a greenhouse the user did not draw).
  - `PlacedBedSummary` and `UnplacedBedSummary` gain the effective `environment`, so the client does not need `GET /beds` for it.
  - Greenhouses are included in the personal data export and in account deletion.
- **Open questions** (for `/speckit-clarify`):
  - A `PATCH` of `environment` on a bed inside a greenhouse: `409`, or stored and applied when the bed leaves it.
  - Deleting a greenhouse with beds inside: refuse with `409`, or leave the beds where they are, back to their stored environment.
  - Today's rule ([bed.md §5.1.1](spec/modules/bed.md)) is that absence is never filled in and layout summaries never carry `environment`. The proposal changes both: the read value becomes derived, and summaries carry it. How an absent stored environment reads outside a greenhouse (absent or `outdoor`) must be decided, and §5.1.1 rewritten.
  - `beds-layout` takes a bare array of beds today; accepting greenhouses in the same batch changes its request body (a new endpoint or a versioned body, agreed with the front end).
  - Does the per-bed rain bypass of [Iteration 86](#iteration-86-bypass-rain-delays-for-indoorgreenhouse-beds) read the derived environment? (It should, for consistency.)
- **Dependencies**: Iteration 58a.
- **Risks**: the derived environment touches every reader of `environment` (outlook, thermal progress, export, reminders); a greenhouse move re-checks every bed in it.
- **Prompt for /speckit.specify**:
  ```text
  GREENHOUSES ON THE LOCATION LAYOUT
  WHY: Growers want to draw their greenhouse and place beds in it, and beds inside should count as greenhouse beds without setting it one by one.
  WHAT: New greenhouse resource inside a location: id, name, width, height, shape (the Iteration 58a object, only rectangle now), nullable position, rotation; own CRUD with ETag/If-Match like beds; room for other structure types later. GET /locations/{id}/layout returns greenhouses (placed and not), and the layout ETag counter covers them. Beds and greenhouses move in one atomic layout batch. Greenhouses do not overlap; a bed is wholly inside or wholly outside a greenhouse, crossing the wall is 409 with a new conflictType (e.g. structureBoundary) naming bed and greenhouse. A placed bed inside a greenhouse reads environment greenhouse everywhere (Bed, layout, anomaly outlook, thermal progress, export); outside, its stored environment applies. Add the effective environment to PlacedBedSummary and UnplacedBedSummary. Include greenhouses in personal data export and account deletion. Resolve the open questions listed in roadmap Iteration 58c.
  ```

## Iteration 58d: Bed Update Conflict Causes Contract

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-12, branch `121-bed-conflict-causes`).
- **Value delivered**: Explicit HTTP 409 error contract for `PATCH /api/v1/beds/{id}` with typed conflict causes (`bounds`, `bedOverlap`, `concurrentModification`), enabling clients to understand why an edit was refused.
- **Definition of Done**:
  - `PATCH /api/v1/beds/{id}` 409 response references dedicated schema `BedUpdateConflictError` with `conflictType` enum (`bounds`, `bedOverlap`, `concurrentModification`) and relevant context fields (`cropId`, `coordinates`, `bedBounds`, `bedId`, `locationId`).
  - Bed footprint collisions in `UpdateBed` return fixed message `'Bed placement collides with another bed'` and `errors: { conflictType: 'bedOverlap', bedId }`.
  - A location changed concurrently while a bed is placed answers `conflictType: concurrentModification` with `locationId`, like a bed changed concurrently does with `bedId`.
  - `duplicateName` discarded as beds have no unique name constraint in the domain or database.
  - Outdated `If-Match` version precondition failure remains 412 (`PreconditionFailedError`).
  - Unit contract tests with Express and `assertResponseMatchesOpenApi` prove all three conflict causes match the OpenAPI contract without requiring MongoDB.
  - Acceptance scenarios in `bed-shape.feature` and `update-bed.feature` verify `errors.cropId` on bounds conflicts, `bedOverlap` with `bedId` on movement and rotation collisions, and cross-location placement acceptance.

## Iteration 58e: Duplicate Bed ×N (Bed Copies)

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [location.md](spec/modules/location.md), [plant-instance.md](spec/modules/plant-instance.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-12, branch `122-bed-copies`).
- **Value delivered**: Allows gardeners to replicate any of their beds 1 to 20 times in a single atomic transaction, optionally cloning their living crops with their relative positions, automatically numbering copies without name collisions, and immediately continuing layout reordering with the returned location layout ETag.
- **Definition of Done**:
  - `POST /api/v1/beds/{id}/copies` accepts `{ includeCrops: boolean, copies: Array<{ id: UUID, position: { x, y } }> }` (1–20 copies with unique client-supplied IDs, strict validation).
  - Copies automatically receive numbered names `<original name> N` starting from the lowest available $N \ge 2$ not held by active beds of the user or earlier copies in the request, matched case/accent-insensitively (`es` collation, strength 1). Bed names are explicitly documented as non-unique and never the cause of a `409 Conflict`.
  - Each copy inherits dimensions, shape, depth, bedType, environment, rotation, and locationId; netOrientation is computed from the location's northAngle; geographic snapshot is taken from the target location.
  - When `includeCrops: true`, every living crop (`seeded`, `planted` or `growing`) is replicated with the same plantId and relative coordinates, sown on the current UTC date, in status `seeded` (for seedbeds) or `planted` (for all others), with fresh metadata, its seed lot unless deleted, a new sowing hole per copy shared as in the original, and no other optional field. No arbitrary cap on crops is imposed; large-scale duplication is validated (tested with 1,200 crops created in a single request).
  - Strict atomic validation: duplicate copy IDs or collision against existing placed beds or earlier copies in the same request reject the entire request with `409 Conflict` (`conflictType: 'bedOverlap'`, `bedId`, and `copyIndex`), leaving the location version and layout completely untouched.
  - Transactional concurrency: runs within `unitOfWork.run`, confirming the original bed version and advancing the location version once; the response returns `201 Created` with `ETag` matching the location layout tag (`"<location.version>-<digest>"`).

## Iteration 58f: Sowing Hole and Seed Lot in the Location Layout

**Spec Module(s)**: [location.md](spec/modules/location.md), [openapi.md](spec/modules/openapi.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ✅ Delivered (2026-12-14, branch `123-layout-crop-hole-lot`).
- **Value delivered**: The layout editor draws each sowing hole as one mark and tells the seed lot of every crop from the single layout read, without reading crops one by one.
- **Definition of Done**:
  - `GET /api/v1/locations/{id}/layout` returns optional `seedLotId` and `holeId` on each listed crop that has them, with the meaning they have in the crop response; absent otherwise, never `null`.
  - `seedLotId` is returned even after the lot is deleted.
  - The layout `ETag` digest covers both fields, so the tag of every location with listed crops changes once at release; the location version read by `If-Match` does not.

## Iteration 58g: Bed Relocation Semantics Across Locations

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [location.md](spec/modules/location.md), [spatial.md](spec/modules/spatial.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-22, branch `141-bed-relocation-semantics`, PR #171; contract descriptions completed in PR #173 and corrected on 2026-12-26, branch `156-delivered-work-cleanup`). Only `container` and `seedbed` beds change location; any other type answers `409` `immovableBedType`. See [bed.md](spec/modules/bed.md).
  - **Gap (found 2026-12-23, closed 2026-12-26)**: no domain event records a relocation, although this Definition of Done and the OpenAPI descriptions promised a trace. The contract and this Definition of Done were corrected, without a new event.
- **Value delivered**: Clear, safe, and fully documented behavior when moving a bed (e.g., a container or movable bed) between locations via `PATCH /api/v1/beds/{id}`.
- **Why**: `PATCH /api/v1/beds/{id}` accepts a new `locationId`, but the domain and OpenAPI contract do not define what happens to location-dependent state (coordinates, rotation, collisions, greenhouse placement, crop history, and layout versions). Gardeners moving pots between terraces and gardens need predictable layout outcomes.
- **Definition of Done**:
  - Define and document in the OpenAPI contract and domain specifications:
    - Whether the relocated bed preserves its `position` and `rotation` or is unplaced (`position: null`).
    - Collision checks against existing placed beds in the destination location (`409 Conflict` with `conflictType: 'bedOverlap'`).
    - Handling of greenhouse association: if previously inside a greenhouse, the association is cleared; if placed inside a greenhouse in the destination, its effective environment updates accordingly.
    - Behavior of contained crops: crops move with the bed, preserving their relative coordinates within the bed, residence history, and rotation records.
    - Layout cache invalidation: both origin and destination location layout versions/ETags update atomically.
    - Traceability: a relocation updates the date and the author of the last change of the bed; the previous location is not kept.
- **Dependencies**: Iteration 58d, Iteration 58c.
- **Risks**: Concurrency anomalies if origin and destination location versions are not updated within the same transaction.
- **Prompt for /speckit.specify**:
  ```text
  BED RELOCATION SEMANTICS ACROSS LOCATIONS
  WHY: PATCH /api/v1/beds/{id} accepts a new locationId to move a bed (e.g. a container), but the contract does not define what happens to placement, collision checks, greenhouses, crops, or layout digests.
  WHAT: Define and document in OpenAPI and domain rules all relocation semantics for locationId updates: placement preservation vs unplacing, destination collision detection (409 bedOverlap), greenhouse detachment, crop retention, and atomic layout version advancement.
  ```

## Iteration 59: Block Exact 0cm Geometric Overlaps

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md)

- **Status**: ✅ Delivered. Two crops on one point answer `409`.
- **Value delivered**: Prevents impossible physical realities without frustrating the user with overly strict spacing errors.
- **Definition of Done**: Exact geometric collisions of 0cm throw hard domain exceptions.
- **Dependencies**: Iteration 58.
- **Risks**: Floating point rounding errors causing false 0cm flags.
- **Prompt for /speckit.specify**:
  ```text
  BLOCK EXACT 0CM GEOMETRIC OVERLAPS
  WHY: While spacing overlaps are advisory, two plants occupying the exact same mathematical point is physically impossible.
  WHAT: Enforce a strict blocking exception in `SpatialService` if two instances resolve to the exact same (x,y) coordinates.
  ```

## Iteration 60: Generate Advisory Warnings for Spatial Overlaps

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending. The API still refuses a spacing overlap with `409`, and returns no `ecologicalReport`.
- **Value delivered**: Provides flexible layout feedback without halting user actions.
- **Definition of Done**: Spacing and boundary validation failures are returned as advisory warnings inside the `ecologicalReport`.
- **Dependencies**: Iteration 59.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  GENERATE ADVISORY WARNINGS FOR SPATIAL OVERLAPS
  WHY: Strict blocking on spacing overlaps prevents dense permaculture techniques; users need warnings, not errors.
  WHAT: Refactor spatial calculations to return an array of advisory warnings instead of throwing exceptions for normal overlaps.
  ```

---

# Phase 10: Microclimates

## Iteration 61: Add shadeZones to Bed Aggregate

**Spec Module(s)**: [bed.md](spec/modules/bed.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Maps localized shadows to optimize crop placements.
- **Definition of Done**: `shadeZones` bounding boxes are added to `Bed` schema.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  ADD SHADEZONES TO BED AGGREGATE
  WHY: Beds have varied shadows; localized mapping is needed for microclimate optimizations.
  WHAT: Add `shadeZones` bounding boxes (startX, startY, endX, endY, exposure) to the Bed aggregate.
  ```

## Iteration 62: Validate Localized Sun Exposure against Plant Preferences

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Prevents solar stress by matching crops to their ideal light conditions.
- **Definition of Done**: `SpatialService` resolves (x,y) exposure and compares it against `Plant` light traits to generate warnings.
- **Dependencies**: Iteration 61.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  VALIDATE LOCALIZED SUN EXPOSURE AGAINST PLANT PREFERENCES
  WHY: Crops placed in incorrect localized exposure suffer solar stress or stunt.
  WHAT: Compute localized exposure at coordinate (x,y) using shadeZones, comparing it with Plant requirements to generate warnings.
  ```

## Iteration 63: Bypass 2D Collisions for Complementary Vertical Strata

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Enables dense permacultural designs like Three Sisters guilds.
- **Definition of Done**: Spatial engine incorporates biological `stratum` types to bypass overlap warnings for different vertical zones.
- **Dependencies**: Iteration 60.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  BYPASS 2D COLLISIONS FOR COMPLEMENTARY VERTICAL STRATA
  WHY: Permaculture layers (e.g., roots and climbers) share 2D footprints harmoniously without competing for physical canopy space.
  WHAT: Update `SpatialService` to bypass 2D collision alerts if the intersecting plants possess complementary strata traits.
  ```

## Iteration 64: Scale Down Advisory Spacing for Beneficial Companions

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Supports high-density synergistic plantings naturally.
- **Definition of Done**: Mature spacing requirements are scaled down by 20% for strong beneficial companions in the spatial math.
- **Dependencies**: Iteration 63.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  SCALE DOWN ADVISORY SPACING FOR BENEFICIAL COMPANIONS
  WHY: Strong companions thrive under tighter proximity than conservative monoculture defaults allow.
  WHAT: Update `SpatialService` to scale spacing requirements down by 20% if a beneficial edge exists in the PlantRelation graph.
  ```

---

## Iteration 62b (Proposal, unscheduled): Work Out Sun and Shade From the Orientation

**Spec Module(s)**: [location.md](spec/modules/location.md), [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28, from the former ideas backlog).
- **Value delivered**: A gardener knows which part of a bed is in the shade in each season without drawing it.
- **Why**: The shade zones of [Iteration 61](#iteration-61-add-shadezones-to-bed-aggregate) are drawn by hand and do not change with the season. The location already keeps its coordinates and its north (`northAngle`).
- **Definition of Done**:
  - The gardener places what gives shade (a wall, a tree, a building) with its height.
  - The hours of sun of each part of a bed are computed for each season from the latitude, the north and those obstacles.
  - The result feeds the check of [Iteration 62](#iteration-62-validate-localized-sun-exposure-against-plant-preferences). A zone drawn by hand wins over it.
- **To settle in specify**:
  - Whether tall crops and greenhouses give shade too.
  - The precision that is worth computing.
- **Dependencies**: Iterations 61 and 62.
- **Risks**: It suggests a precision that the data of the gardener may not have.
- **Prompt for /speckit.specify**:
  ```text
  WORK OUT SUN AND SHADE FROM THE ORIENTATION
  WHY: Shade zones are drawn by hand and do not change with the season, although the location knows its coordinates and its north.
  WHAT: Let the gardener place the obstacles that give shade, compute the hours of sun of each part of a bed in each season, and use them in the check of light.
  ```

## Iteration 63b (Proposal, unscheduled): Templates of Companion Plants

**Spec Module(s)**: [spatial.md](spec/modules/spatial.md), [plant-relation.md](spec/modules/plant-relation.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28, from the former ideas backlog).
- **Value delivered**: A gardener places a known association, such as the Three Sisters, in one step.
- **Why**: An association is designed plant by plant, and the gardener has to know its distances and its order.
- **Definition of Done**:
  - A curated catalog of templates, each one with its plants, their places, the days between sowings and its source.
  - A template is placed in a bed as normal crops, all or none, with the checks of any other placement.
  - Afterwards each crop is moved, thinned or removed alone.
- **To settle in specify**:
  - Whether a template stretches to fill a bed.
  - Whether gardeners can keep their own.
- **Dependencies**: Iteration 63, for associations that share the ground at different heights. Those of plants side by side do not need it.
- **Risks**: A template without a reliable source spreads a myth of companion planting.
- **Prompt for /speckit.specify**:
  ```text
  TEMPLATES OF COMPANION PLANTS
  WHY: Known associations have to be built plant by plant, with distances and an order that the gardener has to look up.
  WHAT: Offer curated templates of companion plants with their source, placed in a bed in one step as normal crops and with the usual checks.
  ```

# Phase 11: Interactive Layout API

## Iteration 65: Block Bed Resizing if Active Crops Overflow Boundaries

**Spec Module(s)**: [bed.md](spec/modules/bed.md)

- **Status**: ✅ Delivered in [Iteration 58a](#iteration-58a-round-beds-and-an-extensible-bed-shape) (2026-12-12): `UpdateBed` refuses a shape, width or height change that leaves an active crop outside, with `409` and `conflictType: bounds`.

- **Value delivered**: Ensures physical reality isn't broken by shrinking a bed underneath living crops.
- **Definition of Done**: Modifying Bed dimensions throws `DomainConflictException` if active instances overflow.
- **Dependencies**: Iteration 20.
- **Risks**: Read-performance penalty during resizing check.
- **Prompt for /speckit.specify**:
  ```text
  BLOCK BED RESIZING IF ACTIVE CROPS OVERFLOW BOUNDARIES
  WHY: Resizing growing beds below the coordinates of active crops breaks the spatial model.
  WHAT: Build a boundary check orchestrated by the UpdateBed usecase, querying active crops and blocking updates if centers overflow.
  ```

## Iteration 66: Implement Stateless Layout Simulation Endpoint

**Spec Module(s)**: [openapi.md](spec/modules/openapi.md), [bed.md](spec/modules/bed.md)

- **Status**: ⬜ Pending. The endpoint does not exist.
- **Value delivered**: Optimizes network footprint during rapid visual Drag & Drop edits.
- **Definition of Done**: `POST /api/v1/beds/:id/layout/validate` runs spatial engine in-memory with 0 writes and ignores SeedBank checks.
- **Dependencies**: Iteration 60, Iteration 62.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT STATELESS LAYOUT SIMULATION ENDPOINT
  WHY: Direct persistence during drag-and-drop movement is a high-contention anti-pattern.
  WHAT: Create a stateless validation endpoint that runs the spatial engine in-memory, returning the ecological report with 0 database writes.
  ```

## Iteration 67: Implement Transactional Batch Save Layout Endpoint

**Spec Module(s)**: [openapi.md](spec/modules/openapi.md), [bed.md](spec/modules/bed.md)

- **Status**: ⬜ Pending. The endpoint does not exist. The crop batches of [Iteration 84t](#iteration-84t-crop-batch-contract-for-the-plan-editor) cover part of the need.
- **Value delivered**: Consolidates grid modifications into safe, atomic operations and makes layout saves safe against concurrent edits.
- **Definition of Done**: `PUT /api/v1/beds/:id/layout` clears active instances and persists new coordinates in a single ClientSession transaction. It checks no seed stock: packets carry no quantity ([Iteration 52](#iteration-52-seed-lots-sowing-holes-and-germination-ratio)). It requires `If-Match: "<bed version>"` like the other bed writes (missing or `*` → `428`, malformed → `400`, outdated → `412`), bumps the bed `version` and returns the new `ETag`. The version check runs before any layout validation, and the conditional write on the bed is part of the same transaction.
- **Dependencies**: Iteration 24, Iteration 66.
- **Risks**: OCC lock contention under concurrent saves (a losing save gets `412` and must reload the layout).
- **Open question**: should `412` carry the current version as `ETag`? It only helps if the editor wants to warn "someone saved in the meantime" before reloading; it never replaces the reload. Decide when specifying this iteration. See api-layer.md Sec. 5.3.2.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT TRANSACTIONAL BATCH SAVE LAYOUT ENDPOINT
  WHY: Saving individual crop positions sequentially causes race conditions and broken states.
  WHAT: Create a transactional batch save endpoint that clears previous layout instances and persists the new coordinates atomically.  Require If-Match with the bed version (428 missing, 400 malformed, 412 outdated) and return the new ETag.
  ```

## Iteration 68: Persist Pre-computed Ecological Reports on Bed

**Spec Module(s)**: [bed.md](spec/modules/bed.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Guarantees ultra-fast O(1) reads for layout retrieval.
- **Definition of Done**: Batch save endpoint pre-calculates warnings and stores them natively on Bed/Instance documents. GET routes read these snapshots directly.
- **Dependencies**: Iteration 67.
- **Risks**: Snapshots becoming stale if catalog definitions change (solved eventually by background Kafka workers).
- **Prompt for /speckit.specify**:
  ```text
  PERSIST PRE-COMPUTED ECOLOGICAL REPORTS ON BED
  WHY: Recalculating Euclidean proximities on every GET request ruins read performance.
  WHAT: Modify the batch save endpoint to persist the computed `ecologicalReport` and `warnings` as direct document properties for O(1) reads.
  ```

## Iteration 69: Publish BedLayoutSaved Event to Kafka

**Spec Module(s)**: [event-bus.md](spec/modules/event-bus.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Triggers safe asynchronous side-effects (like reminder recalculation) without blocking the HTTP thread.
- **Definition of Done**: Batch save endpoint writes `BedLayoutSaved` event to outbox, which streams to Kafka. The event payload must explicitly segregate `addedInstances` (newly placed plants) from `movedInstances` (re-positioned existing plants) so that mere spatial reorganization on the UI Canvas is not treated as new sowing.
- **Dependencies**: Iteration 47, Iteration 68.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  PUBLISH BEDLAYOUTSAVED EVENT TO KAFKA
  WHY: Heavy side-effects like reminder recalculation should not block the layout save transaction.
  WHAT: Emit a consolidated `BedLayoutSaved` domain event during layout saves, segregating added and moved crop instances to trigger asynchronous reminder recalculations.
  ```

---

# Phase 12: Cultivation Logs (Garden Events)

## Iteration 70: Implement Append-Only CultivationLog Aggregate with Scopes

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md)

- **Status**: ✅ Delivered (2026-12-18, branch `132-cultivation-log`, merged into `develop` in commit `5d280955`). `CultivationLogEntry` records seven types of work on a bed or on a crop. An entry never changes, its owner can delete it, and it outlives the crop, the bed and the catalog items it names. A crop entry takes its bed from the crop's own history. The personal data export and the account erasure cover the log. The unused `Agro` events draft was removed. The endpoints came with Iteration 72. Rules in [cultivation-logs.md](spec/modules/cultivation-logs.md).
- **Value delivered**: Provides a chronological agricultural log for tracking history.
- **Definition of Done**: Append-only `CultivationLog` entity implemented with explicit `scope: 'bed' | 'instance'`.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT APPEND-ONLY CULTIVATIONLOG AGGREGATE WITH SCOPES
  WHY: Tracking horticultural history is essential for diagnostic analysis. Scope-based logging avoids "magic nulls".
  WHAT: Create append-only CultivationLog entity. Validate scopes ('bed'|'instance').
  ```

## Iteration 71: Validate plantId Presence Rules per CultivationLog Type

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md)

- **Status**: ✅ Delivered (2026-12-18, branch `133-cultivation-log-species`, merged into `develop` in commit `5fa2f57f`). A bed entry names a catalog plant as its type allows: required for `harvest`, optional for `pruning`, refused for `watering`, `fertilization`, `treatment` and `recovery`; every crop entry refuses one. The plant must be active when the entry is recorded, and the entry keeps it after the plant is retired. The personal data export names it as `plant`, with both catalog names. The endpoints came with Iteration 72. Rules in [cultivation-logs.md](spec/modules/cultivation-logs.md) §5.2.
- **Value delivered**: Ensures precise agronomic logging (e.g., harvesting species vs watering soil).
- **Definition of Done**: Bed-scoped logs restrict `plantId` correctly (mandatory for harvest, optional for pruning, forbidden for watering).
- **Dependencies**: Iteration 70.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  VALIDATE PLANTID PRESENCE RULES PER CULTIVATIONLOG TYPE
  WHY: Watering targets soil (agnostic), but harvesting targets a specific species. The CultivationLog payload must enforce this.
  WHAT: Implement strict agronomic validation rules governing the presence of `plantId` in Bed-scoped logs based on the log type.
  ```

## Iteration 72: Expose Endpoints to Record, List and Delete CultivationLog Entries

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md)

- **Status**: ✅ Delivered (2026-12-19, branch `134-cultivation-log-endpoints`). `/api/v1/cultivation-log-entries` records, reads, lists and deletes entries; no route edits one. The listing comes newest first, filters by `type`, `scope`, `bedId` and `plantInstanceId`, and is paged by a cursor on `date`, `recordedAt` and `id`, without totals. A migration adds one index for each of the filters by type, bed and crop. Contract in [openapi.md](spec/modules/openapi.md) §6.6, cursor in [query-dsl-contract.md](spec/modules/query-dsl-contract.md) §6.2.
- **Value delivered**: Connects the UI to the chronological log engine.
- **Definition of Done**: Endpoints to record, list and delete the entries of the cultivation log, with query filter support. Entries are never edited.
  - **Cursor**: it has to follow the order `date`, `recordedAt`, `_id` ([query-dsl-contract.md §6.2](spec/modules/query-dsl-contract.md)). The id alone does not give it, because the client provides the id.
- **Dependencies**: Iteration 71.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  EXPOSE ENDPOINTS TO RECORD, LIST AND DELETE CULTIVATIONLOG ENTRIES
  WHY: Users need API access to view and record agricultural journal entries.
  WHAT: Add routes to record, list and delete cultivation log entries, supporting query DSL filtering by type, bedId, and plantInstanceId. An entry is never edited. The cursor follows the order date, recordedAt, _id.
  ```

## Iteration 72b: Historical Bed and Crop Identity in Cultivation Log Entries

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-21, branch `139-historical-log-entities`, PR #169). Entries store `bedName`, `locationId` and `cropsSnapshot`, with a backfill migration for earlier entries. Extended on 2026-12-23 (branch `142-log-snapshots-bed-relocation`, PR #173): `locationName` and `originBedName` snapshots, and every committed transplant records its own `transplant` entry.
- **Value delivered**: The cultivation log preserves readable historical context (bed name, location and crop species/plantId) for entries whose bed or crops were subsequently deleted, preventing the UI from showing "bancal no disponible" and "cultivo no disponible".
- **Why**: The cultivation journal is a durable chronological record. When a bed or crop is deleted, queries for that historical bed or crop fail or return empty, leaving the frontend unable to display what bed or plant the work was performed on.
- **Definition of Done**:
  - Each cultivation log entry (`CultivationLogEntry`) returned by the API provides historical context for deleted entities: either by persisting snapshot data at entry creation time (`bedName`, `locationId`, and the crop's `plantId` as of the log date) or by enabling historical lookup of deleted bed/crop metadata.
  - The OpenAPI specification (`openapi.md` and schema contracts) clearly documents the presence and semantics of bed name, location reference, and crop plant identity across all cultivation log entry representations.
- **Dependencies**: Iteration 72.
- **Risks**: Backward compatibility with pre-existing entries created prior to snapshotting (may require backfill or graceful fallback).
- **Prompt for /speckit.specify**:
  ```text
  HISTORICAL BED AND CROP IDENTITY IN CULTIVATION LOG ENTRIES
  WHY: Cultivation log entries reference deleted beds and crops, causing agro-front to display «bancal no disponible» and «cultivo no disponible» and destroying the historical value of the journal.
  WHAT: Ensure every cultivation log entry provides the bed name, location reference, and crop plantId as they were on the date of the work (via snapshotting or historical resolution), fully documented in the OpenAPI contract.
  ```

## Iteration 72c: Document Anomaly Category and Treatment Target Compatibility in OpenAPI

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-22, branch `140-anomaly-treatment-target-openapi`, PR #170). The contract states the matrix: `pest` allows only `pest`; `disease` allows `fungus` or `disease`; `disorder` allows any target. A contract test checks it.
- **Value delivered**: Guarantees contract transparency and prevents frontend validation mismatches when logging treatments in the cultivation log.
- **Why**: The backend rejects treatments with HTTP 400 (`details.target`) when the anomaly's category does not match the treatment target, but this validation matrix is not specified in the OpenAPI contract. The frontend currently assumes `pest` → only `pest`; `disease` → `fungus` or `disease`; `disorder` → `pest`, `fungus`, or `disease`, but needs contract confirmation.
- **Definition of Done**:
  - The OpenAPI contract explicitly documents the valid combinations between anomaly category (`pest`, `disease`, `disorder`) and treatment target (`target`: `pest`, `fungus`, `disease`, etc.) in the treatment log creation schema and descriptions.
  - The HTTP 400 Bad Request error response and its `details.target` validation key are documented in OpenAPI with clear error payload examples.
  - Domain validation rules in `CultivationLogEntry` are verified and aligned with the documented matrix.
- **Dependencies**: Iteration 72.
- **Risks**: None; purely contractual documentation and alignment.
- **Prompt for /speckit.specify**:
  ```text
  DOCUMENT ANOMALY CATEGORY AND TREATMENT TARGET COMPATIBILITY IN OPENAPI
  WHY: The server rejects treatment entries with 400 (details.target) if the anomaly category does not fit the target, but the rule is absent from the OpenAPI contract.
  WHAT: Document the exact compatibility matrix between anomaly categories and treatment targets in the OpenAPI specification, including the 400 error schema for details.target, confirming or correcting the frontend's mapping.
  ```

## Iteration 72d: Log Entries for a Set of Crops

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [reminders.md](spec/modules/reminders.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-29, branch `171-log-crop-sets`). Released in 2.4.0, in production since 2027-01-01. An entry has a third scope, `crops`: a bed and 1 to 1000 of its crops. See [cultivation-logs.md §4.1](spec/modules/cultivation-logs.md#41-scopes) and [reminders.md §5.1](spec/modules/reminders.md#51-what-an-entry-covers).
- **Value delivered**: The log says exactly what was done: "watered 14 spinach plants", not the whole bed nor 14 entries.
- **Why**: A reminder can be for a set of crops of a bed ([Iteration 82b](#iteration-82b-reminders-for-a-set-of-crops-in-one-bed)), but an entry is for a whole bed or for one crop. To treat only the tomatoes of a mixed bed, the gardener writes one entry per plant. Pruning and harvesting avoid it with the species of a bed entry, which the agenda does not have, so the same work is chosen in two ways.
- **Definition of Done**:
  - An entry can name a set of crops of one bed, with the limits of the reminders (1 to 1000, not repeated). The entries that exist do not change.
  - The agenda and the log offer the same three targets with the same meaning: the whole bed, a crop (all its plants in the bed) and one plant.
  - Every type that a gardener records accepts the set, except `transplant`: each move has its own beds. The exception is only for the work recorded by hand: since [Iteration 72i](#iteration-72i-one-log-entry-for-the-plants-transplanted-together), the application writes one entry for the plants of a species that move together. `handover` stays as it is, because only the application writes it.
  - A harvest is of one species. The quantities are of the whole set.
  - It appears once in the list, and is found when filtering by any of its crops.
  - It completes the reminders whose crops are all in the set, and those of the bed when it names all its plants. As today, part of the work completes nothing, and entries are never added up.
  - The plants that still grow are enough: a dead or harvested one that stays in the bed is not needed, nor one that was removed before the entry was recorded. This holds for every kind of entry.
  - The sharing rules, the data export and the account erasure cover it.
- **Decided on 2026-12-29**:
  - The bed entries of `pruning` and `harvest` keep `plantId`, as before. An entry for a set does not have it: its crops give the species.
  - A harvest reminder with several species, a removal recorded after the entry and the other cases that the gardener completes by hand are in [reminders.md §5.6](spec/modules/reminders.md#56-known-limits).
  - The weight of a set counts for its bed and its species, never for a plant. The gardener who wants to compare plants weighs and records each one ([Iteration 72e](#iteration-72e-harvest-totals)).
- **Dependencies**: Iterations 72, 80 and 82b.
- **Release** (order changed on 2026-12-29):
  - The API is released before the front end, and can go in 2.4.0 with [94c](#iteration-94c-hand-over-beds-and-plants-to-a-shared-garden). An entry for a set exists only if a client sends it, and the published front end has no form for it. The migration runs, and the consumer worker is deployed before the API or together with it.
  - The front end follows. It reads the new scope (log, history of a plant and shared gardens) in the same version as the form that creates it, or in an earlier one, never in a later one.
  - After the first entry for a set, neither the earlier API nor the earlier worker can read it, so a problem is fixed forward.
- **Risks**: A browser that still has the earlier front end open can receive an entry for a set. Reloading the page fixes it.
- **Prompt for /speckit.specify**:
  ```text
  LOG ENTRIES FOR A SET OF CROPS
  WHY: A reminder can be about a set of crops, but a log entry can only be about a whole bed or one crop, so the work cannot be recorded as it was done and the two forms do not match.
  WHAT: Let an entry name a set of crops of one bed, list it once, find it by any of its crops and complete the reminders that it covers whole.
  ```

## Iteration 72e: Harvest Totals

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: A gardener knows how much each plant, bed, species and variety gives, and compares years.
- **Why**: The log keeps the grams of each harvest (`yieldGrams`), but nothing adds them up.
- **Definition of Done**:
  - Totals by crop, by bed, by species and year, and by variety or seed lot, computed on read and never stored.
  - Grams for each square metre of bed, from its shape.
  - A harvest of a bed names its species, and counts for the bed and the species. It counts for a crop only when the entry names that crop: it is never shared out between plants.
  - A harvest of a set of crops ([Iteration 72d](#iteration-72d-log-entries-for-a-set-of-crops)) counts for its bed and its species, never for a plant. An entry for one plant counts for that plant too.
  - It counts for a variety only when all the crops of that species in the bed on that day have the same one. The rest is given as "not specified".
  - A total says how many harvests have no weight. It never shows them as 0.
  - Harvests of deleted beds and removed crops still count.
  - A harvest never ends a crop by itself: lettuce and spinach can be cut several times.
- **To settle in specify**:
  - Whether an editor sees the totals of a shared garden.
- **Dependencies**: Iterations 72 and 72d.
- **Risks**: Weights are kept in grams and shown in kilos. Pieces and bunches are out of scope.
- **Prompt for /speckit.specify**:
  ```text
  HARVEST TOTALS
  WHY: A gardener records the weight of each harvest but cannot see what a plant, a bed, a species or a variety gives, nor compare years.
  WHAT: Compute harvest totals from the log by crop, bed, species and year, variety or lot, and by square metre, without sharing out the weight of a bed between its plants and saying which harvests have no weight.
  ```

## Iteration 72f: More Kinds of Work

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [reminders.md](spec/modules/reminders.md), [openapi.md](spec/modules/openapi.md)

- **Status**: 🟡 Partial (2026-12-30, branch `172-more-work-types`: code complete). Released in 2.4.0, in production since 2027-01-01. Left: the front-end check with an unknown kind, which is not recorded.
- **Value delivered**: The gardener plans and records all the usual work of a garden, not only the part that has a type today.
- **Why**: Weeding, thinning or preparing the soil can be neither planned nor recorded. A reminder has seven types and a log entry has eight, and they are not the same ones.
- **Four exceptions**:
  - Reminders completed by hand: those of a sowing or a thinning, and those of a transplant or a pricking out of a whole bed. Logging the work completes those of weeding, mulching, staking and soil preparation, as with the types of before.
  - Target of a sowing: a sowing reminder is scoped only to a bed; crop scope is forbidden.
  - Day of a thinning: removing crops as thinned accepts an explicit calendar day (between entry into the bed and the latest day started on Earth).
  - Entries that follow the crop: sowings are updated by the application when confirmed crops change, and deleting a sowing unsets `sownHere` on its active crops.
- **Proposed list**:

  | Work               | Reminder | Log entry                                                              | What it covers                                                                  |
  | ------------------ | -------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
  | Weeding            | yes      | yes                                                                    | removing weeds                                                                  |
  | Mulching           | yes      | yes                                                                    | straw, leaves, compost on the surface                                           |
  | Staking            | yes      | yes                                                                    | stakes, strings and tying                                                       |
  | Soil preparation   | yes      | yes, with the way it was done                                          | digging, rotary tilling, or loosening with a broadfork for those who do not dig |
  | Thinning           | yes      | written when crops are removed as `thinned`                            | removing the plants that are too many                                           |
  | Pricking out       | yes      | written by the move, one for each origin, destination, day and species | moving seedlings to another container: a kind of transplant                     |
  | Sowing             | yes      | written when the crop is created                                       | sowing directly or in a seedbed                                                 |
  | Protecting         | later    | later                                                                  | fleece, nets, covers                                                            |
  | Checking for pests | later    | later                                                                  | a planned look at the plants                                                    |

- **Definition of Done**:
  - The agreed types exist in the reminders and in the log, with the same name and the same targets in both.
  - What the application already knows (a sowing, a thinning, a move) is not typed twice.
  - A new type completes the reminders of the same type, as today.
  - The contract, the data export and the filters by type cover them.
- **To settle in specify**:
  - The final list, and if protecting and checking for pests enter now.
  - Whether the entries that the application writes also appear for the crops that exist before the release. Proposal: no.
  - What deleting one of those entries means, since the crop stays as it is.
  - Which types ask for details (the material of a mulch, the tool of a soil preparation). Proposal: only optional ones.
- **Dependencies**: Iteration 72d, so that the new types have the three targets from the first day. Pricking out is related to [Iteration 74b](#iteration-74b-cell-trays).
- **Condition of the release** (2026-12-29): the API is released first, with everything, only after a check that the published front end tolerates a type of log entry that it does not know. The check is pending and belongs to the owner or to whoever works on the front end. It does not block the development. If it fails, either the front end is released first or the automatic entries are switched off.
- **Risks**: The API writes thinnings and prickings out by itself, so a client can receive a type that it does not know right after the release. Too many types make the form slow to use.
- **Prompt for /speckit.specify**:
  ```text
  MORE KINDS OF WORK
  WHY: Usual work of a garden, such as weeding, thinning, mulching, staking, preparing the soil or sowing, can be neither planned nor recorded.
  WHAT: Add those types to the reminders and to the cultivation log, with the same names and targets in both. The application writes by itself the entries of what it already knows: a sowing when the crop is created, a thinning when crops are removed as thinned and a pricking out when they move.
  ```

## Iteration 72g: Filter the Cultivation Log by Dates

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-29, branch `170-filter-log-by-dates`). The operators are `gte` for the first day and `lte` for the last, one or both. The reminders and the crop history of a bed also answer `400` to a range that ends before it starts: until now they gave an empty page and the crops that were there on both days. See [cultivation-logs.md §9](spec/modules/cultivation-logs.md) and [query-dsl-contract.md §4.4](spec/modules/query-dsl-contract.md).
- **Value delivered**: "What did I do last week?" has an answer without scrolling through the whole log.
- **Why**: The agenda can be filtered by dates and the log cannot. The list comes in pages, so a client that filters by itself would only search in what it has already loaded.
- **Definition of Done**:
  - The list of entries accepts a first day, a last day or both, and both days are included. It is the day of the work, not the day it was written down.
  - It works together with the filters that exist (type, scope, bed, crop, permission) and with the cursor.
  - A range that ends before it starts, or a day that is not valid, answers `400` with its field.
  - An editor finds the entries of a shared location in the same way.
  - The contract documents it with an example.
- **Decided on 2026-12-29**:
  - The operators are the same ones as for the day of the reminders.
  - A swapped range is an error in the three lists with a filter by days.
  - A cursor stays valid when the filters change, so a client that changes the days asks for the first page without a cursor.
- **Dependencies**: Iteration 72.
- **Risks**: Low. No index was added: the plan tests check that a week reads only its own entries.
- **Prompt for /speckit.specify**:
  ```text
  FILTER THE CULTIVATION LOG BY DATES
  WHY: The agenda can be filtered by dates and the cultivation log cannot, so finding the work of last week means loading the whole list.
  WHAT: Let the list of entries be filtered by a first and a last day of the work, both included, together with the other filters and the cursor, with the same operators as the reminders.
  ```

## Iteration 72h (Proposal, unscheduled): Record the Harvest When a Crop Is Removed as Harvested

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ⬜ Pending (proposal, 2026-12-30). Decided with the owner on 2027-01-01: it does not go in 2.5.0. It goes right before [Iteration 72e](#iteration-72e-harvest-totals), because the totals need every harvest in the log.
- **Value delivered**: The last harvest of a crop is not written twice.
- **Problem**: Removing a crop as thinned writes its entry in the log. Removing it as harvested writes none, so the gardener has to log the harvest by hand.
- **To settle in specify**: whether the entry is always written or only offered, how the weight is given, and what happens when the gardener already logged that harvest by hand.
- **Dependencies**: Iteration 72f.
- **Risks**: Repeated harvests, which would spoil the totals of [Iteration 72e](#iteration-72e-harvest-totals).
- **Prompt for /speckit.specify**:
  ```text
  RECORD THE HARVEST WHEN A CROP IS REMOVED AS HARVESTED
  WHY: The gardener says that a crop was harvested when removing it, and then has to write the same harvest in the log.
  WHAT: Let the removal of a harvested crop record its harvest, with an optional weight. Settle whether it is automatic or offered, and how a harvest that is already in the log is not repeated.
  ```

## Iteration 72i: One Log Entry for the Plants Transplanted Together

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [plant-instance.md](spec/modules/plant-instance.md), [reminders.md](spec/modules/reminders.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-31, branch `174-group-transplant-entries`). Released in 2.4.0, in production since 2027-01-01.
- **Value delivered**: Moving twenty lettuces from the seedbed to a bed is one line of the log, not twenty equal ones.
- **Problem**: A transplant wrote one entry per plant. Iteration 72f kept it that way on purpose, and Iteration 72d before it; the owner changed the decision after using the log with the new kinds of work.
- **Definition of Done**:
  - The plants of one species moved in one request from the same bed to the same bed share one entry with all of them. It is written in the same transaction as the move.
  - The reminders that a move completes are still completed, each one once, also those of several species.
  - An editor still sees only the side of the move that is shared with them.
  - The entries that already exist stay as they are and can still be read, filtered, exported and deleted.
- **Decided on 2026-12-31**:
  - One entry for each species. A pricking out follows the same rule, and no longer mixes species.
  - The transplant of a single plant keeps its form, which names the plant. The pricking out of one is still a set of one.
  - A person records by hand only the transplant of one plant, as before.
  - The move completes the reminders of several plants, for transplants and prickings out. The entry completes those of one plant.
  - A move on a day that has not started anywhere on Earth is refused on `transplantedAt`, also to a seedbed.
- **Dependencies**: Iteration 72f.
- **Release**: The API writes the entries with the move, and the consumer worker only reads them, so no order of deployment repeats or loses one. The worker goes before the API or together with it, because the one of 2.3.1 cannot read a transplant of several plants. After the first of those entries, the earlier API cannot read it either, so a problem is fixed forward.
- **Risks**: By its code, the published front end (1.4.0) shows "not available" in place of the plants of such an entry. It has not been tried in a browser. API 2.4.0 and front end 1.5.0 go out together, so it lasts a short time.
- **Prompt for /speckit.specify**:
  ```text
  ONE LOG ENTRY FOR THE PLANTS TRANSPLANTED TOGETHER
  WHY: Moving many plants from a seedbed to a bed fills the log with equal lines.
  WHAT: Write one transplant entry for the plants moved in one request with the same day, origin and destination, as a pricking out does. Keep the reminders it completes, what an editor of a shared garden sees and the entries that already exist. Settle the transplant recorded by hand, the mix of species, the move of one plant and the deployment without repeated or lost entries.
  ```

## Iteration 72j: Record the Planting of Bought Seedlings

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [plant-instance.md](spec/modules/plant-instance.md), [auth.md](spec/modules/auth.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2027-01-01, branch `177-log-bought-seedlings`). Released in 2.4.0, in production since that day. The published privacy policy names the nursery.
- **Value delivered**: The log says when the bought seedlings were planted and, when the gardener knows it, from which nursery they came. Nobody writes it twice.
- **Problem**: A sowing confirmed in the crop has its entry in the log, and a seedling bought from a nursery had none.
- **Definition of Done**:
  - Saving a crop as a bought seedling writes a `seedlingPlanting` entry, in the same transaction. The plants of one species, bed, day, nursery and author share it.
  - The entry follows the crop when its day, its nursery or its origin is corrected, as a sowing does.
  - The crop, the entry and the data export show the name of the nursery, free text of up to 100 characters.
- **Decided on 2027-01-01**:
  - It is a type of its own, not a transplant without an origin bed. Two nurseries are two entries.
  - A planting day that has not started writes nothing. The gardener confirms it by saving the record of the crop again, also with the same day.
  - The seedlings that existed before get their entry, with their real day, when their record is saved again.
  - Deleting the entry does not change the crop, and a later save of its record writes it again.
  - The export of an editor holds the nursery of the plantings recorded under their name, also when another person wrote it and when they can no longer open the garden. It is an exception to the rule of [Iteration 94b](#iteration-94b-shared-work-log-reminders-and-alerts), and the notes of reminders keep that rule. Technical reason: the entry is exported whole, and the log does not store who wrote each name.
- **Left out**:
  - A catalog of nurseries: the name is free text, and nothing else reads it.
  - Completing a reminder: a pending `transplant` is about moving plants that are already in the garden.
  - An entry written by itself when a planned day comes: nobody has said that the work was done ([Iteration 52f](#iteration-52f-proposal-unscheduled-tell-planned-crops-from-real-ones)).
- **Dependencies**: Iteration 72f (the sowings that follow their crops), Iteration 84l (`boughtSeedling`).
- **Release**: API 2.4.0 goes first and front end 1.5.0 follows. There is no migration. The entries are not announced, so the consumer worker does not react to them. After the first of them, an earlier API cannot read it, so a problem is fixed forward. The privacy policy, which lives in the front end, is checked for the nursery name before the release.
- **Risks**: By its code, the published front end (1.4.0) shows a type that it does not know with a generic text. It has not been tried in a browser.
- **Prompt for /speckit.specify**:
  ```text
  RECORD THE PLANTING OF BOUGHT SEEDLINGS
  WHY: A crop sown in the garden gets its entry in the log, but a seedling bought from a nursery gets none, so the log does not say when it was planted or where it came from.
  WHAT: When a crop is saved as a bought seedling, write the entry with its planting day and group the plants of the same species, bed, day and person. Let the gardener name the nursery. Settle the type of the entry, planting days in the future, the crops that already exist, the deletion of the entry and the reminders.
  ```

## Iteration 73: Implement Nested Soil Analysis Log on Bed

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [cultivation-logs.md](spec/modules/cultivation-logs.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Tracks key chemical and structural soil measurements over time to enrich diagnostics.
- **Definition of Done**: A nested historical reading log (pH, texture, organic matter) is added to `Bed`.
- **Dependencies**: Iteration 40.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT NESTED SOIL ANALYSIS LOG ON BED
  WHY: Nutrient availability is heavily governed by structural soil health (pH, texture).
  WHAT: Create a nested chronological soil analysis reading log on the Bed aggregate, linking qualitative traits with amendments.
  ```

---

# Phase 13: Nurseries & Analytics

## Iteration 74a: Bed Environment and Bed Type

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-11-24, branch `081-bed-environment-type`). `Bed` holds the optional, independent `environment` and `bedType` (with the new `seedbed`), accepted on create, set or cleared on update and returned by every bed read, as described in [bed.md §5.1.1](spec/modules/bed.md). No weather behaviour changes; the consumers (84f, 84i, 86, 74) read the fields.

- **Value delivered**: A bed says where it grows (outdoors, in a greenhouse or indoors) and what it is (in the ground, raised, a container or a seedbed), so weather-driven features know when outdoor weather applies.
- **Definition of Done**:
  - `Bed` gains two independent, optional fields, as already described in [bed.md §5.1](spec/modules/bed.md): `environment: 'outdoor' | 'greenhouse' | 'indoor'` (absent means `outdoor`) and `bedType: 'in_ground' | 'raised_bed' | 'container' | 'seedbed'`. They are separate because they vary independently (a container can stand in a greenhouse, a seedbed can sit indoors or outdoors).
  - Zod schemas, OpenAPI contract, mappers and read views updated; `PATCH` semantics as usual (`null` clears).
  - No weather behaviour changes in this iteration; consumers (84f, 84i, 86) read the fields.
- **Dependencies**: None.
- **Risks**: `hasArtificialLight` and greenhouse heat offsets are out of scope; a later iteration may add a per-greenhouse temperature offset for thermal progress.
- **Prompt for /speckit.specify**:
  ```text
  BED ENVIRONMENT AND BED TYPE
  WHY: Thermal progress, rain-based reminders and phytosanitary risk must know whether a bed is exposed to outdoor weather, and seedbeds must be told apart from garden beds.
  WHAT: Add optional environment (outdoor | greenhouse | indoor) and bedType (in_ground | raised_bed | container | seedbed) to Bed, with schemas, contract and read views.
  ```

## Iteration 74: Seedbeds as Beds and Explicit Sowing Dates

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [bed.md](spec/modules/bed.md), [spatial.md](spec/modules/spatial.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-11-24, branch `082-seedbed-sowing-dates`). In a `seedbed` only the bed's edges and one crop per position are checked (single and batch placement and update); crops placed there without a status start as `seeded`; seedbed crops were left out of the layout's companion graph (removed altogether in [Iteration 84v](#iteration-84v-crops-in-the-location-layout-companion-graph-out)), and the layout's bed summaries carry `bedType`. `plantedAt` is replaced by the required calendar day `sownAt` (future days allowed, correctable, never cleared) and the read-only `transplantedAt`; the migration `20261124120000-plant-instances-sown-at` converts each stored `plantedAt` to its UTC day and rebuilds the four indexes on `sownAt`. See [plant-instance.md §5.1–5.2](spec/modules/plant-instance.md), [bed.md §5.1.3](spec/modules/bed.md) and [spatial.md §5.1.0](spec/modules/spatial.md).

- **Value delivered**: Gardeners sow in trays or seedbeds, often at home and several kilometres from the garden, and later transplant. Each crop knows when it was sown and, if it was, when it was transplanted.
- **Definition of Done**:
  - A seedbed is a `Bed` with `bedType: 'seedbed'` (Iteration 74a). It belongs to its own `Location`, which may differ from the garden's, so it has its own coordinates and weather. Cells are positions on its canvas, so placement and layout work as for any bed.
  - One `PlantInstance` per cell or seedling, as today. Sowing a whole tray row is a front-end shortcut over the existing batch placement.
  - **Spatial rules relaxed for seedbeds**: plant spacing (`traits.spacingCm`) and collision distances do not apply in a `seedbed`; only bounds (a position must lie inside the seedbed) and one crop per position are checked. Seedbed crops are also left out of family occupancy and rotation (Iterations 77–78; the layout's companion graph that also left them out was removed in [Iteration 84v](#iteration-84v-crops-in-the-location-layout-companion-graph-out)), since a tray is a temporary stage, not a growing site. Spacing applies again when the crop is transplanted to its final bed (Iteration 75).
  - `PlantInstance` replaces the ambiguous `plantedAt` with `sownAt` (required) and `transplantedAt` (optional, set only by Iteration 75). Migration renames the field for existing documents (no production data yet).
  - Schemas, OpenAPI contract, mappers, read views and acceptance tests updated.
- **Roadmap Divergence Note** (2026-11-23): replaces the earlier plan of nursery crops with `null` coordinates and `establishment: 'nursery'`. Modelling the seedbed as a bed reuses location, layout, environment and spatial validation instead of a parallel structure.
- **Dependencies**: Iteration 74a.
- **Risks**: Renaming `plantedAt` touches every crop read and write; do it before the front end consumes thermal progress.
- **Prompt for /speckit.specify**:
  ```text
  SEEDBEDS AS BEDS AND EXPLICIT SOWING DATES
  WHY: Crops often start in a seedbed, sometimes at another location, and degree-day milestones count from sowing or from transplanting, which the current plantedAt cannot tell apart.
  WHAT: Treat a seedbed as a Bed with bedType seedbed (any location), keep one PlantInstance per cell, and replace plantedAt with sownAt plus optional transplantedAt, with schemas, contract and migration.
  ```

## Iteration 74b: Cell Trays

**Spec Module(s)**: [bed.md](spec/modules/bed.md), [spatial.md](spec/modules/spatial.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: A tray of cells is created and sown by its cells, as it is on the table.
- **Why**: A seedbed is an empty rectangle: the gardener points at positions by hand, and nothing says which cell is free.
- **Definition of Done**:
  - A `seedbed` can have cells: rows and columns. Without them it is a free seedbed, as all the ones that exist.
  - A crop of a tray belongs to a cell. The seeds of one cell share a hole, and the server gives their positions.
  - Many cells are sown in one request, all or nothing: some cells, whole rows or columns, or every free cell.
  - The layout says the cells of a tray and what is in each one.
  - Copies, transplants and handovers keep working. A copy keeps its cells.
- **To settle in specify**:
  - What happens to the crops when the rows or the columns change. Proposal: refused while the tray has crops.
  - Whether a cell can hold two species. Proposal: no.
  - The greatest number of cells.
  - Whether a free seedbed can become a tray. Proposal: only when it is empty.
- **Dependencies**: Iterations 52 and 74.
- **Risks**: The common models of tray belong to the client: the server only keeps rows, columns and size.
- **Prompt for /speckit.specify**:
  ```text
  CELL TRAYS
  WHY: Gardeners sow in trays of cells, but a seedbed is an empty rectangle where each position is chosen by hand.
  WHAT: Give a seedbed optional rows and columns, place its crops by cell with the seeds of a cell as one hole, sow many cells in one request, and show the cells in the layout. The seedbeds that exist stay free.
  ```

## Iteration 75: Transplant Between Beds and Locations

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [api-layer.md](spec/modules/api-layer.md), [openapi.md](spec/modules/openapi.md), [event-bus.md](spec/modules/event-bus.md), [spatial.md](spec/modules/spatial.md)

- **Status**: ✅ Delivered (2026-11-24, branch `083-plant-transplant`). `POST /api/v1/plant-instances/transplant` moves up to 100 crops, all or nothing, to other beds in any of the user's locations on one required day. Each crop keeps its id, plant, `sownAt`, variety and notes, takes the target bed and position (or none), and appends a read-only entry to `transplants` (day, origin and target bed, and both beds' locations on that day); `transplantedAt` is now the day of the latest entry. Positions follow the placement rule of the target bed, crops of the request that leave a bed do not occupy it, a `seeded` crop becomes `planted` outside a seedbed, every touched bed raises its version once, and one `plant-instance.transplanted` event per crop is staged in the outbox in the same transaction. A sowing-day correction may not pass the first transplant. `PlantInstance.residences()` gives the bed and location of a crop for every day since sowing.

- **Value delivered**: Seedlings move from the seedbed to their final bed, even in another location, keeping their history.
- **Definition of Done**:
  - Batch endpoint `POST /api/v1/plant-instances/transplant` with items `{ plantInstanceId, bedId, position }` and a date (default today). The target bed must be owned and active and may belong to any of the user's locations.
  - Spatial validation on the target bed (inside bounds, spacing and collisions) as for placement.
  - Sets `bedId`, `position` and `transplantedAt`, updates the growth status, and emits a `plant-instance.transplanted` event carrying `fromBedId`, `toBedId` and the date. Seedlings not transplanted are removed with the existing flow.
  - The transplant history is queryable, so degree-day sums can tell which location's weather applies to each day (Iteration 84f).
- **Roadmap Divergence Notes** (2026-11-24):
  - `Bed.removePlant` does not exist (the only `removePlant` belongs to plant bookmarks). Since Iteration 24 crops are a standalone aggregate and a bed only raises its version when its crops change, so the move is `PlantInstance.transplantTo` and no bed method is needed.
  - Items are `{ id, version, bedId, position? }`, as in every other crop batch, so a transplant never overwrites a crop that changed since the gardener loaded it.
  - The transplant day is required, as `sownAt` is since Iteration 74: the server never fills in crop dates, and only the client knows the gardener's local day.
  - A position outside the target bed answers `409`, as placement does.
- **Dependencies**: Iteration 74.
- **Risks**: Partial batch failures; the request is all or nothing, as the other crop batches. Hardening off (acclimatisation) is out of scope.
- **Prompt for /speckit.specify**:
  ```text
  TRANSPLANT BETWEEN BEDS AND LOCATIONS
  WHY: Seedlings raised in a seedbed, possibly at home kilometres away, must move to their garden bed without losing their sowing date and history.
  WHAT: Add a batch transplant endpoint that validates the target bed spatially, moves each crop across beds or locations, sets transplantedAt and emits plant-instance.transplanted with origin and target beds.
  ```

## Iteration 77: Compute 36-Month Family Occupancy via DB Aggregation

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Analyzes crop rotation histories rapidly without hydrating massive object graphs in Node.js.
- **Definition of Done**: An optimized MongoDB Aggregation Pipeline calculates cumulative active days per botanical family using flat `HistoricalCropSummary` projections. A crop occupies its bed from `transplantedAt ?? sownAt`, and crops in a `seedbed` are left out (Iteration 74).
- **Dependencies**: Iteration 74.
- **Input available** ([Iteration 84w](#iteration-84w-crop-removal-with-a-reason-and-ended-crop-history)): the ended stays of each bed, with family, entry day, end day and reason, are derived by `PlantInstance.endedStays()` and listed by `GET /api/v1/plant-instances/history`; an ended cycle counts until its end day and a crop removed by mistake never counts.
- **Risks**: Aggregation pipeline performance on huge beds.
- **Prompt for /speckit.specify**:
  ```text
  COMPUTE 36-MONTH FAMILY OCCUPANCY VIA DB AGGREGATION
  WHY: Hydrating full historical entities in RAM to calculate rotation blocks the event loop.
  WHAT: Query 36 months of bed history using flat projections and compute cumulative active days per family via MongoDB Aggregations.
  ```

## Iteration 78: Generate Advisory Warnings for Soil Depletion

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Warns growers before pathogen and nutrient depletion occurs.
- **Definition of Done**: Spatial engine raises non-blocking warnings if cumulative family occupancy exceeds thresholds (e.g., 365 days). Seedbeds never receive rotation warnings (Iteration 74).
- **Dependencies**: Iteration 77, Iteration 68.
- **Input available** ([Iteration 84w](#iteration-84w-crop-removal-with-a-reason-and-ended-crop-history)): the ended stays of each bed, with family, entry day, end day and reason, are derived by `PlantInstance.endedStays()` and listed by `GET /api/v1/plant-instances/history`; an ended cycle counts until its end day and a crop removed by mistake never counts.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  GENERATING ADVISORY WARNINGS FOR SOIL DEPLETION
  WHY: Growing the same botanical family repeatedly depletes specific soil nutrients.
  WHAT: Integrate the 36-month DB aggregation into the SpatialService to emit non-blocking advisory warnings if threshold active days are exceeded.
  ```

---

# Phase 14: Reminders Engine

## Iteration 79: Implement Stateful Reminder Aggregate and CRUD

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md)

- **Status**: ✅ Delivered (2026-12-02, branch `098-reminders-crud`). New `Reminders` context and `/api/v1/reminders` (create, read by id, list, one `PATCH`, delete), collection `reminders` created by the DDL-only migration `20261202120000-create-reminders-collection.js`. Rules recorded in [reminders.md §3–§4](spec/modules/reminders.md#3-data-model).
  - **Divergences from the module text** (fixed in place): no `null` is stored, so a bed reminder has no `plantInstanceId` at all; `scheduledDate` is a calendar day, not an instant; `resolvedAt` is added, stamped by the server when a reminder is completed or dismissed; a resolved reminder can be reopened; a reminder is deleted for good (version-guarded), not soft-deleted; the dismissal reason is free text, written only by the user (the system codes of later iterations go to `resolutionCode`, see the amendment below).
  - **`dayRangeField`**: the due-day filter (`filter[scheduledDate][gte|lte]`) is the first declared range filter and the one exception to "one operator per field" ([query-dsl-contract.md §4.4](spec/modules/query-dsl-contract.md)).
  - **One `PATCH`** carries both state changes (`status`, `dismissedReason`) and edits (`scheduledDate`, `type`, `notes`), applied in a fixed order: reopen, details, resolve, reason. Details change only while pending or in the same request that reopens or resolves.
  - **Indexes left for later**: only the two agenda indexes exist (by owner, state and day; by owner and day). The by-crop and by-bed indexes the cascades of Iterations 81–82 need are deliberately not created yet.
- **Amendment: final reminder shape** (✅ delivered 2026-12-02, decided the same day, same branch `098-reminders-crud`): the front end builds the reminder views once, as it did for the outlook in [Iteration 84i](#iteration-84i-crop-risks-in-the-anomaly-outlook), so the contract takes its final shape before any automatic behaviour. Iterations 80, 81, 82, 84r and 85 write data the first shape could not express. The front end can now consume reminders. Rules in [reminders.md §3.7](spec/modules/reminders.md#37-final-shape-origin-anomaly-cause-deferral-and-system-resolution).
  - **`origin`** `'user' | 'system'`: always present and always stored; the server sets `user` on `POST`.
  - **`anomalySlug`**: the anomaly a `treatment` reminder addresses, set by the user on `POST` (only with `type: 'treatment'`; it must name an active anomaly, otherwise `400`, as for plants) or by the system; it never changes afterwards. The list gains `filter[anomaly][eq|in]`, as `GET /api/v1/plants` does, so the outlook can show "a treatment is already planned" for user and system reminders alike. Retiring an anomaly is not refused because of reminders: they keep the slug.
  - **`cause`**: present exactly when `origin` is `system`, discriminated by `kind`: `{ kind: 'anomalyRisk', outlookEntry: 'emergenceWindow' | 'favourableConditions' }` (84r) or `{ kind: 'followUp', previousReminderId }` (80).
  - **No recurrence rule**: each repetition is its own reminder, created by the system and chained with `cause.followUp`. A "recurring treatment" is the chain of treatment reminders of one anomaly. A user-defined rule ("water every 3 days") is not on the roadmap; if it comes, it is a new optional field.
  - **`deferral`** `{ originalDate, reason: 'rain' }`: present only when the system moved the day; `originalDate` is the day before the first deferral. A user change of `scheduledDate` removes it; resolving or reopening keeps it.
  - **`resolutionCode`**: present only when the system completed (`actionLogged`) or dismissed (`anomalyRecovered`, `instanceRemoved`, `bedRemoved`, `bedEmptied`, `riskSubsided`) the reminder; any user status change removes it. `dismissedReason` stays user text only; the system never writes it.
  - **Editing**: on a system reminder the user can do everything they can on their own, except change `type`, which is refused (`409`) on any reminder that is system-made or carries an `anomalySlug`. `origin`, `cause`, `anomalySlug`, `deferral` and `resolutionCode` in a `PATCH` → `400`; `origin`, `cause`, `deferral` and `resolutionCode` in a `POST` → `400`.
  - **Forward compatibility**: the contract states that clients treat an unknown `cause.kind`, `outlookEntry`, `deferral.reason` or `resolutionCode` as unavailable, as in the outlook.
  - **Shape and validation only**: the aggregate gains the system operations (plan with a cause, defer, resolve with a code) so tests and seeders can build system reminders, but nothing calls them outside tests until Iterations 80–85. The DDL-only migration `20261202130000-create-reminders-anomaly-index.js` adds the by-anomaly index (only documents with a slug); the 79 migration is left as it ran. The system operations stamp the actor `system`. Treatments are checked against active anomalies through a Reminders-owned port served by the existing anomaly read repository, so nothing in Reminders imports Anomalies.
  - **Divergence from the decided shape** (fixed in place in [reminders.md §3.6](spec/modules/reminders.md#36-collection-reminders)): the by-anomaly index is `{ userId, anomalySlug, status, scheduledDate, _id }`, not `{ userId, anomalySlug, status }`. The decided key is its prefix; the `scheduledDate, _id` suffix lets the outlook's query (several anomalies, pending, by due day) take its sort from the index, like the two agenda indexes.
- **Value delivered**: Minimizes cognitive overhead for growers by compiling an explicit daily care calendar.
- **Definition of Done**: `Reminder` aggregate, collection, and CRUD routes created (`pending`, `completed`, `dismissed`). Amendment: the reminder answers its final shape (`origin`, `anomalySlug`, `cause`, `deferral`, `resolutionCode`), the list filters by anomaly, and every system-only field is refused from clients.
- **Dependencies**: None.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT STATEFUL REMINDER AGGREGATE AND CRUD
  WHY: Calculating crop schedules in real-time on every load causes massive bottlenecks. Persisted state ensures O(1) reads.
  WHAT: Implement `Reminder` aggregate and standard CRUD endpoints.
  ```

## Iteration 80: Reschedule Reminders and Cancel Treatments on Anomaly Recovery via Kafka Events

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md)

- **Status**: ✅ Delivered (2026-12-20, branch `136-log-driven-reminders`). Each recorded entry of the log stages `cultivation-log-entry.recorded`. The consumer `work-logged-reminder-update` (consumer worker) completes the pending reminders that the work covers, plans the next watering and, on a recovery, dismisses the treatments. No endpoint, contract or migration changed. Deploy the consumer worker before the API, or both together: an older worker ignores the event. Rules in [reminders.md §5](spec/modules/reminders.md).
  - **Decided in specify**: only waterings plan a next reminder, with the interval of the plant catalog; work on a part of the bed or the crops completes nothing; early work completes at most one reminder, due up to 7 days later, and only the first work of a day does; a recovery clears only the bed or crop that its entry names; deleting an entry undoes nothing (since [Iteration 80c](#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together), the gardener can choose to reopen what it closed). [Iteration 72d](#iteration-72d-log-entries-for-a-set-of-crops) changed what counts as a part: a plant that no longer lives is not needed.
- **Value delivered**: Keeps care schedules perfectly synced with real actions and automatically clears resolved issues.
- **Definition of Done**: Logging a cultivation event completes matching pending Reminders and, for a watering, schedules the next one asynchronously. Logging a recovery dismisses the pending treatment reminders against that anomaly in the bed or crop that the entry names.
  - **Final reminder shape** ([Iteration 79 amendment](#iteration-79-implement-stateful-reminder-aggregate-and-crud), [reminders.md §3.7](spec/modules/reminders.md#37-final-shape-origin-anomaly-cause-deferral-and-system-resolution)): a completed reminder gets `resolutionCode: 'actionLogged'`; the next one is a new reminder with `origin: 'system'` and `cause: { kind: 'followUp', previousReminderId }` (there is no recurrence rule); a recovery dismisses the pending `treatment` reminders with that `anomalySlug` in its bed or crop, user-made or system-made, with `resolutionCode: 'anomalyRecovered'`. Only pending reminders are touched.
- **Dependencies**: Iteration 79 (including its final-shape amendment), Iteration 72, Iteration 45d (the `EventBus` port — consumer logic is built and tested in-process). _Production hardening (outbox reliability / Kafka distribution) comes from Iterations 46–51 but is not required to build this consumer's logic._
- **Risks**: Race conditions in asynchronous scheduling.
- **Prompt for /speckit.specify**:
  ```text
  RESCHEDULE REMINDERS AND CANCEL TREATMENTS ON RECOVERY
  WHY: Care calendars must react to real logged actions and cancel ongoing chemical/organic treatments once an anomaly is resolved.
  WHAT: Build Kafka consumers that listen to Event creation, complete matching pending Reminders, and cancel recurring treatment reminders upon receiving a recovery event.
  ```

## Iteration 80b: Completing a Reminder Records the Work

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [cultivation-logs.md](spec/modules/cultivation-logs.md), [openapi.md](spec/modules/openapi.md)

- **Status**: 🟡 Partial (built on 2027-01-01, branch `178-complete-reminder-records-work`, merged in PR #214: code complete, release 2.5.0 is left). It is published together with [Iteration 80c](#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together), never before it: without the undo, a mistake leaves its entry in the log. `POST /api/v1/reminders/{id}/completion` completes the reminder, records its entries and plans the next watering. The rules are in [reminders.md §3.3.1](spec/modules/reminders.md#331-completing-a-reminder-with-its-work).
- **Value delivered**: The gardener says once that the work is done: the reminder is closed, the log has it and the next watering is planned.
- **Why**: Logging work completes its reminder ([Iteration 80](#iteration-80-reschedule-reminders-and-cancel-treatments-on-anomaly-recovery-via-kafka-events)), but completing the reminder recorded nothing and did not plan the next watering. The owner expected both.
- **Definition of Done**:
  - Completing a reminder with the day of its work records its entry, both or neither. To close it without having done the work, the gardener dismisses it, which records nothing.
  - Sowing, thinning and pricking out record nothing there: they are automatic entries written by the application from crop operations, not by completing a reminder.
  - The day is today for the gardener, sent by the client, and can be another past day. The next watering is counted from it.
  - Each type needs the same details as its entry written by hand. `watering`, `pruning`, `weeding`, `mulching`, `staking` and `soilPreparation` need none. `harvest` names its species and accepts a weight for each. `fertilization` needs the product and the method, and `treatment` the target and the product.
  - `transplant` and `rotation` record nothing here: the entry of a transplant comes from the move, and the log has no rotation.
  - The entry has the target of the reminder: the bed, the crop or the set of crops.
  - The next watering follows the rules of [reminders.md §5.3](spec/modules/reminders.md#53-planning-the-next-watering). The new entry does not complete a second reminder.
  - A repeated request does not record the work twice.
- **Decided on 2027-01-01**:
  - It is a new operation. The `PATCH` with only `status: completed` stays as it was: it closes the reminder, records nothing and plans nothing. It serves the applications that are not updated and the option "already recorded", for work that is in the log.
  - A harvest of several species records one entry for each species that the gardener marks. The reminder is closed also for the others.
  - The author of the entry is whoever completes the reminder, also an editor of a shared garden.
  - Litres or notes are added after completing by replacing what was recorded, in one operation (Iteration 80c). Entries still never change.
  - The work is recorded in the bed where the crops were on that day. When they were in several, another day is asked for.
  - When the day is before the last watering in the log, the next one is counted from that last watering.
  - Left out: recording the harvest of a removed crop ([Iteration 72h](#iteration-72h-proposal-unscheduled-record-the-harvest-when-a-crop-is-removed-as-harvested)) and the undo (Iteration 80c).
- **Release**: in 2.5.0, with the order of [Iteration 80c](#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together), which has a migration. By itself this iteration asks for neither a migration nor an order, because its entries announce no event. Front end 1.7.0 follows: a client that completes with this route needs an API that can also undo.
- **Dependencies**: Iterations 80 and [72d](#iteration-72d-log-entries-for-a-set-of-crops).
- **Risks**:
  - An announced entry would complete the watering of next week too, so these entries are not announced.
  - Two overdue waterings of one bed, completed at the same instant, can each plan the next one ([reminders.md §5.6](spec/modules/reminders.md#56-known-limits)).
- **Prompt for /speckit.specify**:
  ```text
  COMPLETING A REMINDER RECORDS THE WORK
  WHY: Completing a reminder leaves no trace in the log and plans no next watering, so the gardener has to write the same work twice.
  WHAT: Completing a reminder records its log entry in the same operation, with the day and the details that its type needs, and plans the next watering. Dismissing records nothing. The entry must not complete another reminder.
  ```

## Iteration 80c: Undo a Completed Reminder and Its Log Entry Together

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [cultivation-logs.md](spec/modules/cultivation-logs.md), [openapi.md](spec/modules/openapi.md)

- **Status**: 🟡 Partial (built on 2027-01-01, branch `179-undo-completed-reminder`: code complete, release 2.5.0 is left, together with Iteration 80b). `GET`, `PUT` and `DELETE /api/v1/reminders/{id}/completion` read, correct and undo the work of a completion. `DELETE /api/v1/cultivation-log-entries/{id}?reopenReminders=true` reopens what the entry closed, and its `deletion-preview` says what that is. The rules are in [reminders.md §3.3.2](spec/modules/reminders.md#332-undoing-and-correcting-a-completion) and [§5.5](spec/modules/reminders.md#55-deleted-entries).
- **Value delivered**: A mistake is corrected in one place, and the agenda and the log tell the same story.
- **Why**: Deleting an entry undid nothing, and reopening a reminder did not touch the log. Since Iteration 80b, a reminder reopened and completed again with its work also left two entries.
- **Definition of Done**:
  - Undoing a completion reopens the reminder, deletes the entries that it recorded and deletes the next waterings that it planned, all or nothing. The client can know before which details and notes are lost.
  - Correcting a completion replaces its entries in one operation, to add litres or a note or to change the day. The reminder is never read as pending.
  - Deleting an entry that closed reminders lets the gardener choose if they go back to pending. The client can know it before asking.
  - A next watering is deleted only when it is still pending and no person ever changed it.
  - A reminder completed by an entry that the gardener wrote by hand is reopened without deleting that entry.
- **Decided on 2027-01-01**:
  - Only the owner of the garden, or whoever completed the reminder, undoes or corrects it.
  - The `PATCH` that reopens stays as it was, for the applications that are not updated: the entry and the next watering stay.
  - Deleting one entry of a harvest of several species, with the choice to reopen, leaves the others.
  - The same choice brings back the treatments that a recovery dismissed.
  - Deleting a completed reminder leaves what it recorded.
  - Entries from before this version, which keep no link, offer nothing to reopen.
  - Undoing deletes the next watering that nobody touched, also when an entry written by hand had planned it.
- **Release**: in 2.5.0, never without Iteration 80b.
  - The consumer worker is deployed before the API or together with it, so that it notes which entry closes each reminder. What an earlier worker closes offers nothing to reopen.
  - A migration creates two partial indexes when the API starts. It changes no document, and the worker does not need it.
  - Version 1.5.0 of the front end works without changes. 1.7.0 follows, and its message covers both iterations.
  - The earlier API ignores the new fields and indexes, so going back loses no data.
- **Dependencies**: Iteration 80b.
- **Risks**:
  - An undo deletes entries for good, so the client warns when one has details or notes.
  - During the minutes when both versions of the API run, a reminder can keep an old link to an entry ([reminders.md §5.6](spec/modules/reminders.md#56-known-limits)).
- **Prompt for /speckit.specify**:
  ```text
  UNDO A COMPLETED REMINDER AND ITS LOG ENTRY TOGETHER
  WHY: After a mistake, the agenda and the log contradict each other, because undoing one does not undo the other.
  WHAT: Reopening a reminder deletes the entry that it recorded and the untouched follow-up that it planned. Deleting an entry lets the gardener choose whether the reminders that it completed go back to pending.
  ```

## Iteration 80d: Reminders That Repeat

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [plant.md](spec/modules/plant.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: Feeding every 15 days or pruning once a year is planned once.
- **Why**: Only a watering plans the next one. The gardener creates every other repetition by hand.
- **Definition of Done**:
  - A reminder can repeat every number of days, weeks, months or years, chosen by the gardener. Completing it plans the next one, counted from the day of the work.
  - The application proposes a repetition from the catalog, and the gardener accepts it, changes it or removes it: the interval for watering, and the seasons and times a year for pruning.
  - The catalog has no interval for feeding, so it is chosen by hand.
  - The interval of the gardener wins over that of the catalog, also for watering.
  - A repetition ends when its bed or its crops go, or when the gardener stops it.
- **To settle in specify**:
  - What dismissing one does. Proposal: it skips this one and plans the next.
  - The next day of a monthly repetition that starts on the 31st.
- **Dependencies**: Iterations 80 and 80b.
- **Risks**: It changes the decision that there is no recurrence rule. Each repetition is still its own reminder.
- **Prompt for /speckit.specify**:
  ```text
  REMINDERS THAT REPEAT
  WHY: Only waterings plan the next one, so feeding and pruning have to be planned by hand every time.
  WHAT: Let the gardener repeat a reminder every number of days, weeks, months or years, with a proposal from the plant catalog for watering and pruning. Completing it plans the next one from the day of the work.
  ```

## Iteration 81: Dismiss Reminders on PlantInstance Deletion

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [event-bus.md](spec/modules/event-bus.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ✅ Delivered (2026-12-08, branch `109-dismiss-reminders-crop-removal`). The crop aggregate records `plant-instance.removed` on every accepted removal (single and batch, any reason), staged in the outbox in the removal transaction; the consumer `crop-removed-reminder-dismissal` (consumer worker) dismisses the crop's pending reminders with `instanceRemoved` through the new by-crop index (DDL-only migration `20261208120000-create-reminders-crop-index.js`). Removal answers unchanged. Rules in [reminders.md §6](spec/modules/reminders.md#6-cascading-invalidation-rules).
  - **Scope narrowed** (decided in specify): the bed deletion cascade retires crops in bulk outside the aggregate and announces nothing, so the reminders of a deleted bed's crops are left to Iteration 82.
- **Value delivered**: Prevents ghost alerts for plants that no longer exist.
- **Definition of Done**: Removing a crop, alone or in a batch, dismisses its pending Reminders, with `resolutionCode: 'instanceRemoved'` ([reminders.md §3.7](spec/modules/reminders.md#37-final-shape-origin-anomaly-cause-deferral-and-system-resolution)); `dismissedReason` is left untouched. Adds the by-crop index left out by Iteration 79. The bed deletion cascade is left to Iteration 82.
- **Dependencies**: Iteration 22, Iteration 79 (its final-shape amendment: `resolutionCode` and the system dismissal). It does not need Iteration 80, which was listed here before.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  DISMISS REMINDERS ON PLANTINSTANCE DELETION
  WHY: Users shouldn't receive watering alerts for dead or removed plants.
  WHAT: Implement a cascading Kafka consumer rule to dismiss instance-scoped Reminders when a PlantInstance is soft-deleted.
  ```

## Iteration 82: Dismiss Reminders on Bed Deletion

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [event-bus.md](spec/modules/event-bus.md), [bed.md](spec/modules/bed.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ✅ Delivered (2026-12-08, branch `110-dismiss-reminders-bed-deletion`). Two consumers in the consumer worker: `bed-deleted-reminder-dismissal` (on `bed.deleted`) dismisses with `bedRemoved` the bed's pending reminders and those of the crops that went away with it, wherever planned, whether the crop cascade has run or not; `bed-emptied-reminder-dismissal` (on `plant-instance.removed`, whose payload gains `bedId`, and `plant-instance.transplanted`) dismisses with `bedEmptied` the crop-dependent bed reminders (`pruning`, `treatment`, `harvest`; also `watering` until 2026-12-25) of a still-active bed left with no active crop. New by-bed index (DDL-only migration `20261208130000-create-reminders-bed-index.js`). Endpoint answers unchanged. Rules in [reminders.md §6](spec/modules/reminders.md#6-cascading-invalidation-rules).
  - **Changed (decision of the owner, 2026-12-25)**: a bed left without crops keeps its pending waterings, because the soil needs care also without crops. It replaces the decision of 2026-12-08, which counted `watering` as crop-dependent. The waterings of a crop still go with the crop, and those of a deleted bed with the bed. Waterings dismissed before the change stay as they are.
  - **Left out**: planning new waterings for a bed without crops ([Iteration 82c](#iteration-82c-proposal-unscheduled-keep-watering-beds-without-crops)); no backfill of reminders of beds deleted or emptied before this iteration; a reopened reminder is only dismissed again by a later deletion or emptying.
- **Value delivered**: Cleans up schedules when entire physical structures are removed.
- **Definition of Done**: Deleting a Bed dismisses all associated pending Reminders in cascade, with `resolutionCode: 'bedRemoved'`; a bed left with no living crop dismisses its crop-dependent bed reminders with `resolutionCode: 'bedEmptied'` (which types count as crop-dependent is settled in specify) ([reminders.md §3.7](spec/modules/reminders.md#37-final-shape-origin-anomaly-cause-deferral-and-system-resolution)). Adds the by-bed index left out by Iteration 79.
  - **Left by Iteration 81**: the crops retired by the bed cascade do not announce `plant-instance.removed`, so their reminders are this iteration's. A crop transplanted into the deleted bed may have reminders planned in its earlier bed: looking only by `bedId` misses them; look by the bed's crops too (the by-crop index of Iteration 81 serves that).
- **Dependencies**: Iteration 81.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  DISMISS REMINDERS ON BED DELETION
  WHY: Deleting a Bed must clean up all associated pending care tasks to prevent ghost alerts.
  WHAT: Implement a cascading Kafka consumer rule to dismiss all bed-scoped and associated instance-scoped Reminders when a Bed is deleted.
  ```

## Iteration 82b: Reminders for a Set of Crops in One Bed

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-12-09, branch `111-reminder-crop-groups`). Requested by agro-front feature 071 ("one crop" target and reminders for a selection on the plan).
- **Delivered**:
  - A reminder targets its bed (`scope: 'bed'`) or a set of 1 to 1000 distinct crops of that bed, of one or several species (`scope: 'crops'`, `plantInstanceIds`, order kept); a single plant is a set of one. The single-crop target (`scope: 'instance'`, `plantInstanceId`) is retired from the API, the domain and storage.
  - Creation reads the set in one query and refuses missing (404), other-bed (400) and no-longer-growing (409) crops, in that order, naming every crop of the reported kind as `plantInstanceIds.<index>`; repeats are refused by the body schema at the repeat's index.
  - Agenda: `filter[plantInstanceIds][has|hasAny]` replaces `filter[plantInstanceId]`, served by the new multikey index `reminders_userId_plantInstanceIds_status_scheduledDate` (migration `20261209121000-replace-reminders-crop-index.js`, which drops the single-crop index of Iteration 81).
  - Reactions: `crop-removed-reminder-dismissal` and `bed-deleted-reminder-dismissal` take the removed or retired crops out of every pending set holding them (`Reminder.releaseCrops`); the reminder whose last crop goes is dismissed with `instanceRemoved` or `bedRemoved` and keeps that last crop. Each removal is applied once whatever the order of a batch's events; concurrent releases of one reminder conflict on the version and are retried. Removal and deletion answers unchanged.
  - Conversion: migration `20261209120000-reminders-crop-sets.js` turned the stored crop reminders into sets of one (version + 1, actor `system`); its `down` refuses while any set holds more than one crop.
  - **Breaking change for agro-front 071**: `scope: 'crops'` and `plantInstanceIds` on create and read, the new crop filter, the error keys `plantInstanceIds.<index>`; converted reminders get a new `ETag`.
- **Left out**: recurrence, sets that grow (crops sown later never join), editing the target after creation, sets spanning several beds, and dismissing again a reminder reopened after its crops left.
- **Value delivered**: one task for a set of plants instead of one card per plant, kept in step with the crops that are removed.
- **Dependencies**: Iterations 81 and 82.

## Iteration 82c (Proposal, unscheduled): Keep Watering Beds Without Crops

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md)

- **Status**: ⬜ Pending (proposal, 2026-12-25, from the decision to keep the pending waterings of a bed left without crops, [Iteration 82](#iteration-82-dismiss-reminders-on-bed-deletion)).
- **Value delivered**: The soil of a resting bed keeps being watered without the gardener planning each watering by hand.
- **Problem**: The interval of the next watering comes from the crops of the bed. Without crops there is none, so completing the pending watering of an empty bed plans no other.
- **To settle in specify**: the frequency without crops (a fixed one, one chosen by the gardener for the bed, or the last one that its crops had), whether it applies to every type of bed, and when it stops.
- **Dependencies**: Iterations 80 and 82.
- **Risks**: Waterings that nobody wants for beds left empty on purpose.
- **Prompt for /speckit.specify**:
  ```text
  KEEP WATERING BEDS WITHOUT CROPS
  WHY: The soil needs care also when nothing grows in it, but the agenda stops asking for water after the pending watering is done.
  WHAT: When a watering of a bed without crops is completed by logged work, plan the next one with a frequency that does not depend on crops. Settle where that frequency comes from and when it stops.
  ```

## Iteration 83: Integrate Open-Meteo Forecasts with Redis GeoHash

**Spec Module(s)**: [weather.md](spec/modules/weather.md), [reminders.md](spec/modules/reminders.md)

- **Status**: ✅ Delivered (2026-11-20, branch `076-weather-forecast-history`). Authenticated `GET /api/v1/weather/forecast` backed by Open-Meteo, cached per GeoHash cell with a 2-hour TTL by default and a stale-grace fallback during provider outages. Delivered together with Iterations 84 and 84b.
- **Value delivered**: Lays the foundation for meteorologically adaptive agriculture and exposes authenticated weather forecast endpoints for growing sites.
- **Definition of Done**: Open-Meteo API integration fetches temperature and precipitation forecasts. Results cache in Redis by GeoHash (precision 6, ~1 km) with a 2-hour TTL and grace-window stale fallback. Exposed via authenticated REST endpoint `/api/v1/weather/forecast`.
- **Dependencies**: Iteration 30.
- **Risks**: External API failures or rate limits.
- **Roadmap Divergence Note**: Re-scopes the original internal-only reminder input framing into a public, front-consumable REST API resource documented in OpenAPI.
- **Prompt for /speckit.specify**:
  ```text
  INTEGRATE OPEN-METEO FORECASTS WITH REDIS GEOHASH
  WHY: Static calendars ignore real weather. Calling APIs per user hits rate limits.
  WHAT: Integrate Open-Meteo precipitation and temperature forecasts. Cache data in Redis using a shared GeoHash key with a 2-hour TTL and expose via public REST.
  ```

## Iteration 84: Implement Promise Deduplication for Weather Fetching

**Spec Module(s)**: [weather.md](spec/modules/weather.md), [reminders.md](spec/modules/reminders.md)

- **Status**: ✅ Delivered (2026-11-20, branch `076-weather-forecast-history`). Concurrent forecast fetches for the same cold cell share one in-flight request (`coalesce`), so only one upstream call leaves per cell. Delivered together with Iterations 83 and 84b.
- **Value delivered**: Protects against thundering herds when thousands of reminders fire simultaneously.
- **Definition of Done**: First thread initiates Open-Meteo fetch; concurrent threads await the same Promise without making new HTTP requests.
- **Dependencies**: Iteration 83.
- **Risks**: Memory leaks if the Promise Map is not cleared on resolution.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT PROMISE DEDUPLICATION FOR WEATHER FETCHING
  WHY: Thousands of concurrent reminders fetching weather simultaneously will overwhelm Open-Meteo if the Redis cache is empty.
  WHAT: Implement lazy fetching via Promise Deduplication, storing pending fetches in a memory Map to ensure only 1 HTTP request goes out.
  ```

## Iteration 84b: Durable ERA5 Weather History & Background Backfill

**Spec Module(s)**: [weather.md](spec/modules/weather.md)

- **Status**: ✅ Delivered (2026-11-20, branch `076-weather-forecast-history`). `GET /api/v1/weather/history` serves the stored `weather_daily` records of a date range and reports uncovered gaps; requested cells are tracked in `weather_cells` and backfilled from the ERA5 archive by the separate `weatherWorker`. Delivered together with Iterations 83 and 84.
- **Operation**: npm scripts `weather:dev` / `start:weather` launch the worker, and `dev:services` starts it with the other workers. The deployed mode is a scheduled one-shot run (Iteration 84o: `start:weather:once` as a Railway cron service every 6 h, one run then exit). The long-running mode (`weather:dev`, `start:weather`, `dev:services`; one run at start-up, then every 6 h) stays for local development. Only one weather execution may run at a time per database: the archive spending budget is shared through Mongo, but nothing stops two executions from fetching the same chunk.
- **Value delivered**: Unlocks historical climate tracking and retrospective agronomic analysis for growing sites.
- **Definition of Done**: Persistent daily weather observations (`weather_daily`) queried by date range with uncovered gap reporting via `/api/v1/weather/history`. Requested geographic cells are tracked in `weather_cells` and lazily backfilled from Open-Meteo ERA5 archive on a dedicated worker schedule (`weatherWorker`).
- **Dependencies**: Iteration 83, Iteration 84.
- **Risks**: Open-Meteo archive API latency and 5-day ERA5 finalization lag.
- **Roadmap Divergence Note**: Net-new persistence layer for historical weather observations extending the original forecast-only roadmap scope.
- **Prompt for /speckit.specify**:
  ```text
  DURABLE ERA5 WEATHER HISTORY AND BACKGROUND BACKFILL
  WHY: Growers and care engines need historical weather observations to track soil moisture trends, growing degree days, and frost events.
  WHAT: Store daily observations in MongoDB, expose date-range history queries with uncovered sub-ranges, and backfill ERA5 archive observations asynchronously via worker.
  ```

## Iteration 84c: Rich Agronomic Weather Variables

**Spec Module(s)**: [weather.md](spec/modules/weather.md)

- **Status**: ✅ Delivered (2026-11-22, branch `077-weather-agronomic-variables`). Opt-in `variables` parameter on both weather endpoints, as described in the Definition of Done below.
- **Superseded in part**: Iteration 84j removed the generic `gdd` variable (forecast pass-through and history derivation); the rest of this entry stands as delivered.
- **Value delivered**: Growers and care engines get the agronomic variables that drive irrigation, phenology and crop-protection decisions (reference evapotranspiration, vapour pressure deficit, soil temperature and moisture by depth, photoperiod, growing degree days, humidity, precipitation probability and hours, wind, solar radiation, weather code, leaf wetness and moon data) on the existing forecast and history endpoints.
- **Definition of Done**: Opt-in `variables` query parameter on `/api/v1/weather/forecast` and `/api/v1/weather/history`; without it both responses are byte-identical to Iteration 84b. One shared provider-neutral variable catalog with per-endpoint applicability in OpenAPI (`x-weather-applicability`). Soil layers exposed as `{ fromCm, toCm, mean }`. Forecast cached under `weather:forecast:v2:{cell}` with one provider call per cell regardless of selection. History stores the provider-sourced measurements in `weather_daily` (`agronomy`, `timezone`) and already-covered cells re-capture themselves through `weather_cells.measurementSet`. No migration.
- **Dependencies**: Iteration 83, Iteration 84, Iteration 84b.
- **Risks**: Archive re-capture payload size (8 hourly soil series per day); provider identifiers documented only as labels (confirmed against live responses and frozen in fixtures).
- **Roadmap Divergence Note**: Net-new scope beyond the temperature + precipitation contract of Iterations 83/84b. Owner checkpoints taken as defaults: (1) moon data is computed by the system on both endpoints with one deterministic function (new `astronomy-engine` dependency) so the phase matches exactly for the same date; (2) history growing degree days are derived at read time from the stored daily minimum and maximum with the provider's parameters (base 0 °C, cap 50 °C); (3) spec corrections from the provider docs: `precipitationHours` applies to both endpoints, and forecast soil moisture is banded (only forecast soil temperature uses point depths).
- **Prompt for /speckit.specify**:
  ```text
  RICH AGRONOMIC WEATHER VARIABLES (FORECAST & HISTORY)
  WHY: Temperature and precipitation alone cannot drive irrigation, phenology or disease-risk decisions.
  WHAT: Opt-in per-day agronomic variables on both weather endpoints, provider-neutral names, per-endpoint applicability, soil layers by depth, no nulls, unchanged response without a selection.
  ```

## Iteration 84d: Optional Thermal Phenology Block on Plant Aggregate

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [api-layer.md](spec/modules/api-layer.md)

- **Status**: ✅ Delivered (2026-11-22, branch `078-plant-thermal-phenology`). Optional `phenology.thermal` (`PlantThermal` + `PlantThermalMilestone`) written through `POST /api/v1/plants` and `PATCH /api/v1/plants/{id}` and returned by every plant read that includes phenology (single, listing, `fields[plants]=phenology`). Lists keep the submitted order (a reorder is a change); empty `sources` is no sources; repeated citations are rejected, not dropped. No migration, endpoint, index or DI registration. See [plant.md Sec. 4.3](spec/modules/plant.md).

- **Value delivered**: Biological plant sheets in the catalog can record species-level base temperatures, optional upper developmental cutoffs, and degree-day targets to agronomic milestones, establishing the biological baseline for microclimatic phenology tracking.
- **Definition of Done**:
  - `PlantPhenology` supports an optional `thermal?: PlantThermal` submodel containing:
    - `baseTemperature`: number in °C (lower developmental threshold below which metabolic activity ceases, e.g. 10.0 °C for tomato, 4.4 °C for lettuce).
    - `upperCutoff`: optional number in °C (upper developmental threshold above which additional heat no longer accelerates development or induces heat dormancy, e.g. 30.0–35.0 °C).
    - `milestones`: non-empty array of `{ milestone: 'harvest' | 'flowering' | 'maturity', targetGdd: number, fromEvent: 'sowing' | 'transplant', description?: string }`.
    - `sources`: optional array of bibliographic citation strings documenting the scientific origin of the thermal parameters.
  - **Design Decision (`fromEvent` location)**: The reference baseline event (`fromEvent: 'sowing' | 'transplant'`) is encapsulated within each milestone of the `Plant` definition (`PlantThermalMilestone`). In published agronomic literature, degree-day totals are empirically established from either direct field sowing (common for root crops and legumes) or field transplanting (common for solanaceous and brassica crops). Anchoring `fromEvent` to the milestone preserves traceability to source literature. Concurrently, `PlantInstance` records `sownAt` and, once transplanted, `transplantedAt` (calendar days, [Iteration 74](#iteration-74-seedbeds-as-beds-and-explicit-sowing-dates)), allowing the thermal progress engine to align each milestone with its baseline event.
  - **PATCH Semantics & Persistence**: Follows JSON Merge Patch and project conventions: omitted properties are ignored; `null` explicitly removes/clears the field or entire block (`phenology.thermal: null` unsets the thermal block). MongoDB never stores `null`: unsetting via `$unset`, omitting keys from documents and JSON responses (only `deletedAt: null` is tolerated elsewhere in storage).
  - **Validation**: Zod checks shape and single-field bounds: `baseTemperature` between -5.0 °C and 35.0 °C; `upperCutoff` at most 50 °C; `targetGdd` a positive number; 1–3 milestones. Rules that span fields or items are domain rules of `PlantThermal`, evaluated on the profile that results from the request: `upperCutoff` strictly greater than `baseTemperature` (a Zod check would only see the submitted fragment, so a `PATCH` of the base alone could break it), unique milestone names, unique citations and completeness of a new profile. Every rejection reports the field path in `errors`.
  - OpenAPI schemas updated (`PlantThermal`, `PlantThermalMilestone`, `PlantPhenology`).
- **Dependencies**: Iteration 7, Iteration 12, Iteration 35.
- **Risks**: None; purely additive and optional on existing plant records.
- **Roadmap Divergence Note**: Refines and structures the thermal data model previously outlined in the initial Iteration 84d sketch into a dedicated schema with milestone-level origin events.
- **Prompt for /speckit.specify**:
  ```text
  OPTIONAL THERMAL PHENOLOGY BLOCK ON PLANT AGGREGATE
  WHY: Calendar days cannot reliably predict plant development across varying microclimates and seasons; heat accumulation above a species-specific base temperature is required.
  WHAT: Add optional `phenology.thermal` to Plant aggregate with `baseTemperature`, optional `upperCutoff`, and an array of `milestones` ({ milestone, targetGdd, fromEvent: 'sowing' | 'transplant' }), with full Zod validation, JSON Merge Patch null-removal, and Mongo key-omission.
  ```

## Iteration 84e: Curate Baseline Thermal Requirements for Catalog Plants

**Spec Module(s)**: [plant.md](spec/modules/plant.md)

- **Status**: ✅ Delivered (2026-11-22, branch `079-curate-thermal-baselines`). Forty-six profiles, each figure read in the full text of its source, are in the local catalog: tomato, lettuce, carrot, pepper, onion, zucchini, common bean, sweet corn, broccoli, cucumber, pea, sunflower, canola, barley, oats, wheat, sorghum, eggplant, watermelon, chickpea, faba bean, okra, flax, cauliflower, Brussels sprouts, safflower, fennel, cowpea, spinach, radish, beet, arugula, escarole, basil, garlic, potato, cotton, melon, edamame (soybean), rice, Indian mustard, foxtail millet, proso millet, durum wheat, peanut and anise (the last thirty-eight beyond the initial cohort; the last twenty-nine added 2026-11-23). Since 2026-11-23 a less precise figure is accepted for this orientative gardening app when its milestone description starts with "Approximate:" and says why; figures that would be wrong stay out. They were applied through the existing `PATCH /api/v1/plants/{id}` with `If-Match`, so no code is added to the application. Dev and production take the public catalog from a dump of the local database, so no dataset or apply script is kept in the repository. **Divergence from the DoD below**: no versioned dataset, dataset contract test or apply script is kept (the API's own validation rejects a bad body), and there is no fixed species list.

- **Value delivered**: Populates verified, scientifically cited base temperatures and GDD-to-harvest milestones for an initial cohort of essential garden crops, giving users immediate access to thermal progress tracking.
- **Definition of Done**:
  - Research and curation of an initial cohort of 8–10 diverse species (`Solanum lycopersicum` / Tomato, `Lactuca sativa` / Lettuce, `Daucus carota` / Carrot, `Capsicum annuum` / Pepper, `Allium cepa` / Onion, `Raphanus sativus` / Radish, `Spinacia oleracea` / Spinach, `Ocimum basilicum` / Basil, `Cucurbita pepo` / Zucchini, `Phaseolus vulgaris` / Common bean). Each species is matched to an existing catalog plant by `scientificName`; a species missing from an environment's catalog is reported, never created by this iteration.
  - **Traceable Sourcing**: Every curated record carries explicit bibliographic citations in `sources` (e.g. FAO Irrigation and Drainage Paper 56, UC Davis IPM Phenology Models, Cornell Cooperative Extension, INRAE).
  - **Explicit Variety Criterion**: Cultivars within a species can vary widely in degree-day requirements (e.g. early 60-day cherry tomato vs 90-day late beefsteak). The species-level catalog entry represents the standard, mid-season reference cultivar (e.g. "Standard mid-season cultivar, ~75–80 days equivalent"), documented in the milestone description and citations.
  - **Curation Through the API**: Values enter the catalog only through `PATCH /api/v1/plants/{id}` (Iteration 84d), sent as a catalog maintainer with `If-Match`. Each real change therefore passes the same Zod and `PlantThermal` validation as any edit, increments `version` and refreshes `updatedAt`/`updatedBy`. No `migrate-mongo` migration and no direct database writes (Constitution, "Migration Data Seeding": migrations stay purely DDL).
  - **Versioned Curated Dataset**: The cohort lives in the repository as one data file keyed by `scientificName`, holding each `phenology.thermal` payload with its `sources`, so values are reviewed in a PR and reproducible in every environment.
  - **Dataset Contract Test** (`no-db`): every entry is accepted by the plant update request schema and builds a valid `PlantThermal`; every entry has at least one source; `scientificName` values are unique and stored-form (lowercase). Bad data fails CI, not the apply run.
  - **Apply Script**: Reads the dataset and, per species, resolves the plant through the plant listing (exact `scientificName` match), then sends the `PATCH` with the current ETag. Dry run by default; an entry equal to the stored profile is reported as unchanged (the API also leaves `version` untouched); a different existing profile is reported as a conflict and not overwritten without an explicit flag; ends with a per-species report (applied, unchanged, conflict, missing, rejected).
  - **Rollback**: `PATCH` with `phenology.thermal: null` on the affected plants, versioned and audited like the forward change.
- **Dependencies**: Iteration 84d.
- **Risks**: Minor discrepancies in base temperatures across research stations; mitigated by choosing recognized extension consensus standards (UC Davis / FAO) and recording exact literature sources. A cohort species absent from a given environment's catalog; surfaced as `missing` in the apply report.
- **Roadmap Divergence Note**: Replaces the earlier migration-based DoD (forward-only migration writing `phenology.thermal` without touching `version` or audit metadata, tested with `FakeMongoCollection`), which the constitution forbids. Curation through the maintainer API keeps versioning, audit and validation; the API's validation at apply time takes the place of the migration test (no dataset contract test was added, see Status).
- **Prompt for /speckit.specify**:
  ```text
  CURATE BASELINE THERMAL REQUIREMENTS FOR CATALOG PLANTS
  WHY: Thermal calculation logic requires accurate species-level biological thresholds and targets to produce meaningful progress calculations.
  WHAT: A versioned, cited dataset of `phenology.thermal` profiles (baseTemperature, upperCutoff, milestones with targetGdd and fromEvent, sources) for 8-10 catalog species under the mid-season reference cultivar convention, validated by a no-db contract test and applied through PATCH /api/v1/plants/{id} as a catalog maintainer with If-Match (dry run by default, idempotent, never overwrites a different profile silently). No migration, no direct database writes.
  ```

## Iteration 84f: Crop Thermal Progress & Adaptive Harvest Projection

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [weather.md](spec/modules/weather.md), [bed.md](spec/modules/bed.md), [plant.md](spec/modules/plant.md)

- **Status**: ✅ Delivered (2026-11-26, branch `085-crop-thermal-progress`). `GET /api/v1/plant-instances/{id}?include=thermalProgress` and `GET /api/v1/plant-instances?include=thermalProgress` return each milestone's degree days, percentage, reached day or projection, as described in [plant-instance.md §5.5](spec/modules/plant-instance.md); the weather side is the in-process temperature outlook of [weather.md §8](spec/modules/weather.md). Plant milestones accept the `approximate` flag and the curated dataset uses it.
- **Divergences recorded** (they supersede the Definition of Done below where they differ):
  - No `null` progress: every requested crop carries a `thermalProgress` object, `{ status: 'unavailable', reason }` or `{ status: 'tracked', … }`.
  - Codes are camelCase like the rest of the API: `indoor` instead of `indoor_protected`, the `greenhouse` warning instead of `greenhouse_ambient_untracked`; the other reasons are `harvested`, `noThermalProfile` and `noSiteCoordinates`.
  - A `transplant` milestone counts from the first move into a bed that is not a seedbed, not from `transplantedAt` (the latest move); a crop sown in a garden bed counts from `sownAt`, and one only ever in seedbeds is `awaitingTransplant`.
  - Only completed days count: the sums run from the milestone's start to yesterday, with "today" in the site's time zone.
  - `percent` is capped at 100; a reached milestone keeps adding degree days and states its `reachedAt`.
  - A response with progress carries no `ETag` (and never answers `304`), like every other tailored read.
  - The plant-instance listing moved to the canonical `listQuerySchema` and gained `in` on `filter[bedId]` and `filter[plantId]`; its other parameters and defaults are unchanged.
  - The previous wording of [plant-instance.md §5.5](spec/modules/plant-instance.md) (one progress object per crop, ten-year means, layout queries) is outdated and was rewritten.
  - The projection beyond the forecast is a range from the typical temperatures ±1.5 °C, limited to one year from its start day (`latestAfter` or `notReachedWithinYear` past it).
- **Value delivered**: Growers see the exact physiological heat units accumulated by each living crop instance, their percentage toward harvest, and a dynamically adapting harvest date that accounts for local microclimate and near-term weather forecasts.
- **Available from Iteration 75**: every crop carries its read-only `transplants` history, and `PlantInstance.residences()` returns the bed and location of the crop for every day since sowing (same-day fixes keep the last move). `transplantedAt` is the **latest** move, so a milestone counted "from transplant" starts at the last move; pick the first move into a non-seedbed from the history if pricking out should not count. Known limitation: a crop never transplanted has no history, so its past days are placed in its bed's current location; if that bed is later moved to another location, the earlier days count there.
- **Definition of Done**:
  - **Standard Daily GDD Calculation**: For each day from the crop's baseline date (`sownAt`, or `transplantedAt` for a milestone counted from transplanting) up to today, GDD is calculated from the bed location's stored daily minimum and maximum temperatures in `weather_daily` using the standard agricultural horizontal cutoff method:
    `min' = max(baseTemperature, min(tmin, upperCutoff ?? tmin))`
    `max' = max(baseTemperature, min(tmax, upperCutoff ?? tmax))`
    `gdd_day = max(0, (min' + max') / 2 - baseTemperature)`
  - **Sole Source of Degree Days**: The weather endpoints expose no degree-day figure (removed in Iteration 84j). Daily GDD is evaluated dynamically with the plant's specific base and cutoff temperatures.
  - **Cumulative Progress & Percentage**:
    Sum of daily GDD from that baseline date up to today, exposed on the crop read side (`GET /api/v1/plant-instances/{id}` and layout queries) alongside percentage of target reached: `round((accumulatedGdd / targetGdd) * 100)`.
  - **Adaptive Milestone Projection**:
    If target GDD is not yet reached, project the estimated harvest date by:
    1. Stepping forward through the 16-day forecast from `/api/v1/weather/forecast` (calculating forecasted daily GDD).
    2. If the target remains unmet after the forecast window, stepping forward using the five-year daily temperature climatology of that weather cell (Iteration 84k) until the target is satisfied.
  - **Boundary Cases & Resilience**:
    - Crops whose `Plant` lacks `phenology.thermal`: `thermalProgress: null` (or omitted), request succeeds with 200.
    - Beds without `locationId` or whose location lacks geographic coordinates: `thermalProgress: null`, request succeeds with 200.
    - Unfinalized ERA5 history gap (past 5 days): falls back to forecast/recent observations.
  - **Protected Environment Handling (Iteration 86 Coherence)**:
    - Beds with `environment: 'indoor'` bypass thermal tracking (`thermalProgress: null`, `reason: 'indoor_protected'`).
    - Beds with `environment: 'greenhouse'` are flagged with `environmentWarning: 'greenhouse_ambient_untracked'` because outdoor ERA5 reanalysis underestimates unheated greenhouse heat accumulation without localized sensors.
  - **Refinements agreed on 2026-11-23** (supersede the points above where they differ):
    - Progress is computed **per milestone** (a profile has up to three: `flowering`, `harvest`, `maturity`), each from its own event: `sownAt` or `transplantedAt` (Iterations 74–75).
    - A crop that moved between beds sums segments: each day uses the weather of the location where the crop was that day (transplant history). Days in an `indoor` seedbed add nothing.
    - The projected date beyond the 16-day forecast is shown as a range, not a single day.
    - Exposed as an opt-in computed field on `GET /api/v1/plant-instances/{id}` and on the plant-instance listing (computed once per location for all its crops), **not** on the location layout, which stays spatial.
    - Milestones carry a structured `approximate: boolean` instead of the `Approximate:` description prefix used by the curated dataset; the curated profiles are updated in the same change.
- **Dependencies**: Iteration 20, Iteration 29, Iteration 74a, Iteration 74, Iteration 75, Iteration 84b, Iteration 84c, Iteration 84d, Iteration 84e, Iteration 84j, Iteration 84k, Iteration 86.
- **Risks**: Cold geographic cells without complete backfill; mitigated by using available ERA5 history and falling back gracefully without failing the request.
- **Roadmap Divergence Note**: Supersedes and expands the original brief Iteration 84d proposal into a multi-step agronomic pipeline with explicit milestone projection and protected environment boundaries.
- **Prompt for /speckit.specify**:
  ```text
  CROP THERMAL PROGRESS AND ADAPTIVE HARVEST PROJECTION
  WHY: Fixed calendar maturity days fail when temperatures fluctuate; degree-days accumulated from real site weather predict development accurately.
  WHAT: Compute per-crop accumulated GDD from sownAt or transplantedAt using stored site daily Tmin/Tmax clamped to plant base/cutoff, expose % progress and projected harvest date via forecast + historical climatological mean, gracefully omit for crops without data/location, and flag greenhouse or bypass indoor beds.
  ```

## Iteration 84l: Record the Planting Day of Bought Seedlings

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ✅ Delivered (2026-11-26, branch `086-bought-seedling-planting`). A crop can carry an optional `boughtSeedling: { plantedAt, sownAtEstimated? }` record on placement, update and every read; `sowing` milestones count from `sownAt` through the nursery days and `transplant` milestones from `plantedAt`, as described in [plant-instance.md §5.1, §5.2, §5.3 and §5.5](spec/modules/plant-instance.md). Since [Iteration 72j](#iteration-72j-record-the-planting-of-bought-seedlings), the record also holds the nursery, and saving it writes the planting in the log.
- **Divergences recorded** (they supersede the Definition of Done below where they differ):
  - `sownAt` keeps its meaning and stays required: for a bought seedling it is the day the seedling was sown at the nursery, recorded or estimated by the grower. No migration; existing crops read exactly as before.
  - The record is one nested `boughtSeedling` object, not a top-level `plantedAt`, which stays retired since Iteration 74. Its presence is the origin; `null` on update clears it and keeps `sownAt`; `plantedAt` is required to turn a crop into a bought seedling and is never taken from `sownAt`.
  - The estimate is the grower's `sownAtEstimated` flag, stored and returned only when true. An estimate of the sowing day per species stays a later proposal.
  - Nursery days (from `sownAt` to the day before `plantedAt`) are counted as outdoor days with the weather of the site where the seedling was planted, whatever that bed's environment, and are never greenhouse days.
  - `sowing` milestones that count from an estimated day carry `countsFromEstimated: true`. The new warning code is `nursery`, raised only when nursery days were actually counted (after `greenhouse` when both apply).
- **Value delivered**: Crops started from bought seedlings get sowing milestones that start on a realistic day, instead of on the day they were planted.
- **Definition of Done**:
  - A crop can record that it started as a bought seedling, with the day it was planted, separate from `sownAt`.
  - Thermal progress counts `sowing` milestones of such a crop from an estimated or recorded sowing day, and says when the start is estimated.
- **Dependencies**: Iteration 74, Iteration 84f.
- **Risks**: Nurseries rarely state the sowing day; an estimate per species may be needed and must be labelled as approximate.
- **Prompt for /speckit.specify**:
  ```text
  PLANTING DAY OF BOUGHT SEEDLINGS
  WHY: A bought seedling is recorded with its planting day as sownAt, so its sowing milestones start late and its thermal progress is understated.
  WHAT: Let a crop record that it started as a bought seedling and its planting day, and let thermal progress count sowing milestones from a recorded or estimated sowing day, labelled as such.
  ```

## Iteration 84m: Name the Batch Item in Crop Rule Errors

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [api-layer.md](spec/modules/api-layer.md)

- **Status**: ✅ Delivered (2026-12-26, branch `156-delivered-work-cleanup`). Batch placement and batch update name the item in crop rule errors, and two acceptance scenarios protect it: a batch placement and a batch update where the second crop is a bought seedling sown after its planting day (`items.1.sownAt`).
- **Value delivered**: When a crop rule refuses a batch, the grower sees which crop broke it. When this was proposed, a rule checked by the crop itself (a sowing day after the planting day, a conversion into a bought seedling without a planting day, a sowing day after the first transplant) named the field without the item: `sownAt` or `boughtSeedling.plantedAt` instead of `items.1.sownAt`. Shape and day-format errors already named the item.
- **Definition of Done**:
  - Batch placement and batch update report every crop rule error under `items.<index>.<field>`, for every rule the crop checks; single requests are unchanged.
  - Acceptance scenarios cover one placement rule and one update rule in a batch of at least two items.
- **Dependencies**: Iteration 84l.
- **Risks**: It changes the error paths a client may already read for batch requests; to be checked against the front end before scheduling.
- **Prompt for /speckit.specify**:
  ```text
  NAME THE BATCH ITEM IN CROP RULE ERRORS
  WHY: A batch refused by a crop rule names the field but not the crop, so the grower cannot tell which item to fix.
  WHAT: Report crop rule errors of batch placement and batch update under items.<index>.<field>, as shape errors already are.
  ```

## Iteration 84g: Spring Emergence Windows for Pests

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [location.md](spec/modules/location.md), [weather.md](spec/modules/weather.md)

- **Status**: ✅ Delivered (2026-11-27, branch `089-pest-degree-day-phenology`; sheets and models applied to the local catalog on 2026-11-29). Pest sheets accept the `emergence` model and `GET /api/v1/locations/{id}/anomaly-outlook` returns the spring windows of a site, as described in [knowledge.md](spec/modules/knowledge.md) and [location.md §3.1](spec/modules/location.md). Dev and production take the public catalog from a dump of the local database, so no dataset or apply script is kept in the repository.
- **Divergences recorded** (they supersede the Definition of Done below where they differ):
  - The season is the calendar year (1 July to 30 June in the south), not "the latest count-from day not after today": a pest counted from a later day shows as not started, projected from that day.
  - The path is `GET /api/v1/locations/{id}/anomaly-outlook`; its list is `emergenceWindows`, so Iteration 84h can add its own key. No `ETag`.
  - Within the forecast a threshold is expected on a single day; beyond it, on a range.
  - With more than 7 counted days without weather, thresholds not reached yet answer `weatherHistoryIncomplete` instead of a date, because a late date is the harmful direction for a pest.
  - The crop-independent degree-day code moved to `Agro/shared` (`MilestoneProjector` became `DegreeDayProjector`), and the API gained an injected `clock`.
  - The hemisphere is derived from the latitude's sign; [location.md](spec/modules/location.md) was corrected (it listed a time zone and a hemisphere the location never stored).
  - The remedy links of the new sheets are curated like those of Iteration 41b.
  - **Cohort outcome**: models for carrot fly (NIBIO VIPS: base 5 °C from 1 March), cabbage root fly (UW–Madison: base 6.1 °C from 1 January) and codling moth (Jones et al. 2008: base 10 °C from 1 January). Onion fly and cabbage white are pending: no readable source gave their first-adult figure with a count-from day.
- **Rewritten 2026-11-27** (replaces the degree-day stage model first proposed here): a degree-day count from a fixed calendar day predicts something a gardener can see only for pests that overwinter in one stage and emerge together in spring (carrot fly, cabbage root fly, onion fly, codling moth). The first cohort (aphids, whitefly, _Tuta absoluta_) breeds all year with overlapping generations; their published degree-day models count generations from a trap catch, mostly in greenhouses, so "egg hatch at 120 GDD after 1 January" matches nothing observable. Those pests move to the favourable-conditions model of [Iteration 84h](#iteration-84h-favourable-weather-conditions-for-diseases-and-year-round-pests). The earlier draft also had a free-text biofix that no engine could evaluate, a stage list that did not fit its own figures, a risk level per stage that no source gives, figures in °F read as °C (codling moth egg hatch "250 GDD" is 250 °F·day, about 139 °C·day), a Zod-only category check that a `PATCH` without `category` bypasses, a data migration the constitution forbids, and no output anyone could see before Iteration 84i.
- **Value delivered**: For each of their locations, a gardener sees when the first adults of each spring pest are expected this season, as a date range marked approximate, so they can put up insect netting or traps, or start inspecting, in time. Orientative, not scientific precision.
- **Definition of Done**:
  - **Emergence model on pest anomalies**: optional `emergence` block on `Anomaly`:
    - `baseTemperature` (°C) and optional `upperCutoff` (°C), with the bounds and the cut-off-above-base rule of `PlantThermal` ([Iteration 84d](#iteration-84d-optional-thermal-phenology-block-on-plant-aggregate)).
    - `countFrom`: the calendar day `{ month, day }` the source counts from (1 January, 1 February, 1 March…), given for the northern hemisphere. A southern-hemisphere location counts from six months later, and its outlook is marked approximate.
    - `thresholds`: 1–3 points of the first spring generation, in this order: `start` (first adults, required), `peak` and `end` (optional). Each is `{ point, degreeDays, approximate?, description? }`, with degree days strictly increasing.
    - `sources`: citations; a repeated citation is refused, as in Iteration 84d.
    - Only on pests: a domain rule evaluated on the anomaly that results from the request, because a `PATCH` with only `emergence` carries no category. Changing the category of an anomaly that has the block is refused unless the same request clears it. Every rejection names its field path.
    - JSON Merge Patch: omitted keys are kept, `null` removes the block, MongoDB never stores `null`. Accepted on create and update, returned by every anomaly read (single, listing, sparse fields).
    - Degree days use the daily calculation of crop thermal progress ([Iteration 84f](#iteration-84f-crop-thermal-progress--adaptive-harvest-projection): daily minimum and maximum clamped to base and cut-off, then averaged). A source that uses another method (single sine) or °F is converted, and its threshold is marked `approximate`.
    - Air temperature only. Models that need soil temperature (diapausing _Helicoverpa armigera_ pupae, the AHDB cabbage root fly forecast) or start at an observed first sighting or trap catch (Colorado potato beetle) stay out and are logged as pending. Soil temperature is stored for the last year and in the forecast, but the five-year climatology that projects months ahead holds air temperature only.
  - **Season outlook per location**: a read for one location (same access as the location read; path settled in specify) that lists every active pest with an `emergence` block. For the current season it gives the degree days accumulated since the count-from day, and each threshold either reached (with its day) or expected as a date range, projected with the machinery of Iteration 84f (16-day forecast, then the cell's five-year climatology ±1.5 °C, capped at one year). The season starts on the latest count-from day not after today, in the site's time zone. A location without coordinates gets an unavailable reason, never an error. The outlook is the outdoor one: it reads no bed environment (a greenhouse may see pests earlier; Iteration 84i works per bed), and it is not filtered by crop (Iterations 84n and 84i).
  - **Curation** (pattern of Iterations 84e and 41b): a versioned dataset under `docs/runbooks/`, keyed by anomaly slug, with one `PATCH` body per pest that holds only `emergence`. Every figure is read in the full text of its source, and base, cut-off, count-from day and thresholds come from the same model. A `no-db` contract test checks every entry against the update request schema and the domain rules, at least one source each, unique slugs and stored form. An apply script sends the entries as a maintainer with `If-Match`: dry run by default, with a per-pest report (applied, unchanged, conflict, missing, rejected). The PR carries a local dry-run report. Rollback: `emergence: null`. No migration, no direct database writes.
  - **Cohort** (decided 2026-11-27): from the catalog, carrot fly (`mosca-de-la-zanahoria`) and cabbage white (`oruga-de-la-col`, if a first-flight figure is found). Three new pest sheets are created through `POST /api/v1/anomalies` with description, symptoms, damage, affected crops, prevention, treatment, sources and, where a catalog input applies, remedy links under the Iteration 41b rules: cabbage root fly (_Delia radicum_), onion fly (_Delia antiqua_) and codling moth (_Cydia pomonella_). Leads found on 2026-11-27, not yet read in full:
    - NIBIO VIPS carrot fly model: air temperature, base 5 °C, flight from 260 °C·day.
    - WSU codling moth model without biofix, counted from 1 January: first adults at 175 °F·day.
    - UW–Madison and UC IPM cabbage maggot: base 43 °F from 1 January, first adults at 300 °F·day.
    - Michigan onion maggot study: first adults at 399 °C·day above 4.4 °C; count-from day to confirm.
    - UW–Madison imported cabbageworm: base 50 °F from 1 January; threshold to find.
- **Dependencies**: Iteration 41b, Iteration 84d, Iteration 84f, Iteration 84k.
- **Out of scope** (proposals, not scheduled): counting from a first sighting the gardener records (Colorado potato beetle, trap-based models); soil temperature models. Later generations of the season were out of scope here and moved into scope with [Iteration 84y](#iteration-84y-every-flight-of-the-season-in-pest-emergence-windows).
- **Risks**: Models calibrated in Canada, the UK, Washington or Michigan shift in a Mediterranean climate, and Canadian trials found carrot fly models that did not transfer between provinces. Mitigated by marking thresholds approximate, showing ranges and wording the outlook as "start watching", not "the pest will appear".
- **Prompt for /speckit.specify**:
  ```text
  SPRING EMERGENCE WINDOWS FOR PESTS
  WHY: Pests that overwinter in one stage emerge together in spring after a predictable heat sum; showing a gardener when the first adults are expected at their location lets them net, trap or inspect in time. Orientative, not scientific precision.
  WHAT: Optional `emergence` block on pest anomalies (base, optional cut-off, count-from calendar day, start/peak/end degree-day thresholds, sources), valid only on pests as a domain rule; a per-location season outlook reusing the crop thermal progress calculation and projection; a cited dataset for carrot fly, cabbage white and three new sheets (cabbage root fly, onion fly, codling moth), checked by a no-db contract test and applied through the maintainer API with If-Match.
  ```

## Iteration 84h: Favourable Weather Conditions for Diseases and Year-Round Pests

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [location.md](spec/modules/location.md), [weather.md](spec/modules/weather.md)

- **Status**: ✅ Delivered. Code on 2026-11-28 (branch `090-favourable-weather-conditions`); curation round on 2026-11-29 (branch `092-favourable-conditions-curation`), loaded into the local catalog and checked on one location's outlook. Dev and production take the public catalog from a dump of the local database, so no dataset or apply script is kept in the repository. Disease and pest sheets accept the `favourableConditions` block, and `GET /api/v1/locations/{id}/anomaly-outlook` adds a `favourableConditions` list with each day marked and the favourable stretches, as described in [knowledge.md](spec/modules/knowledge.md) and [location.md §3.1](spec/modules/location.md). All eleven cohort sheets hold cited conditions.
- **Divergences recorded** (they supersede the Definition of Done below where they differ):
  - Leaf wetness comes from the forecast service's leaf-wetness probability on every day, past days included (the forecast's past days), read as expected hours (daily mean × 24 / 100) against `wetLeaves: { minHours }`. The humidity and precipitation proxy is dropped: on a 22-day sample at a central Spanish site it marked 21 days wet. Every entry that needs wet leaves is marked approximate.
  - Stretches that already ended within the last 7 days are reported too (`timing`: `ended`, `underWay`, `expected`), with `firstDay`, `requirementMetOn` and `lastDay`.
  - `consecutiveDays` is an integer from 1 to 7, the past week the outlook shows.
  - A day is judged on its mean temperature, or the midpoint of its minimum and maximum when no mean is known; a criterion failed makes it not favourable, otherwise a missing measurement makes it without weather, which ends a run.
  - Without a forecast, the 16 days from today are listed without weather.
  - Cohort leads widened to six diseases (`septoriosis` and `mancha-bacteriana` added to the four above).
  - Code moves with no behaviour change: the site weather to `Agro/shared/domain/siteWeather/`, the citation rule to `Agro/shared/domain/citations/` (`degreeDaySourcesSchema` became `citationSourcesSchema`), and the outlook assembly to `Anomalies/domain/outlook/`. One category rule (`categoryScopedBlock`) serves `emergence` and `favourableConditions`.
  - `GetTemperatureOutlook` became `GetWeatherOutlook`; its days carry the mean temperature, mean humidity and leaf-wetness probability, stored days are read with `findDailyWeather`, the forecast's `recentDays` keep the same measurements, and the forecast cache key moved to `weather:forecast:v4`. `GET /weather/forecast` is unchanged.
  - **Split by species** (2026-11-29): `mancha-bacteriana` and `mosca-blanca` grouped species that respond to opposite temperatures, so they are split instead of being modelled on one species. `mancha-bacteriana` is narrowed to _Xanthomonas_ and keeps its id; `peca-bacteriana` (_Pseudomonas syringae_ pv. tomato), `mosca-blanca-de-los-invernaderos` (_Trialeurodes vaporariorum_) and `mosca-blanca-del-tabaco` (_Bemisia tabaci_) are new; `mosca-blanca` is retired once both whitefly sheets hold its remedy links. The cohort is eleven sheets.
  - **Cohort outcome** (2026-11-29): curated `mildiu` (_Phytophthora infestans_, Hutton criteria), `oidio` (cucurbit powdery mildews), `botrytis`, `septoriosis`, `peca-bacteriana`, `pulgones`, `arana-roja`, `mosca-blanca-de-los-invernaderos` and `mosca-blanca-del-tabaco`, all approximate. A second pass the same day settled `alternaria` (the FAST threshold of accumulated severity values read as days in a row) and `mancha-bacteriana` ("unas pocas horas" of humidity read as 3 wet hours), narrowed `oidio` to the range most favourable to the disease after the outlook spot check, and linked the whitefly sheets to each other in `confusedWith`. `mosca-blanca-del-tabaco` moved from the UC IPM developmental thresholds (10–32.2 °C) to the range in which the Q biotype completes its life cycle (17–35 °C, Bonato et al. 2007), the kind of figure taken for the greenhouse whitefly. Where a source gives no days in a row, the days of one cycle (a pest generation, or infection to symptoms) are taken, capped at 7. The leaf-wetness measure is described in [knowledge.md](spec/modules/knowledge.md).
  - **Grouped sheets revised** (2026-11-30): keeping `mildiu`, `oidio`, `alternaria` and `septoriosis` grouped looked only at the weather their organisms need. Those organisms attack different crops, so once plants are linked to anomalies (Iteration 84n) a grouped sheet would apply one organism's conditions to the hosts of the others. [Iteration 84p](#iteration-84p-split-grouped-disease-sheets-by-organism) narrows each of them to the organism it models and splits off the rest; `pulgones` stays grouped.

- **Rewritten 2026-11-27** (replaces the disease-only infection model first proposed here): fungal and bacterial diseases and the pests that breed all year (aphids, whitefly, _Tuta absoluta_, spider mite, thrips) both respond to the weather of the days around now, not to a seasonal heat sum, so one model serves both. The earlier draft also asked for hours of high humidity, which the stored daily records do not hold, relied on a Zod-only category check, and loaded its data with a migration the constitution forbids. Its disease figures were never checked against their sources.
- **Value delivered**: For each of their locations, a gardener sees which diseases and year-round pests have favourable weather in the last days and in the coming forecast, so they inspect or apply a preventive treatment before damage shows.
- **Definition of Done**:
  - **Favourable-conditions block**: optional `favourableConditions` on anomalies whose resulting category is `disease` or `pest` (a domain rule like Iteration 84g's), with:
    - `temperature`: the range `{ min, max }` of the daily mean, in °C.
    - optional `humidity`: the range `{ min?, max? }` of the daily mean relative humidity, in % (humid for fungi, dry for spider mite).
    - optional `wetLeaves`: set when the anomaly needs wet foliage. A stored day counts as wet with a cited empirical proxy (candidate: `relativeHumidity.mean ≥ 85 %`, `relativeHumidity.max ≥ 90 %` or `precipitationHours ≥ 4`, to be read in Sentelhas et al. or the source finally chosen). A forecast day also counts as wet when the provider's leaf wetness probability reaches a threshold settled in specify.
    - `consecutiveDays`: how many favourable days in a row are needed.
    - `approximate?` and `sources`.
    - Hourly rules from the literature (Mills, Wallin, hours of leaf wetness) are translated into these daily conditions and marked approximate.
    - Merge Patch and storage rules as in Iteration 84g.
  - **In the location outlook** of Iteration 84g: for each anomaly with the block, the favourable days over the last 7 days and the 16-day forecast, and whether a run of `consecutiveDays` is under way or expected, and from which day. No long-range projection, because the climatology holds no humidity beyond one year.
  - **Curation** (same pattern as Iteration 84g): 5–6 catalog diseases (leads: `mildiu`, `oidio`, `botrytis`, `alternaria`) and 2–3 year-round pests (`pulgones`, `mosca-blanca`, `arana-roja`). A sheet that groups several species with similar weather needs (`mildiu`, `oidio`, `alternaria`, `septoriosis`, `pulgones`) is modelled on the species most common in gardens, says which one, and is marked approximate. A sheet whose species respond to opposite weather is split by species instead (`mancha-bacteriana` and `mosca-blanca`).
- **Dependencies**: Iteration 84c, Iteration 84g.
- **Risks**: The daily wetness proxy over-predicts in dry, windy places and misses short wet spells. Mitigated by requiring the temperature range as well, marking the result approximate and wording it as "favourable conditions", not "infection".
- **Prompt for /speckit.specify**:
  ```text
  FAVOURABLE WEATHER CONDITIONS FOR DISEASES AND YEAR-ROUND PESTS
  WHY: Fungal and bacterial diseases and pests that breed all year multiply when the weather of the coming days suits them; telling a gardener when that happens at their location lets them inspect or treat preventively in time.
  WHAT: Optional `favourableConditions` block on disease and pest anomalies (daily mean temperature range, optional humidity range, optional wet-leaves requirement through a cited daily proxy, consecutive days, sources), valid as a domain rule; added to the Iteration 84g location outlook over the last 7 days and the 16-day forecast; a cited dataset for 5-6 diseases and 2-3 year-round pests, checked by a no-db contract test and applied through the maintainer API with If-Match.
  ```

## Iteration 84p: Split Grouped Disease Sheets by Organism

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ✅ Delivered (2026-11-30, branch `094-split-grouped-disease-sheets`), applied to the local catalog through the anomaly API with `If-Match` (59 requests, none refused, no `412`). No application code changed.
  - **Narrowed** (same id, slug, conditions and history): `mildiu` → "Mildiu de la patata y el tomate" (_Phytophthora infestans_; tomato, potato), `oidio` → "Oídio de las cucurbitáceas" (_Podosphaera xanthii_ and _Golovinomyces cichoracearum_, which the MAPA cucurbit guide treats together), `alternaria` → "Alternariosis del tomate y la patata" (_Alternaria solani_), `septoriosis` → "Septoriosis del tomate" (_Septoria lycopersici_). The location outlook of a local site marked the same favourable days for them before and after.
  - **Created** (all ten): `mildiu-de-la-lechuga` (_Bremia lactucae_), `mildiu-de-la-vid` (_Plasmopara viticola_), `mildiu-de-las-cucurbitaceas` (_Pseudoperonospora cubensis_), `oidiopsis` (_Leveillula taurica_), `oidio-de-la-vid` (_Erysiphe necator_), `oidio-de-la-lechuga` (_Golovinomyces cichoracearum_), `alternariosis-de-las-cruciferas` (_A. brassicae_ and _A. brassicicola_), `alternariosis-de-la-zanahoria` (_A. dauci_), `septoriosis-del-apio` (_S. apiicola_), `septoriosis-de-la-lechuga` (_S. lactucae_). Hosts are backed by the MAPA integrated pest management guides first (leafy vegetables, cucurbits, Solanaceae, potato, brassicas, wine grape), then UC IPM, NC State, Cornell, INRAE Ephytia and UMaine. The 21 remedy links and 6 resources of the grouped sheets all ended on a sheet, except one image (_Alternaria_ on beet), dropped. Copper went to the grapevine and cucurbit downy mildews (UC IPM, NC State) but not to lettuce (UC IPM: "only marginally effective"), brassicas or carrot; neem went to `oidiopsis` and `oidio-de-la-lechuga` (UC IPM Pest Notes 7406); milk stayed on `oidio` (Embrapa, zucchini and cucumber).
  - **Favourable conditions**: `mildiu-de-las-cucurbitaceas` (8–27 °C, 6 wet hours, 3 days), `oidiopsis` (18–33 °C, 7 days), `oidio-de-la-vid` (Gubler-Thomas index read on the daily mean, 21.1–29.4 °C, 3 days), `oidio-de-la-lechuga` (15.6–26.7 °C, 4 days) and `alternariosis-de-las-cruciferas` (17–24 °C, 6 wet hours, 1 day), all approximate. **Pending**: `mildiu-de-la-lechuga`, `mildiu-de-la-vid`, `alternariosis-de-la-zanahoria`, `septoriosis-del-apio` and `septoriosis-de-la-lechuga`, whose sources say the organism needs free water or high humidity without giving hours, so temperature alone would mark most of the season.
  - **Look-alikes**: `mildiu-de-las-cucurbitaceas` → `oidio`, `phytophthora`; `oidio` → `mildiu-de-las-cucurbitaceas`; `mildiu-de-la-lechuga` ↔ `oidio-de-la-lechuga`.
  - **Divergences from the Definition of Done**: escarole is not a host of `mildiu-de-la-lechuga` (no source names _Bremia lactucae_ on it) but is one of `oidio-de-la-lechuga`; the cucurbit _Golovinomyces_ keeps the name its sources use (_G. cichoracearum_, spec expected _G. orontii_); no single source names both brassica _Alternaria_ species, so their shared sheet rests on MAPA (_A. brassicae_) and Cornell (_A. brassicicola_) on the same crops and weather; only the brassicas the sources name are hosts (brécol, coliflor, col de Bruselas, repollo, col china, berza, colirrábano, grelo, romanescu, col rizada). Five new sheets stay without conditions.
  - **Follow-up (leads)**: _Bremia lactucae_ on escarole; potato and greenhouse tomato powdery mildews; rose powdery mildew; _Leveillula taurica_ on zucchini and cucumber (rare, MAPA); _Alternaria solani_ on eggplant and pepper (MAPA, for Iteration 84n); the brassicas no source names (nabo, bok choy, mizuna, komatsuna, tatsoi, choy sum, mustards, colza, rutabaga, gai lan); the downy and powdery mildews the grouped sheets never named (onion, brassicas, spinach and chard, pea and broad bean, apple, carrot); wet-hour figures for the five pending sheets; `phytophthora` (root, crown and fruit rots, not late blight) stays grouped. `mildiu` still has no `symptoms` or `damage`.
  - **Other environments**: before dev or production take the local dump, run the reference check there (plants and sheets that name `mildiu`, `oidio`, `alternaria` or `septoriosis`); none exists locally, and any found is re-pointed by Iteration 84n.
- **Value delivered**: Each disease sheet names one organism with its own hosts and its own favourable weather, so linking a crop to a sheet (Iteration 84n) never makes Iteration 84i warn about that crop with the weather model of another organism.
- **Why**: `mildiu`, `oidio`, `alternaria` and `septoriosis` group organisms that attack different crops: _Phytophthora infestans_ (tomato, potato), _Bremia lactucae_ (lettuce), _Plasmopara viticola_ (grapevine) and _Pseudoperonospora cubensis_ (cucurbits) under `mildiu`; _Leveillula taurica_ (tomato, pepper, warm and dry), _Podosphaera xanthii_ (cucurbits) and _Erysiphe necator_ (grapevine) under `oidio`; _Alternaria solani_, _A. brassicicola_ and _A. dauci_ under `alternaria`; _Septoria lycopersici_, _S. apiicola_ and _S. lactucae_ under `septoriosis`. Iteration 84h modelled each of them on one organism, which holds for the location outlook but not once the sheet is linked to every crop of the group: a lettuce would be warned with the late blight criteria of potato. Found while specifying Iteration 84n on 2026-11-30; it revises the grouped-sheet decision of Iteration 84h (see its divergences).
- **Definition of Done**:
  - Same pattern as the split of `mancha-bacteriana` and `mosca-blanca` in the Iteration 84h curation round: each grouped sheet is narrowed to the organism its favourable conditions already model, keeping its slug, id, conditions and history; a new sheet is created through the public API for each other organism that a reliable source names on a catalog crop of the Iteration 84n cohort. Organisms without such a crop stay as leads in the curation log.
  - Each new sheet inherits the remedies (with the source of each link) and images of the former grouped sheet that apply to its organism, and its `affectedCrops` text names only its hosts; the narrowed sheet's `affectedCrops` text is trimmed to match. The remedy links of Iteration 41b follow.
  - Each new sheet gets its favourable conditions from a full-text source, with the rules of the Iteration 84h curation round, or stays without them with the reason recorded.
  - `pulgones` stays grouped: the common garden aphids feed on many crops and respond to similar weather.
  - Sheet slugs and the final list of organisms are settled in specify. Applied to the local catalog through the public API with `If-Match`; dev and production take it from a dump of the local database. No dataset or apply script is kept in the repository. No application code changes.
- **Dependencies**: Iteration 41b, Iteration 84h.

## Iteration 84n: Curate Which Anomalies Affect Each Catalog Plant

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [knowledge.md](spec/modules/knowledge.md)

- **Status**: ✅ Delivered (2026-11-30, branch `093-plant-anomalies-curation`), applied to the local catalog through `PATCH /api/v1/plants/{id}` with `If-Match` in two batches (65 + 57 plants; the API process was restarted between them to start the second on a fresh rate-limit budget), none refused, no `412`; read back from Mongo, only `anomalies`, `version` and the update metadata changed. No application code changed. Write rules recorded in [plant.md §7.5](spec/modules/plant.md#75-plant--anomalies-susceptibility).
  - **Cohort**: 158 candidates (46 plants with a thermal profile, 96 by host genus of the sheets with an emergence window or favourable conditions, the onion fly and the cabbage white, and 16 edible crops added by explicit host lists). **125 members, 33 not members.** 122 members hold a curated list (905 links), each link backed by a quoted passage of an extension service, integrated pest management guide, plant protection service or peer-reviewed reference (MAPA guides first; then CAES, UC IPM, RHS, NDSU, UF/IFAS, LSU, CTAHR, the APS cucurbit downy mildew guide, EPPO host lists…), and each member read with at least one crop sheet. Each crop is linked to the sheet of the organism that attacks it (after Iteration 84p).
  - **Pending** (no list written): mastuerzo and lágrimas de la virgen (no extension or IPM crop sheet exists for them), mijo común (no source names any sheet; «millet» in the only aphid source is not defined).
  - **Owner decisions at the review gate**: the polyphagous host lists add edible crops only (the ornamentals they name are leads); then as many plants as possible with the same rules, which a second source pass turned into 13 more members (eight minor cucurbits, chayote, dill, chervil, caraway, coriander) and crop sheets for tomatillo, pepino dulce, watercress, white mustard and wasabi.
  - **Divergences from the Definition of Done**: none in the rules. «early blight», «late blight» and «bacterial spot» named without the organism on tomatillo and pepino dulce were read as the solanaceous diseases of those names (`alternaria`, `mildiu`, `mancha-bacteriana`), as recorded for the reviewer.
  - **Follow-up**: organisms and disorders without a sheet (diamondback moth, _Bactrocera_ fruit flies, broad mite, _Cercospora_ leaf spots, brassica and umbellifer powdery mildews, aster yellows…), the ornamentals named by the host lists (_Pelargonium_, _Primula_, _Cyclamen_, _Fuchsia_, poinsettia, _Mentha_…), the `affectedCrops` texts the sources contradict, and the not-members no source names (minor cucurbits, American and Asian vines, crab apples, black walnut, Andean nightshades). The catalog names _Anthriscus cerefolium_ (chervil) «estragón francés». The `PATCH` plant response returns the slug without the dot for slugs with `var.` (storage and the read view keep it): a read-view parity defect found while applying, proposed as [Iteration 90b](#iteration-90b-recompute-legacy-plant-slugs) with the purslane slug that holds _Aegilops tauschii_. The two known limits of the write rules go to [Iteration 84q](#iteration-84q-keep-plant-anomaly-links-consistent-and-list-plants-by-anomaly).
  - **Other environments**: before dev or production take the local dump, run there the reference check of Iteration 84p (plants and sheets that name a retired or narrowed slug); this round writes no other environment.
- **Value delivered**: Each common crop in the catalog lists the pests, diseases and disorders that affect it, so its sheet can show them and Iteration 84i can warn only about the crops a gardener actually grows.
- **Why**: Plants declare susceptibility in `Plant.anomalies` (anomaly slugs), but as of 2026-11-27 no active plant in the local catalog declares any.
- **Definition of Done**:
  - Each plant's `anomalies` list is curated in the local catalog through `PATCH /api/v1/plants/{id}` with `If-Match`; dev and production take it from a dump of the local database. No dataset or apply script is kept in the repository.
  - Candidates come from each anomaly's `affectedCrops` text and from one extension or integrated pest management sheet per crop. Only links that a reliable source backs are kept. The `affectedCrops` text points to candidates but does not back a link on its own.
  - A crop is linked to the sheet of the organism that attacks it (after Iteration 84p), never to a sheet modelled on another organism.
  - First cohort: the plants with a thermal profile (Iteration 84e) and the hosts of the Iteration 84g and 84h cohorts (apple, pear and walnut for codling moth; onion, leek and garlic for onion fly; brassicas for cabbage root fly and cabbage white…).
  - The current write rules of `Plant.anomalies` (whether each slug must name an active anomaly) are checked in specify and recorded in [plant.md](spec/modules/plant.md).
- **Dependencies**: Iteration 41b, Iteration 84g (its new sheets), Iteration 84h, Iteration 84p.

## Iteration 84q: Keep Plant Anomaly Links Consistent and List Plants by Anomaly

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [knowledge.md](spec/modules/knowledge.md), [api-layer.md](spec/modules/api-layer.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered (2026-11-30, branch `096-plant-anomaly-links`), from the two known limits recorded by [Iteration 84n](#iteration-84n-curate-which-anomalies-affect-each-catalog-plant). Rules recorded in [plant.md §7.5](spec/modules/plant.md#75-plant--anomalies-susceptibility).
  - **Refusal rule**: `DELETE /api/v1/anomalies/{idOrSlug}` answers `409` while at least one active plant names the anomaly, after the `404`, `412` and `428` checks, and writes nothing. The message gives how many plants and points to `GET /api/v1/plants?filter[anomaly][eq]=<slug>`; it never lists them. Soft-deleted plants do not block it and are not changed. The count goes through the `AffectedPlantsReader` port of Anomalies, implemented by the plant read repository (no import cycle).
  - **Filter**: `GET /api/v1/plants` accepts `filter[anomaly][eq|in]` (kebab-case slugs, 1 to 200 for `in`, the shared list limit), with every existing query rule; each plant is listed once.
  - **Index**: migration `20261130130000-plant-anomalies-index` adds the multikey `plants_anomalies_idx` on `anomalies` with the plant collation, used by the filter and the retirement count.
  - **Accepted limit**: a plant write that adds a slug and the retirement of that anomaly at the same instant can both pass; the plant keeps working and the filter finds it.
  - **No data correction**: the local catalog held no active plant naming a retired or unknown anomaly (908 links, 56 slugs).
- **Value delivered**: Retiring an anomaly never leaves catalog plants pointing at it, and an anomaly sheet can show the crops it affects.
- **Why**: Retiring an anomaly does not check or clean the plants that name it: the plant read keeps returning the retired slug and the next `PATCH` that resends the list is refused until it is removed. Plants cannot be filtered by anomaly, so "which crops does this pest affect" is not available through the API, although 122 plants now declare their lists.
- **Definition of Done**:
  - Retiring an anomaly that active plants name follows one rule settled in specify (refuse while named, or remove the slug from those plants with an audit), never a silent dangling link. Settled: refuse while named.
  - The plant list query accepts an anomaly slug and returns the plants that declare it, with the existing query rules and limits.
  - The link stays one-directional: the anomaly stores no list of plants.
- **Dependencies**: Iteration 84n.

## Iteration 84i: Crop Risks in the Anomaly Outlook

**Spec Module(s)**: [location.md](spec/modules/location.md), [knowledge.md](spec/modules/knowledge.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ✅ Delivered (2026-12-01, branch `097-outlook-crop-risks`). The outlook lists, under each emergence window and favourable-conditions entry, the threatened living crops, the active remedies and an `attention` level, plus `cropsWithoutAnomalyList` at the top level, as described in [location.md §3.1](spec/modules/location.md#31-anomaly-outlook-iterations-84g-84i-84y-and-84aa), which now holds the one statement of the attention rule. The rule "the outlook reads no bed or crop" is reversed and rewritten in place there. Divergences from the plan below:
  - **`dead` growth status added** (owner scope addition): crops accept the terminal status `dead`, set only by the user. It behaves like `harvested` everywhere: left out of the outlook (and, until [Iteration 84v](#iteration-84v-crops-in-the-location-layout-companion-graph-out) removed it, of the layout's companion graph), transplant refused (`409`), thermal progress unavailable with the new reason `dead` right after `harvested` ([plant-instance.md](spec/modules/plant-instance.md)). No migration.
  - **Retired garden inputs left out of `remedies`**, unlike the anomaly sheet's `include=remedies` embed, which shows them as their plain slug.
  - **Crop item**: the field is `plantInstanceId` and the item carries `warnings` (`greenhouse`), five fields instead of the four listed below.
  - **Plant data**: one projected read of the plant's stored slug and anomaly list, whatever its status, through the PlantInstances port `PlantAnomalyListReader`; a crop of a plant retired from the catalog is still matched.
  - **Living crop**: one aggregate method, `PlantInstance.isLiving()` (active and not `harvested`/`dead`), now shared by the layout and the outlook.
- **Updated 2026-12-01** (owner decisions, they supersede the earlier draft): the front end must build this once, so the whole read contract is settled here in its final shape before any code. The treatment reminders of the earlier draft move to [Iteration 84r](#iteration-84r-proposal-weather-driven-treatment-reminders), which depends on the Reminders Engine and does not touch this shape. The risk inputs are the spring emergence windows of [Iteration 84g](#iteration-84g-spring-emergence-windows-for-pests) and the favourable conditions of [Iteration 84h](#iteration-84h-favourable-weather-conditions-for-diseases-and-year-round-pests), narrowed to the living crops through `Plant.anomalies` ([Iteration 84n](#iteration-84n-curate-which-anomalies-affect-each-catalog-plant)). As of 2026-12-01 the front end has synced `AnomalyOutlook` but renders no outlook, so an additive change costs it nothing.
- **Value delivered**: For each of their locations, a gardener sees which of their own crops each pest or disease threatens, how urgent it is and what to apply, in the same outlook that shows the whole area.
- **Definition of Done**:
  - **Same resource**: `GET /api/v1/locations/{id}/anomaly-outlook` keeps every current field and adds the crop risk; no new endpoint. This reverses the rule of [location.md §3.1](spec/modules/location.md) that the outlook reads no bed or crop, which is rewritten in place.
  - **Affected crops**: each emergence window and each favourable-conditions entry adds `affectedCrops: [{ plantInstanceId, bedId, plantId, plantSlug }]`, the living crops of the location's beds whose plant names that anomaly; empty when it affects none of them. Every catalog entry stays listed, so one model serves both the area view and the "my crops" view (the front end filters on `bedId`).
  - **Living crops only**: crops harvested or deleted, and crops in soft-deleted beds, are left out. Crops in `indoor` beds are left out; crops in `greenhouse` beds are listed with the `greenhouse` warning, with the same codes as crop thermal progress.
  - **Coverage**: the outlook adds `cropsWithoutAnomalyList` (same item shape) once, for living crops whose plant declares no anomaly list, so "no known risk" is never mistaken for "not curated".
  - **Remedies**: each entry adds `remedies: [{ slug, name, purposes }]` from the anomaly's `remedies` ([Iteration 41](#iteration-41-map-therapeutic-links-in-anomaly-documents)), links whose `purposes` include `preventive` first; the detail stays on the garden input sheet.
  - **Attention**: each entry adds `attention: 'now' | 'soon' | 'watch' | 'none'`, computed by the backend from the window or the favourable stretches with one documented rule (direction: `now` a stretch under way or a window whose first threshold is reached; `soon` expected within the forecast days; `watch` expected later; `none` otherwise; exact thresholds settled in specify). No `low…critical` scale. The front end only sorts and colours by it, and Iteration 84r reuses the same rule.
  - **Forward compatibility**: the contract states that clients treat an unknown enum value (`attention`, reasons, warnings) as unavailable, so a new code is never a breaking change.
  - One weather read per outlook, as today; no `ETag`.
- **Dependencies**: Iteration 41, Iteration 84f, Iteration 84g, Iteration 84h, Iteration 84n, Iteration 84q.
- **Risks**: Alert fatigue; mitigated by the single `attention` rule. Only the 122 curated plants declare anomalies; `cropsWithoutAnomalyList` makes the gap visible instead of hiding it.
- **Prompt for /speckit.specify**:
  ```text
  CROP RISKS IN THE ANOMALY OUTLOOK
  WHY: Gardeners struggle to connect the weather with the vulnerabilities of the crops they actually grow, and the front end must build this view once, without later contract changes.
  WHAT: Extend GET /api/v1/locations/{id}/anomaly-outlook additively: each emergence window and favourable-conditions entry gains affectedCrops (living crops whose plant names the anomaly; indoor beds excluded, greenhouse warned), remedies (slug, name, purposes; preventive first) and a backend-computed attention (now, soon, watch, none) with one documented rule; the outlook gains cropsWithoutAnomalyList; unknown enum values are documented as unavailable for clients.
  ```

## Iteration 84r (Proposal): Weather-Driven Treatment Reminders

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [location.md](spec/modules/location.md)

- **Status**: ⬜ Pending (proposal of 2026-12-01, with a fixed place in the order since 2026-12-28), split from [Iteration 84i](#iteration-84i-crop-risks-in-the-anomaly-outlook) because it needs the Reminders Engine of Phase 14, which was not built then. Of its dependencies, only Iteration 86 is left.
- **Value delivered**: A gardener gets a preventive treatment reminder on their calendar when the weather puts one of their crops at risk, and it goes away by itself when the risk passes.
- **Definition of Done**:
  - Reminders are their own resource ([Iteration 79](#iteration-79-implement-stateful-reminder-aggregate-and-crud)); a treatment reminder refers to the risk by `anomalySlug` and its scope (`plantInstanceId` or `bedId`) and never changes the outlook shape of Iteration 84i. The reminder shape is the one fixed by the Iteration 79 amendment ([reminders.md §3.7](spec/modules/reminders.md#37-final-shape-origin-anomaly-cause-deferral-and-system-resolution)): `origin: 'system'`, `anomalySlug` and `cause: { kind: 'anomalyRisk', outlookEntry }`, where `outlookEntry` says whether an emergence window or a favourable-conditions entry raised it.
  - An outlook entry whose `attention` reaches `now` (or `soon`, settled in specify) for a crop schedules a preventive treatment `Reminder` (`type: 'treatment'`, scope `instance` or `bed`), whose notes take the entry's `remedies`. Not from `GardenInput.targets`, which is free text holding display names, not anomaly slugs. No reminder is created while a pending treatment reminder for the same anomaly and crop or bed exists, whoever made it (the `filter[anomaly]` lookup).
  - When the attention drops before the scheduled day, the pending reminder is dismissed with `resolutionCode: 'riskSubsided'`; logging a `recovery` dismisses the pending treatment reminders of the bed or crop that the entry names with `anomalyRecovered` (delivered in Iteration 80). Only pending reminders are touched; how a reminder the user reopened or dismissed is kept from being recreated or dismissed again is settled in specify.
- **Dependencies**: Iteration 84i, Iteration 79, Iteration 80, Iteration 86. The attention levels and their rule are stated once in [location.md §3.1](spec/modules/location.md#31-anomaly-outlook-iterations-84g-84i-84y-and-84aa); this iteration reuses them and `ListLocationLivingCrops` without changing the outlook shape.
- **Risks**: Alert fatigue; mitigated by scheduling reminders only for the top `attention` levels, with the same rule as the outlook.
- **Prompt for /speckit.specify**:
  ```text
  WEATHER-DRIVEN TREATMENT REMINDERS
  WHY: Seeing a risk in the outlook is not enough if the gardener does not open it; the preventive treatment window is narrow.
  WHAT: When an anomaly outlook entry reaches the top attention level for a living crop, schedule a preventive treatment Reminder that names the anomaly and its preventive remedies, dismiss it with riskSubsided when the attention drops, and cancel it on a recovery event.
  ```

## Iteration 84s: Anomaly Alert Summary Across Locations

**Spec Module(s)**: [location.md](spec/modules/location.md)

- **Status**: ✅ Delivered (2026-12-03, branch `099-anomaly-alert-summary`). `GET /api/v1/anomaly-alerts` answers, for each active location of the user, the distinct anomalies threatening a living crop `now` and `soon`, plus the totals, as described in [location.md §3.2](spec/modules/location.md#32-anomaly-alert-summary-iteration-84s). Asked by the front end while planning its weather → risk → action → follow-up roadmap: the in-app badge would otherwise need one outlook request per location at start-up. Notes and divergences:
  - **Divergence (order)**: the spec assumed the summary would follow the default order of `GET /api/v1/locations`, but that listing has no default order. The summary orders by name (collation `es`, strength 1), then by id, and the contract says so; `LocationRepository.findByUserId` now returns that order.
  - **Same computation**: the counts reduce the very outlook assessment of each location, and a use-case test pins them to `GET /api/v1/locations/{id}/anomaly-outlook` for a mixed fixture.
  - **Weather per cell**: the Agro weather reader now groups sites by weather cell, one weather outlook per cell ([weather.md §8](spec/modules/weather.md)); crop thermal progress benefits too.
  - **Contract**: the outlook's unavailable reason has its own schema, `AnomalyOutlookUnavailableReason`, shared with the summary; the outlook's wire shape is unchanged.
  - **Proposal (not scheduled)**: replace the `createError.internal` thrown from the application layer by `requireSiteWeather` and by `plantPersistenceMapper` with a domain exception for broken internal invariants, as the constitution asks.
- **Value delivered**: A gardener sees at a glance, in one request, whether any of their locations has a pest or disease risk that hits their crops now or soon, and where.
- **Definition of Done**:
  - **One read for the badge**: one user-scoped request returns, for each of the user's locations that is not deleted, how many distinct anomalies have `attention` `now` and how many `soon` among their outlook entries (emergence windows plus favourable-conditions entries) with at least one entry in `affectedCrops`, each anomaly counted once at its most urgent level, plus the totals. The path and whether locations with nothing to report are listed are settled in specify.
  - **Same rule, no new computation**: the counts come from the same outlook computation as `GET /api/v1/locations/{id}/anomaly-outlook` ([location.md §3.1](spec/modules/location.md#31-anomaly-outlook-iterations-84g-84i-84y-and-84aa)): the same living crops, indoor exclusion, greenhouse inclusion and `attention` rule, so the summary and each outlook never disagree. The detail stays in the per-location outlook.
  - **Locations without an outlook**: a location without coordinates is reported as unavailable with the outlook's reason, never as "no risk"; the same forward-compatibility rule applies (an unknown reason is unavailable).
  - **Weather reads**: locations sharing a weather cell read it once per request, reusing the weather cache and the in-flight deduplication of [Iteration 84](#iteration-84-implement-promise-deduplication-for-weather-fetching). How a cold cell or a provider failure on one location affects the response (wait, or report that location as unavailable) is settled in specify.
- **Dependencies**: Iteration 84i.
- **Risks**: Response time grows with the number of distinct weather cells of a user; mitigated by the shared cache and coalescing, and measured in specify. Alert fatigue stays bounded by the single `attention` rule.
- **Prompt for /speckit.specify**:
  ```text
  ANOMALY ALERT SUMMARY ACROSS LOCATIONS
  WHY: The front end shows an in-app badge when a pest or disease risk hits the user's crops now or soon; today that needs one slow anomaly-outlook request per location at start-up.
  WHAT: One user-scoped read that returns, per non-deleted location of the user, the number of outlook entries with attention now and soon that affect at least one living crop, plus totals, computed with exactly the same rules as GET /api/v1/locations/{id}/anomaly-outlook; locations without coordinates are reported as unavailable with the outlook's reason, never as no risk; locations sharing a weather cell read it once. No change to existing contracts.
  ```

## Iteration 84t: Crop Batch Contract for the Plan Editor

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [spatial.md](spec/modules/spatial.md)

- **Status**: ✅ Delivered (2026-12-03, branch `099-anomaly-alert-summary`). Asked by the front end, which saves a drafted plan (growth status changes and moves) through `POST` and `PATCH /api/v1/plant-instances/batch`. No rule changed; the contract now states what the server already did, a batch `409` names its cause, and the batch limit grew.
  - **Stable cause of a batch `409`**: `SpatialConflictError.errors` documents `conflictType` (`bounds` | `internal` | `existing` | `concurrentModification`), `itemIndex` and the keys that go with each cause ([spatial.md §5.1](spec/modules/spatial.md)). The bed version conflict and the transaction write conflict now carry `conflictType: 'concurrentModification'`, the first with `bedId`; both stay `409`, and an outdated item version stays `412`.
  - **Terminal crops, written down**: a harvested or dead crop can be placed, moved within its bed and set back to a living status, and keeps occupying its space until removed; only a transplant refuses it ([plant-instance.md §5.1](spec/modules/plant-instance.md)). No batch `409` comes from a terminal status.
  - **One bed per batch update and removal**: crops of several beds are refused with `400` by `PATCH` and `DELETE`, as the code always did; the contract says so.
  - **Front-end notice owed**: when terminal crops stop occupying space (the pending time-aware liberation of [spatial.md §5.5](spec/modules/spatial.md)), the descriptions of `CropGrowthStatus` and of the crop batches change, and the front end is told before it ships.
  - **Batch limit 100 → 1000** for batch placement, update, removal and transplant. A single staggered row of 5 cm crops along a 6 m bed already needs about 240 items, and the front end saves a whole drafted plan at once. A typical 1000-item body stays well under the 1 MB JSON body limit, but one with long `notes` on every item can pass it: such a body now answers `413` (`PayloadTooLargeError`) instead of a `500`.
  - **Proposals (not scheduled)**: a harvest log separate from the growth status (day and quantity, several per crop), and recording the day a crop became harvested or dead. Until then the front end reads `harvested` as the final harvest.
- **Value delivered**: The plan editor tells the gardener which crop could not be saved and why, without parsing messages, and saves a full bed in one request.

## Iteration 84u: Batch Catalogue Reads for the Location Layout

**Spec Module(s)**: [plant-relation.md](spec/modules/plant-relation.md), [plant.md](spec/modules/plant.md), [query.md](spec/modules/query.md)

- **Status**: ✅ Delivered (2026-12-05, branch `101-batch-catalogue-reads`). Asked by the front end, which paints a location layout and needed about 60 requests for 10 beds and 25 distinct plants (one plant read and one relation read per plant). It now needs at most 5: 1 crop list (`filter[bedId][in]`), 1 plant listing (`filter[id][in]`) and the relation pages (2 with today's catalogue, fetchable in parallel).
  - **Relations of several plants in one read**: `GET /api/v1/plant-relations?filter[appliesToPlantId][in]=…` (1–100 ids) answers, in one paginated query, the union of the relations that apply to any requested plant through the plant, genus, family and broadcast tiers, each relation once, with `totalItems` counting the union; the plants are resolved with one catalogue read. Items carry `appliesVia`/`role` only with `eq` ([plant-relation.md §8bis](spec/modules/plant-relation.md)).
  - **Bug fixed**: `filter[appliesToPlantId][in]` passed validation but was ignored, so it silently returned the whole relation catalogue.
  - **Plants by id** (delivers [Iteration 88](#iteration-88-expose-filter-by-id-in-plant-catalog-query)): `GET /api/v1/plants?filter[id][eq|in]=…` (1–100 ids) returns the visible plants among them, combinable with every filter, `fields[plants]` and `include=family`, and intersected with `filter[bookmarked]`; the public read is cached under a normalized id list ([plant.md §10.4](spec/modules/plant.md)).
  - **100-id cap**: the two batch id filters accept at most 100 entries, the only exception to the shared 200-entry list cap, to keep the query string near 4 KB ([query.md §3.2](spec/modules/query.md)).
  - **Stable pages**: both listings end every order with `id asc`, and the plant listing without `sort` is ordered by id, so pages fetched in parallel never repeat or skip an item ([plant.md §10.5](spec/modules/plant.md)).
  - **Latency** (local catalogue, 1 889 active plants and 134 relations, `explain` executionStats, 2026-12-05): taxonomy read of 100 plants under 1 ms (`_id` seek, 100 documents); plant listing of 100 ids under 1 ms; whole active catalogue sorted by name and id 7 ms (collection scan and in-memory sort of 1 889 documents); relations of 100 plants 2 ms (110 relations examined and matched). All far inside the 100 ms read budget, so no index was added. **Revisit trigger**: a compound `{ 'identity.name.primary': 1, _id: 1 }` index (collation `es`/2) once the sorted listing nears the budget (tens of thousands of plants).
- **Value delivered**: The location layout paints with a fixed, small number of requests whatever the number of plants, and its pages can be fetched at once. The crops stayed the one read that grows with the garden (1 request per 100 crops) until [Iteration 84v](#iteration-84v-crops-in-the-location-layout-companion-graph-out) put them in the layout itself.

## Iteration 84v: Crops in the Location Layout, Companion Graph Out

**Spec Module(s)**: [location.md](spec/modules/location.md), [spatial.md](spec/modules/spatial.md), [plant-relation.md](spec/modules/plant-relation.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-06, branch `102-layout-crops-no-companion-graph`). Asked by the front end: painting a location with 3 placed beds and 1 020 crops took 12 requests (the layout plus one crop page per 100 crops), and the layout alone took about 0.56 s locally (median of 20 reads), most of it spent on a companion graph the front end never used. It now takes 1 request.
  - **Crops in the layout**: every placed bed carries `crops`, its active crops in any growth status (seedbeds included), earliest sown first with the crop id breaking ties, each with only `id`, `plantId`, `position` (when set), `growthStatus` and `version` (`LayoutCrop`, `additionalProperties: false`; extended on purpose with `enteredAt` by [Iteration 84x](#iteration-84x-the-day-each-crop-entered-its-bed-in-the-location-layout)). Unplaced beds carry no crops. One projected query reads them for all placed beds (`PlantInstanceRepository.findActiveOutlinesByBedIds`), served by the existing indexes: 5 ms for 1 020 crops (`explain`), no new index.
  - **Companion graph removed (breaking, accepted by its only consumer)**: `companionGraph` is gone from `LocationLayoutResponse`, with `CompanionGraphEdge`, `CrossBedCompanionService`, `SpatialProjectionService`, `ProjectedPlant` and `PlantRelationRepository.findForPlantBatch`. The layout no longer reads plants or relations. This reverses the companion graph of Feature 052 ([spatial.md §4.4](spec/modules/spatial.md), kept as history) and the notes of Iteration 74 and of the `dead` status about which crops the graph left out (updated in place). The front end evaluates companion links on its own unsaved planting draft, from the relations catalogue (`GET /api/v1/plant-relations`, [Iteration 84u](#iteration-84u-batch-catalogue-reads-for-the-location-layout)); placement checks (`CompanionEvaluationService`) are unchanged.
  - **Layout tag**: `ETag` `"<locationVersion>-<digest>"`, where the digest is 48 bits of a SHA-256 over the id and version of every bed of the location (placed or not) and the id, bed and version of every listed crop; `"<locationVersion>"` when the location has no beds. `If-None-Match` answers `304` only when nothing shown changed; a change to a crop of an unplaced bed does not move the tag (that crop is not shown). The tag stays a valid `If-Match` for `PATCH /api/v1/locations/{id}/beds-layout`, which reads its leading version.
  - **Latency after**: target ≤ 100 ms for the same location (three queries: location, beds, crop outlines); recorded with the measurement of the feature's quickstart.
  - **Proposal (not scheduled)**: a PATCH clarification of the constitution's strong `ETag` rule allowing a composite read to extend its version tag with a digest of the versions it embeds.
- **Value delivered**: The front end paints a whole location, beds and crops, with one request that fits the read budget, and revalidates it safely.
- **Front-end request budget for the view**: 1 layout read, plus the plant listing (`filter[id][in]`) and the relation pages of Iteration 84u for the plants it shows.

## Iteration 84w: Crop Removal With a Reason and Ended-Crop History

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [spatial.md](spec/modules/spatial.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-06, branch `103-crop-removal-history`). Asked by the front end, which could not show what grew in a bed in earlier seasons nor tell an end of cycle from a crop placed by mistake, and needed two requests (set `harvested`, then remove) to end a cycle.
  - **Removal with a reason (breaking, coordinated with the only client)**: `DELETE /api/v1/plant-instances/{id}` takes the query parameters `reason` (required: `harvested`, `dead` or `mistake`) and `endedAt` (calendar day, only with `harvested`/`dead`, default the current UTC day); each item of `DELETE /api/v1/plant-instances/batch` takes `reason` and `endedAt`. A removal without a reason answers `400`. `harvested` and `dead` become the crop's final `growthStatus` in the same atomic write; `mistake` records no end day and never counts for rotation. The end day may not precede the day the crop entered its bed nor be a day not yet started anywhere on Earth (UTC + 14 h). Any invalid batch item refuses the whole batch naming it (`items.<i>.reason`, `items.<i>.endedAt`). Transactions, bed version, `409`/`412` unchanged. Two optional stored fields, `endReason` and `endedAt`, never `null`; no data migration (crops removed earlier stay without a reason).
  - **Ended-crop history**: `GET /api/v1/plant-instances/history` lists the ended stays of crops in the caller's beds — removed crops and stays left by a transplant — with family, genus and spacing read from the catalogue at request time (one catalogue read per page, retired plants included), `filter[bedId]` required, `filter[occupiedOn]` (overlap, bounds included), `filter[endReason]` (mistakes only when named) and `sort[endedAt]`, up to 500 per page (the only listing above the canonical 100, asked by the front end, which reads the whole 36-month rotation window of every bed of a location: the history pages in memory after reading every candidate crop, so one large page costs the same read as one small one). Every stay of a crop removed by mistake says `mistake`. No `ETag`. See [plant-instance.md §5.4](spec/modules/plant-instance.md).
  - **Index**: migration `20261206120000-plant-instances-transplant-source-index` adds the partial index `plant_instances_user_transplant_source_idx` on `{ userId, transplants.fromBedId }` (only crops with a transplant history); the removed-crop branch uses `plant_instances_user_bed_idx`. Migration `20261206130000-plant-instances-drop-bed-active-index` drops `plant_instances_bed_active_idx`, which held the same keys as `plant_instances_user_bed_idx` with `bedId` first: every crop query matches both `userId` and `bedId`, and ascending bed reads walk `plant_instances_user_bed_idx` backwards, so the duplicate only made the planner's pick between them vary from run to run.
  - **Answers to the front end**: a removed crop cannot come back in this round (the restore workflow of [spatial.md §5.5](spec/modules/spatial.md) stays a target; a wrong removal is placed again as a new crop); ended crops are kept for good; the history follows transplants.
  - **Documented model sharpened**: [plant-instance.md §5.4](spec/modules/plant-instance.md) and [spatial.md §5.3, §5.5](spec/modules/spatial.md) no longer read a removal as "soft-deleted by mistake": the reason says which it is, an ended cycle counts for rotation until its end day and a mistake never counts. Time-aware liberation of terminal crops that are not removed stays pending.
  - **Latency** (local test database, 2026-12-06): history page of 100 on a bed with 5 000 ended crops, median 112 ms (max 120 ms) against a 100 ms target; the crop query itself takes 9 ms (`SUBPLAN` → `OR`, one `IXSCAN` per branch on `plant_instances_user_bed_idx` and `plant_instances_user_transplant_source_idx`, no `COLLSCAN`), the rest is hydrating and sorting every ended crop of the bed in memory. A 1 000-item batch removal with reasons takes about 0.73 s (median of 3), one `updateWithDiff` per crop inside one transaction, a write path this round did not change. **Revisit triggers**: push `filter[occupiedOn][gte]` into the query (a stored last day) or project fewer fields once a real bed nears the history budget; write a batch removal with one `bulkWrite` if the plan editor's removals feel slow.
  - **Observation (no proposal opened)**: the batch removal is a `DELETE` with a JSON body, which RFC 9110 leaves without defined semantics; it is delivered behaviour and stays.
  - **Out of scope**: the per-zone or per-family rotation aggregate offered by the front end ([Iteration 77](#iteration-77-compute-36-month-family-occupancy-via-db-aggregation)), repeated harvests with day and quantity, undo.
- **Value delivered**: The front end ends a cycle in one request saying why, and reads the whole rotation window of a location's beds in one request (up to 500 stays), enough to warn about rotation.

## Iteration 84x: The Day Each Crop Entered Its Bed in the Location Layout

**Spec Module(s)**: [location.md](spec/modules/location.md), [plant-instance.md](spec/modules/plant-instance.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-06, branch `104-layout-crop-entered-bed`). Asked by the front end: the removal dialog's end-day picker could offer a day earlier than the crop entered its bed, the save then failed with a generic error, and the layout gave no way to know the bound without reading each crop.
  - **New field**: every crop listed in `GET /api/v1/locations/{id}/layout` carries the required `enteredAt` (`LayoutCrop.enteredAt`, calendar day): its latest transplant day, else a bought seedling's planting day, else `sownAt`. Always present, older crops included; it may be later than today when the sowing day is planned ahead. It is the earliest end day a `harvested` or `dead` removal accepts, and the `enteredAt` the crop history reports for that stay once it ends.
  - **One rule**: the precedence is a pure domain function, `bedEntryDayOf`, in the PlantInstances domain. The crop aggregate's end-day check and transplant check delegate to it, and the layout derives `enteredAt` with it from the days its crop query already reads, so the client bound and the server check cannot disagree.
  - **Read cost**: the same single crop query now also projects `sownAt`, `boughtSeedling.plantedAt` and `transplantedAt`; no migration, no new index. `explain` (executionStats) on the benchmark location (3 placed beds, 1 020 crops): `IXSCAN` on `plant_instances_user_sown_idx` → `FETCH` → `PROJECTION_DEFAULT`, 1 020 keys and documents examined, 4 ms, no `COLLSCAN`. The end-to-end median of 20 layout reads (target ≤ 100 ms) was not measured in this round: the local API was not running.
  - **Layout tag**: unchanged formula. Every write that moves `enteredAt` (sowing-day correction, bought-seedling planting day, transplant) bumps the crop version the digest already covers, so the existing revalidation examples (a crop version bump moves the tag) cover it; no examples were added that only re-bump the version by hand.
- **Value delivered**: The front end bounds the end-day picker of the removal dialog with the same day the server enforces, from the layout it already reads.

## Iteration 84y: Every Flight of the Season in Pest Emergence Windows

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [location.md](spec/modules/location.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-12-06, branch `105-pest-season-flights`). Reverses two decisions of [Iteration 84g](#iteration-84g-spring-emergence-windows-for-pests) and [Iteration 84i](#iteration-84i-crop-risks-in-the-anomaly-outlook): "later generations of the season" moves into scope, and the attention row "first adults reached, no end in the model: `now` for 7 days, then `watch`" is replaced.
- **Divergences from the plan**:
  - **Stored last flight without an end**: the two curated models kept without an `end` (codling moth, cabbage root fly) become single flights that are `underway` from their start day to start + 6 and `over` from start + 7. The old rule kept `now` through start + 7, one day longer. They give `none` in winter, and any write to their `emergence` is refused at `emergence.flights.0.thresholds` until [Iteration 84z](#iteration-84z-curate-every-flight-of-each-pest-labelled-approximate) gives them an end; their other fields stay editable.
  - **Migration**: `20261206140000-anomalies-emergence-flights` moves `thresholds` into one flight and also increments `version` with the system user in the metadata, so a client holding the old `ETag` gets the new shape. Its `down` refuses, before any write and naming the slugs, while a model holds more than one flight.
  - **No season summary** on the window: the front end reads each flight's `state`.
- **Problem observed** (front end, 6 December): the outlook showed codling moth and cabbage root fly as "Vigilar", with first adults "reached 265 days ago". Carrot fly showed "Nada por ahora" with every threshold months in the past. The model only knows the first spring flight. A window without an `end` stays at `watch` for the rest of the year. A window with an `end` falls to `none` and never warns about the second flight (carrot fly in August–September, codling moth and cabbage root fly in summer).
- **Value delivered**: For each pest at their location, a gardener sees every flight of the season (first, second, third…), with the one under way or coming next. In winter the season shows as over instead of "watch" or "nothing for now".
- **Definition of Done**:
  - **Model**: `emergence.flights` replaces `emergence.thresholds`. It holds 1–5 flights in season order. Each flight is `{ thresholds }` with today's threshold rules: `start` required, then optional `peak` and `end`, degree days strictly increasing. All thresholds are counted from the model's single `countFrom` day with its base and cut-off. Each flight starts later than the previous one; flights may overlap. The last flight must have an `end`, so a season always closes. Every rejection names its field path, as today.
  - **Stored shape**: one migration moves each stored `thresholds` list into `flights[0].thresholds`. `down` reverses it only for models with one flight and refuses otherwise. MongoDB never stores `null`.
  - **Outlook**: each emergence window replaces `thresholds` with `flights`. Each flight is `{ generation, state: 'expected' | 'underway' | 'over', thresholds }`, and its thresholds are reached or expected exactly as today. A flight is under way from its `start` until its `end` is reached, or until the next flight's `start` when it has no `end`. Whether the window also gives a season summary for the front end is settled in specify.
  - **Attention** (one rule, rewritten in place in [location.md §3.1](spec/modules/location.md#31-anomaly-outlook-iterations-84g-84i-84y-and-84aa)):
    - `now` while any flight is under way.
    - Otherwise, the `start` of the next expected flight uses today's projection rule: `soon` on a forecast day, `watch` within a typical range or without a date, `none` if not reached within a year.
    - `none` once every flight is over.
    - [Iteration 84s](#iteration-84s-anomaly-alert-summary-across-locations) reuses the rule unchanged.
  - **Contract**: breaking for the `emergence` block of anomaly writes and reads, and for `emergenceWindows` in the outlook. It is coordinated with the only client (the front end), which is told before it ships.
- **Dependencies**: Iteration 84g, Iteration 84i.
- **Out of scope**: the figures themselves ([Iteration 84z](#iteration-84z-curate-every-flight-of-each-pest-labelled-approximate)); counting from a first sighting or a trap catch; soil temperature models.
- **Prompt for /speckit.specify**:
  ```text
  EVERY FLIGHT OF THE SEASON IN PEST EMERGENCE WINDOWS
  WHY: The anomaly outlook only models the first spring flight of each pest, so in December it still tells gardeners to watch for codling moth and cabbage root fly ("reached 265 days ago"), and it never warns about the second and third flights of the summer.
  WHAT: Replace emergence.thresholds with emergence.flights (1–5 flights in season order, each with start/peak/end thresholds counted from the same day, the last flight requiring an end); migrate the stored models; give each outlook window its flights with generation and state (expected, underway, over); compute attention from the flight under way or the next expected one, and none once the season is over; breaking contract change coordinated with the front end.
  ```

## Iteration 84z: Curate Every Flight of Each Pest, Labelled Approximate

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ✅ Delivered (2026-12-06, branch `106-curate-pest-flights`): seven pest models applied to the local catalog, and in dev since the dump of 2026-12-08. In production, checked on 2026-12-26: its sheets, plants and garden inputs are equal to the local catalog, and no link is broken.
- **Curation rules relaxed** (owner, 6 December: the app is orientative, and an incomplete model must not show wrong output). The curation of Iteration 84g required every figure to come from one model read in its full text. That left codling moth and cabbage root fly without an end of flight. Following the split already used for plant thermal data ([Iteration 84e](#iteration-84e-curate-baseline-thermal-requirements-for-catalog-plants)):
  - **Accepted, labelled `approximate` with the reason in the threshold `description`**:
    - Extension services and official plant-health bulletins, such as MAPA or regional services. Spanish sources are preferred.
    - °F·day figures converted to °C·day.
    - A count "from ground thaw" read as 1 January.
    - The flights of one pest taken from different sources that share its base temperature.
    - An `end` estimated from a stated duration or from the next flight's start.
  - **Kept, because they stop a figure from being wrong**:
    - One base temperature per model.
    - A figure computed with another daily method (for example maximum − base) is never mixed with averaged figures. Either the whole model comes from that source with the difference stated, or the figure is converted.
    - No figure without a citation.
    - No fabricated figure.
- **Cohort** (widened by the owner on 2026-12-06 so that every pest of the catalog is placed in one go): every active pest with discrete, separated flights that a degree-day model can time, each with every flight of the season:
  - Already modelled, to complete: codling moth (`carpocapsa`), cabbage root fly (`mosca-de-la-col`), carrot fly (`mosca-de-la-zanahoria`).
  - New: onion fly (`mosca-de-la-cebolla`), cabbage whites (`oruga-de-la-col`), Colorado potato beetle (`escarabajo-de-la-patata`), flea beetles (`pulguilla-de-las-cruciferas`) and cotton bollworm as the reference species of `orugas-defoliadoras`.
  - A pest whose figures do not turn up under the relaxed rules moves to Iteration 84aa with the reason stated here; it is never left half-modelled.
  - Moved to Iteration 84aa (2026-12-06): cabbage whites (`oruga-de-la-col`). No source gives the degree days of the spring flight; the only model found (fruitweb, beta 2025, base 9.4 °C) starts on 1 April or on the first catch and gives only the generation length.
- **Placement of the other pests** (2026-12-06):
  - Iteration 84aa (risk season): pests with overlapping, continuous generations, where the last flight never closes the season, or driven by humidity rather than heat: aphids, spider mites, both whiteflies, thrips, leaf miners, tomato leaf miner (`tuta-absoluta`), Mediterranean fruit fly, olive fruit fly, green leafhoppers, geranium bronze, rosemary beetle, scale insects, shield bugs, fungus gnats, snails and slugs.
  - No weather model: birds, ants, nematodes, mole crickets, wireworms and storage weevils (`gorgojos`). Their sheets keep prevention and treatment only.
- **Application**: through the maintainer API on the local catalog with `If-Match`, then dumped to dev and production. No dataset or script is kept in the repository.
- **Flight length cap** (owner, 2026-12-06): a flight is `over` at the latest 70 days after its start, the longest adult flight in the sources (codling moth's first, mid-April to late June). Without it, a flight whose end or next start is never reached in a cool season stays `underway`, and the outlook says `now`, into winter.
- **Projection cut at the season end** (found while checking the outlook on 2026-12-06): a threshold not reached this season was projected with the next year's typical temperatures, so in December the bollworm's fourth flight showed `watch` for February. A pest window's projection now stops on the season's last day, and such a threshold is `notReachedWithinYear`.
- **Derived figures**, each explained in its threshold `description`: the end of the last flight is its start plus the source's generation time (the start of a further generation the source does not count); a start given only through a peak or a generation length is derived from it.
- **Leads** (6 December, not yet read in full):
  - Cabbage root fly, UW–Madison: flights at 300, 1476 and 2652 °F·day above 43 °F, about 167, 820 and 1473 °C·day.
  - Cabbage root fly, UC IPM Model 3: peak of the first flight at 314–398 °C·day.
  - Codling moth, MAPA: end of the first generation about 600 °D, third flight from 1 200 °D above 10 °C, computed as maximum − 10 °C.
  - Carrot fly: second generation in August–September in UK sources.
- **Dependencies**: Iteration 84y.

## Iteration 84aa: Rework Favourable Conditions Into Risk Season and Infection Events

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [location.md](spec/modules/location.md), [weather.md](spec/modules/weather.md), [reminders.md](spec/modules/reminders.md)

- **Status**: ✅ Delivered (2026-12-07, branch `107-pest-risk-season`), in dev since the dump of 2026-12-08. In production, checked on 2026-12-26: its sheets, plants and garden inputs are equal to the local catalog, and no link is broken. The owner chose the two-level model below on 2026-12-06.
- **Audit** (2026-12-06): the outlook rule was replayed on every day from 1 January to 30 November 2026. The weather was the archived daily weather of the owner's garden cell (Galicia, 43.6° N), standing in for a perfect forecast. The rule is a run of `consecutiveDays` days whose mean temperature, and humidity when the sheet sets it, fall in range, looked for in the 7 past days and the 16 forecast days.
  - Spider mites were at `now` on 62 % of days, from April to November.
  - Powdery mildews were at `now` on 40 %, every day from June to September.
  - Whiteflies were at `now` on 33–38 %, from May to September.
  - Aphids were at `now` only in July and August (18 %), missing their spring peak.
  - Without the leaf-wetness criterion, downy mildew would be at `now` on 81 % of days and cucurbit downy mildew on 93 %, so leaf wetness does all the discriminating. It is the provider's mean probability × 24 h, and it is not archived, so it cannot be checked on past seasons.
- **Diagnosis**:
  - Judged on the mean temperature alone, a sheet behaves like a calendar of the warm season, not an alert. `now` stays on for weeks.
  - The ranges are US laboratory or field optima converted from °F, never checked against the local climate. The aphid range misses the spring outbreaks. The spider mite sheet has no dryness condition.
- **Model** (chosen by the owner on 2026-12-06):
  - **Risk season** (`watch`): the months and temperature band in which the pest or disease is possible. It is curated from Spanish sources and labelled approximate. Since [Iteration 84ab](#iteration-84ab-weather-risks-for-the-remaining-diseases-and-pests), any reliable source is accepted and a sheet without a sourced calendar holds every month.
  - **`now`** is kept for discrete events:
    - disease infection periods with published criteria, such as the Hutton criteria for potato late blight;
    - the pest flights of Iteration 84y.
  - Year-round pests (aphids, spider mites, whiteflies) stay at `watch` during their season, because the weather alone gives no reliable alert for them.
  - Rejected alternative: retuning the ranges only. It is cheaper, but `now` would still stay on for weeks in summer.
- **Acceptance gate**: no sheet ships without a replay over the five archived years of at least one Spanish cell, compared with a reference risk calendar from Spanish sources. `now` must fall inside the calendar and must not stay on for most of the season. Leaf wetness must be archived (or replaced by an archived humidity measure) before disease events can be validated.
- **Delivered**:
  - `favourableConditions` is replaced by `riskSeason` (months and a daily-mean band, on diseases and pests) and `infectionCriteria` (a published rule in daily temperatures, hours of relative humidity of at least 90 % and daily rain, over 1–3 days, on diseases holding a season). A migration removes the old block from the stored sheets (16 locally), without copying its ranges.
  - The weather archive stores the humid hours of every day of the five-year window, as a base measurement, and the forecast counts them the same way, so past and forecast days are judged on the same measures. The leaf-wetness probability is no longer read.
  - The outlook lists `weatherRisks`: each day in season or not and, with criteria, `met`, `notMet` or `withoutWeather`; infection events with their timing. `watch` while in season; `soon` or `now` only for an expected or under-way infection event. The alert summary reads the same rule.
  - The local cell `ezdpye` (coastal Galicia) caught up its 1,837 days in one worker run: every day carries humid hours.
- **Gate results** (replay of every day from 2022-01-01 to 2026-12-02 on cell `ezdpye`, archived days standing in for a perfect forecast; a sheet passes with no `now` day outside its calendar, no in-season `watch` day outside it, `now` below half of the in-season days every year, and no `now` day without criteria):
  - Shipped, every one with zero violations (16): `mildiu` (season April–July, Hutton criteria: `now` on 29–48 % of in-season days per year, never outside the calendar), `alternaria`, `botrytis`, `oidio-de-la-vid`, `arana-roja`, `mosca-blanca-de-los-invernaderos`, `pulgones`, `oruga-de-la-col`, `tuta-absoluta`, `mosca-de-la-fruta`, `mosca-del-olivo`, `trips`, `mosquito-verde`, `polilla-del-geranio`, `cochinilla`, `caracoles-y-babosas`. Every season is labelled approximate, with its sources.
  - Spider mites, both whitefly sheets and aphids are never at `now` (they were at `now` on 62 %, 33–38 % and 18 % of days in the audit). The aphid season runs from April to September, so it includes the spring outbreaks.
  - Diseases with a season only: `alternaria` (FAST and TOMCAST need hourly leaf wetness), `botrytis` (a wetness-duration rule, about 15 h above 90 % near 18 °C) and `oidio-de-la-vid` (an hourly model; the MAPA guide finds no reliable model).
  - No weather model, never half-modelled (13): `alternariosis-de-las-cruciferas` (its only month calendar follows the winter oilseed-rape cycle in Castilla y León, not garden brassicas); `mancha-bacteriana`, `peca-bacteriana`, `mildiu-de-las-cucurbitaceas`, `oidio` and `oidiopsis` (the MAPA guides give temperatures but no Spanish month calendar was found); `oidio-de-la-lechuga` and `septoriosis` (no Spanish source); `mosca-blanca-del-tabaco`, `minador-de-hojas` and `mosca-del-sustrato` (no Spanish month calendar); `escarabajo-del-romero` and `chinches` (no published temperature threshold that could be read).
- **Divergences recorded**:
  - The measurement-set re-capture covers the whole five-year window, backwards from the newest day, each chunk in the scope its days were first captured with (it covered only the most recent 365 days, forward).
  - The migration that removes the old block has a `down` that changes nothing: the removed ranges come back only from the backup dump.
  - The reminder cause value `favourableConditions` is renamed `weatherRisk`, with a migration for stored reminders that raises their version, since the list it named no longer exists.
  - The gate checks the `watch` days that are themselves in season. A day before the season can be at `watch` because a forecast day already is; it is not counted against the calendar.
- **Dependencies**: Iteration 84h, Iteration 84i, Iteration 84y.

## Iteration 84ab: Weather Risks for the Remaining Diseases and Pests

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ✅ Delivered (2026-12-07, branch `107-pest-risk-season`), through the maintainer API with `If-Match`, and in dev since the dump of 2026-12-08. In production, checked on 2026-12-26: its sheets, plants and garden inputs are equal to the local catalog, and no link is broken. No dataset or script is kept in the repository.
- **Curation rules changed by the owner** (2026-12-07): the app is international, so a sheet holds what reliable sources say about the organism, and each site's weather decides whether it alerts. This replaces, for every sheet curated from now on, two rules of [Iteration 84aa](#iteration-84aa-rework-favourable-conditions-into-risk-season-and-infection-events): Spanish sources first, and the gate that replays a sheet against a Spanish month calendar on one Galician cell.
  - **Sources**: any reliable source, in any country or language: official plant-health guides, university extension services, peer-reviewed studies. Every figure is cited with its quote. Figures in °F are converted to °C with one decimal.
  - **Months**: only those a source states. When no source gives a calendar, the season holds all twelve months and the temperature band does the work.
  - **Still kept**: no figure without a citation, no fabricated figure, every sheet labelled approximate.
- **Applied** (20 sheets; the outlook now lists 36 weather risks instead of 16):
  - Season with infection criteria: `alternariosis-de-las-cruciferas`, `repilo-del-olivo`, `peca-bacteriana`, `sclerotinia-sclerotiorum`.
  - Season only: `alternariosis-de-la-zanahoria`, `cribado-perdigonado`, `fuego-bacteriano`, `moniliosis`, `mildiu-de-la-vid`, `mildiu-de-la-lechuga`, `mildiu-de-las-cucurbitaceas`, `oidio`, `oidiopsis`, `mancha-bacteriana`, `septoriosis`, `oidio-de-la-lechuga`, `mosca-blanca-del-tabaco`, `minador-de-hojas`, `chinches`, `mosca-del-sustrato`.
  - Main sources: the MAPA integrated pest management guides (brassicas, nightshades, cucurbits, leafy vegetables, olive, wine grape, stone and pome fruit), UC IPM, NC State, the Connecticut Agricultural Experiment Station, Ohio State, Daane et al. 2022 and Zhu et al. 2017.
- **Not modelled yet**:
  - Blocked by the model, curated in [Iteration 84ac](#iteration-84ac-optional-humid-hours-and-open-temperature-bands):
    - `mildiu-de-la-vid`: the "three tens" rule (≥ 10 °C and ≥ 10 mm of rain) gives no humid hours. ✅ Criteria curated in 84ac.
    - `septoriosis-del-apio`: UC IPM gives a minimum (development stops below 55 °F) but no maximum. ✅ Season curated in 84ac.
  - No source found: `escarabajo-del-romero` has activity months (August–April, RHS) but no temperature; `septoriosis-de-la-lechuga` has nothing.
  - Grouped sheets, to split by organism first (pattern of [Iteration 84p](#iteration-84p-split-grouped-disease-sheets-by-organism)): `antracnosis`, `roya`, `phytophthora`. ✅ Split in 84ac; 11 of the resulting sheets hold a season (the Phytophthora root rots, `roya-del-cacahuete` and the narrowed `antracnosis` have no sourced band).
  - Need soil or other-pest data (proposals in Iteration 84ac): `fusarium`, `verticilium`, `rhizoctonia-solani`, `virosis`, `fumagina`.
- **Dependencies**: Iteration 84aa.

## Iteration 84ac: Optional Humid Hours and Open Temperature Bands

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [location.md](spec/modules/location.md)

- **Status**: ✅ Delivered (2026-12-08, branch `108-open-risk-bands`), and in dev since the dump of that day. In production, checked on 2026-12-26: its sheets, plants and garden inputs are equal to the local catalog, and no link is broken. Only the plants of the local catalog name `roya`, `antracnosis` and `phytophthora`. Planned by the owner on 2026-12-07; on 2026-12-08 the owner added the split of `roya`, `antracnosis` and `phytophthora` by organism, with weather models where sourced.
- **Delivered**:
  - `infectionCriteria.humidHours` is optional (`null` removes it); criteria need humid hours or a minimum precipitation, refused at `infectionCriteria` otherwise. A day is judged only on the requirements the criteria hold, so a rule on rain alone never counts a day without weather for lack of humid hours.
  - `meanTemperature` of both blocks holds a minimum, a maximum or both; a band with no bound is refused at its path. Stored sheets read unchanged: before the curation, the code before and after this iteration returned the 70 sheets and the outlook of the test location byte-equal.
  - Curated in the local catalog through the API: `mildiu-de-la-vid` holds the "three tens" criteria (`meanTemperature: { min: 10 }`, `minimumPrecipitation: 10`, `consecutiveDays: 1`, MAPA wine-grape guide p. 142, approximate) and `septoriosis-del-apio` a twelve-month season with `meanTemperature: { min: 12.8 }` (UC IPM, 55 °F, approximate). The outlook lists 37 weather risks.
  - Split by organism in the local catalog through the API, as in Iteration 84p:
    - `roya` is narrowed to _Uromyces viciae-fabae_ (broad bean, pea, lentil, vetch). New sheets: `roya-de-la-judia` (_U. appendiculatus_: bean, cowpea and mung bean, following MAPA), `roya-del-garbanzo`, `roya-parda-del-trigo` and `roya-amarilla-del-trigo` (bread and durum wheat), `roya-de-la-cebada`, `roya-del-maiz` (season and criteria: mean 16–25 °C with 6 humid hours, MAPA maize guide), `roya-del-ajo` (chives, shallot), `roya-de-la-remolacha`, `roya-del-cacahuete`.
    - `antracnosis` is narrowed to _Colletotrichum acutatum_ (strawberry, pepper). New sheets: `antracnosis-de-la-judia` and `antracnosis-de-las-cucurbitaceas` (wax gourd and bitter melon, through the family-level host statement of its source).
    - `phytophthora` is narrowed to _Phytophthora nicotianae_ (tomato, aubergine). New sheets: `tristeza-del-pimiento`, `mal-del-cuello-de-los-frutales` (apple, pear, peach), `podredumbre-de-la-corona-de-la-fresa`, `podredumbre-de-raiz-del-frambueso` (raspberry, blackberry) and `tinta-del-nogal`. All are soil-borne root or crown rots with no weather model.
    - Every season and criteria block cites its source and is approximate; no source gives months, so they hold the twelve. `mildiu-de-las-cucurbitaceas` now names `tristeza-del-pimiento` and `antracnosis-de-las-cucurbitaceas` as look-alikes (NC State Extension).
    - Waiting for a source naming their organism, these plants lost the grouped link and hold no sheet for it: safflower and foxtail millet (rust), tomatillo (anthracnose), pepino dulce (anthracnose and Phytophthora) and mung bean (Phytophthora).
    - The outlook of the test location lists 48 weather risks (37 before the split); every earlier entry stays the same.
  - The curated catalog of Iterations 84aa, 84ab and 84ac (`anomalies` and `plants`) went to dev on 2026-12-08, and was found complete in production on 2026-12-26. It could only go there with the release that ships this code, since two sheets need it (`septoriosis-del-apio` holds an open band, `mildiu-de-la-vid` criteria without humid hours). After each dump, run there the reference check of Iteration 84p for `roya`, `antracnosis` and `phytophthora` (plants and sheets that name them).
  - Curation rounds stop here (owner, 2026-12-08): the remaining sources are left as proposals below and the roadmap moves on to the reminders.
- **Value delivered**: published rules that the current blocks cannot hold go into the catalog as their sources state them, without invented figures.
- **Definition of Done**:
  - **Humid hours optional** in `infectionCriteria`: a block needs at least one moisture requirement, humid hours or a minimum daily rain. This unblocks the "three tens" rule of grape downy mildew (≥ 10 °C and ≥ 10 mm of rain), whose sources give no hours.
  - **Open temperature bands**: `meanTemperature` in `riskSeason` and `infectionCriteria` accepts a minimum only or a maximum only. This unblocks `septoriosis-del-apio` (development stops below 55 °F, no maximum published).
  - Domain rules, contract and features updated; stored sheets stay valid unchanged.
  - Curation: `mildiu-de-la-vid` gets its infection criteria and `septoriosis-del-apio` its season, both cited as in Iteration 84ab.
- **Proposals** (owner, 2026-12-07; not scheduled, ordered by cost):
  - **Alternative requirements** in an infection rule ("rain or relative humidity above 98 %"). Today every requirement must be met. Unblocks the full olive leaf spot rule; today `repilo-del-olivo` holds only its humidity half.
  - **Risk tied to the crop stage** (bud break, bloom) instead of fixed months, using each crop's thermal progress ([Iteration 84f](#iteration-84f-crop-thermal-progress--adaptive-harvest-projection)). Covers fire blight at bloom, shot-hole from bud break and the third "ten" of grape downy mildew (shoots of 10 cm). It also replaces month calendars that hold for one region only.
  - **Soil and hourly weather**: store soil temperature and moisture and hourly records (the provider offers both). Covers soil-borne diseases and pests (`fusarium`, `verticilium`, `rhizoctonia-solani`, wireworms, mole crickets, nematodes) and the published hourly models of `alternaria` (FAST, TOMCAST), `botrytis` and `oidio-de-la-vid`.
  - **Risk inherited from another sheet**: `virosis` (from its vectors) and `fumagina` (from the honeydew of aphids, whiteflies and scale insects).
  - **Pending sources** (owner, 2026-12-08): a sourced temperature for `escarabajo-del-romero` (it has activity months only) and any weather model for `septoriosis-de-la-lechuga`; and a sheet for each crop left without one by the split, once a source names its organism: safflower and foxtail millet (rust), tomatillo (anthracnose), pepino dulce (anthracnose and Phytophthora) and mung bean (Phytophthora).
- **Dependencies**: Iteration 84ab.

## Iteration 84j: Remove the Generic GDD from Weather Variables

**Spec Module(s)**: [weather.md](spec/modules/weather.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ✅ Delivered (2026-11-23, branch `080-remove-generic-gdd`).
- **Value delivered**: The front end cannot mistake a base 0 °C, cap 50 °C degree-day figure for a crop's heat accumulation.
- **Definition of Done**: `gdd` is removed from the weather variables of forecast and history (schemas, contract, presenters, tests). Crop degree days come only from Iteration 84f, with each plant's base and cut-off. Today the two endpoints are also inconsistent: the forecast passes the provider value through, the history derives it.
- **Dependencies**: None. Coordinate with the front end if it already shows `gdd`.
- **Risks**: Breaking change for any client requesting `variables=gdd`; acceptable before the front end adopts it.
- **Prompt for /speckit.specify**:
  ```text
  REMOVE THE GENERIC GDD FROM WEATHER VARIABLES
  WHY: A base-0 / cap-50 degree-day value is meaningless for any crop and invites misuse; crop degree days must use each plant's own thresholds.
  WHAT: Drop gdd from forecast and history weather variables, schemas and contract, leaving crop degree days to the thermal progress feature.
  ```

## Iteration 84k: Five-Year Temperature Climatology per Weather Cell

**Spec Module(s)**: [weather.md](spec/modules/weather.md)

- **Status**: ✅ Delivered (2026-11-25, branch `084-weather-climatology`).
- **Divergences recorded**:
  - The spending budget (sliding 60 s / 60 min / 24 h, defaults 300 / 2,500 / 5,000, half the free tier) covers **every** archive request of the worker, not only the extension.
  - The four extra years carry **base measurements only** (temperature, precipitation and, since Iteration 84aa, humid hours); agronomic variables stay limited to the most recent year.
  - A measurement-set re-capture covers the **whole stored window**, backwards from the newest day (since Iteration 84aa; it covered only the most recent 365 days before).
  - The table is **smoothed** with a circular ±7-day mean over a fixed 366-day calendar instead of raw day-of-year means.
- **Value delivered**: Harvest projections beyond the 16-day forecast use the site's typical temperatures for each day of the year.
- **Definition of Done**:
  - The weather worker extends each requested cell's ERA5 coverage to the last five years of daily maximum and minimum temperature (today the initial window is 365 days), in small chunks that respect Open-Meteo's free limits (600 calls/minute, 5,000/hour, 10,000/day; requests over two weeks count as several calls).
  - It stores a per-cell climatology of 366 day-of-year means (Tmin, Tmax), recomputed once a year.
  - Read port for Iteration 84f; no public endpoint required.
- **Dependencies**: Iteration 84b.
- **Risks**: Many new cells at once could exhaust the daily quota; the backfill queue spreads the work across days. Open-Meteo's free tier is non-commercial; re-check if the app is monetised.
- **Prompt for /speckit.specify**:
  ```text
  FIVE-YEAR TEMPERATURE CLIMATOLOGY PER WEATHER CELL
  WHY: Projecting a harvest date past the 16-day forecast needs typical local temperatures, and ten years of history is unnecessary for an orientative estimate.
  WHAT: Have the weather worker backfill five years of daily Tmin/Tmax per cell within Open-Meteo free limits and store a yearly-refreshed day-of-year climatology for thermal projections.
  ```

## Iteration 84o: One-Shot Weather Worker Run

**Spec Module(s)**: [weather.md](spec/modules/weather.md)

- **Status**: ✅ Delivered (2026-11-29, branch `091-weather-worker-one-shot`). Runbook: [weather-worker-one-shot](runbooks/weather-worker-one-shot.md).
- **Value delivered**: The deployed weather worker costs compute only while it runs: no idle machine is paid between the 6-hourly runs.
- **Definition of Done**:
  - `WeatherWorkerApp.runOnce()` connects, runs the backfill then the climatology refresh once, always closes the connection, never starts the schedule and reports `succeeded` / `failed`; `start:weather:once` (built) and `weather:once` (local) exit `0` / `1`.
  - `SIGTERM` / `SIGINT` and `WEATHER_RUN_MAX_DURATION_MS` (default 5 h, below the 6 h schedule) stop the run at once: the connection is closed, the chunk in flight is discarded, recorded spending is kept.
  - A database test proves the archive budget holds across separate fresh runs (each reads the last 24 h of `weather_archive_spending`).
  - Runbook for the Railway cron service (`0 */6 * * *` UTC, restart policy Never). The long-running commands are unchanged.
- **Dependencies**: Iteration 84b, Iteration 84k.
- **Roadmap Divergence Note**: Net-new. It revises the deployed mode recorded in the operation note of Iteration 84b (long-running, 1 replica), which was rewritten in place.

## Iteration 84ad (Proposal, unscheduled): Compare a Plan With the Weather of Past Years

**Spec Module(s)**: [weather.md](spec/modules/weather.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28, from the former ideas backlog).
- **Value delivered**: A gardener sees how a sowing would have gone in a cold or a dry year before choosing the day.
- **Why**: The application keeps five years of daily weather for each area and projects the harvest of a crop that exists, with the average. It cannot answer "what if I sow two weeks earlier?".
- **Definition of Done**:
  - For a plant, a place and a sowing day, it gives the harvest day and the main risks (frost, heat, drought) with the weather of each stored year.
  - It shows the range between years, not one date. It saves nothing.
- **To settle in specify**:
  - Which risks the catalog has data for.
- **Dependencies**: Iterations 84f and 84k.
- **Risks**: Five years are few to talk about probability: it tells what happened, not what will happen.
- **Prompt for /speckit.specify**:
  ```text
  COMPARE A PLAN WITH THE WEATHER OF PAST YEARS
  WHY: The projection of a harvest uses the average weather and only crops that exist, so a gardener cannot compare sowing days before deciding.
  WHAT: For a plant, a place and a sowing day, compute the harvest day and the main weather risks with each stored year, and show the range between years without saving anything.
  ```

## Iteration 85: Delay Irrigation Reminders based on Precipitation

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md)

- **Status**: ⬜ Pending. `Reminder.defer` exists since Iteration 79, but nothing calls it.
- **Planned together with Iteration 86** (decided 2026-12-10): one spec and one branch, since 86 only narrows which beds this rule reaches.
- **Value delivered**: Prevents water waste and soil oversaturation.
- **Definition of Done**: Pending irrigation reminders are delayed if precipitation > 5mm based on cached weather data. They are only delayed, never dismissed, so a watering is never lost silently: the day moves and the reminder carries `deferral: { originalDate, reason: 'rain' }`, with `originalDate` kept across repeated delays ([reminders.md §3.7](spec/modules/reminders.md#37-final-shape-origin-anomaly-cause-deferral-and-system-resolution)). User-made and system-made watering reminders are both delayed; `origin` does not change.
  - **Containers are never delayed** (decided 2026-12-10), even outdoors: a pot catches little rain through its small surface, the foliage sheds most of it, and it dries out far sooner than a bed, so a rainy day does not water it. A bed whose `bedType` is `container` keeps its watering day.
  - A bed with no `environment` is outdoors ([bed.md §5.1.1](spec/modules/bed.md)) and is delayed like an explicit `outdoor` one.
- **Dependencies**: Iteration 84, Iteration 79 (including its final-shape amendment), Iteration 74a (bed environment and type).
- **Risks**: Missing local static schedule fallbacks on API outage.
- **Prompt for /speckit.specify**:
  ```text
  DELAY IRRIGATION REMINDERS BASED ON PRECIPITATION
  WHY: Watering crops during or after rain over-saturates soil.
  WHAT: Update the Reminders engine to check the cached weather and delay (never dismiss) pending watering reminders if local precipitation exceeds 5mm, recording deferral { originalDate, reason: 'rain' }. Container beds are never delayed, and neither are indoor or greenhouse beds (Iteration 86, same spec).
  ```

## Iteration 86: Bypass Rain Delays for Indoor/Greenhouse Beds

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md)

- **Status**: ⬜ Pending.
- **Value delivered**: Ensures protected crops do not wither during outdoor storms.
- **Definition of Done**: Meteorological checks are bypassed for `'indoor'` and `'greenhouse'` beds: their watering reminders never get a `deferral`. Specified and shipped with Iteration 85, which also keeps container beds out of the delay.
- **Dependencies**: Iteration 85.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  BYPASS RAIN DELAYS FOR INDOOR/GREENHOUSE BEDS
  WHY: Protected environments have roofs; external rainfall does not water these crops.
  WHAT: Apply the Protected Environment Bypass rule in the Reminders engine, skipping Open-Meteo checks for indoor and greenhouse beds.
  ```

## Iteration 86b (Proposal, unscheduled): Suggest How Much Water a Bed Needs

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [weather.md](spec/modules/weather.md), [knowledge.md](spec/modules/knowledge.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28, from the former ideas backlog).
- **Value delivered**: A watering reminder says how many litres, not only when.
- **Why**: The interval of the catalog is the same in August and in October. The daily reference evapotranspiration (`et0`) is already stored with the weather of each area, and nothing uses it.
- **Definition of Done**:
  - A watering reminder of a bed can carry an estimate in litres, from the evapotranspiration since the last watering, the rain, the area of the bed and its crops.
  - It says that it is an estimate and what it is based on. Without the data it says nothing.
  - Beds under cover do not count the rain, and their estimate is not offered while there is no weather of their own.
- **To settle in specify**:
  - The coefficient of each crop and stage, which the catalog does not have.
  - How the soil and the mulch count.
  - Whether it only suggests litres or also changes the day.
- **Dependencies**: Iterations 85 and 86.
- **Risks**: A wrong figure harms the crops more than none.
- **Prompt for /speckit.specify**:
  ```text
  SUGGEST HOW MUCH WATER A BED NEEDS
  WHY: Watering reminders say when but not how much, and the stored evapotranspiration is not used.
  WHAT: Add to the watering reminders of an outdoor bed an estimate in litres from the evapotranspiration, the rain, the area of the bed and its crops, shown as an estimate and left out when data is missing.
  ```

## Iteration 87: Hierarchical Taxonomic and Broadcast Companion Resolution for Plant Relations

**Spec Module(s)**: [plant-relation.md](spec/modules/plant-relation.md), [spatial.md](spec/modules/spatial.md)

- **Status**: 🟡 Partial. The resolution on reads is delivered; the spatial evaluation engine is pending.
- **Implementation notes (read-side, delivered)**: The relations listing resolves a whole plant in one query via `filter[appliesToPlantId][eq]=<plantId>`. The application layer loads the plant and derives its genus from the scientific name (first word, capitalized — stored scientific names are lower-case while a relation's stored genus value is capitalized, so the derivation normalizes before matching; a name with no derivable genus, e.g. a leading hybrid "×", skips the genus tier only, never fails) and takes its family id; the query mapper then matches, in a single `$or` clause (correct pagination/order/totals), the plant as source OR target across the plant, genus and family tiers plus broadcast (`target.scope = all`, never on source). Each item on such a query carries `appliesVia` (`plant | genus | family | all`, most specific tier, precedence `plant > genus > family > all`) and `role` (`source | target`, tie between sides resolved to `target`). Unknown plant → matches plant + broadcast tiers only. The scope model itself (plant/genus/family/all on source and target, with broadcast forbidden on source) landed with the aggregate and CRUD (Iterations 37–38). Still pending here: the spatial **evaluation** engine that shadows broader tiers with narrower ones by proximity. See plant-relation.md §8bis.
- **Value delivered**: Prevents relationship gaps for cultivars, generic soil pest repellents (e.g. _Tagetes_ spp.), nitrogen fixers (e.g. _Trifolium_ / clover), and broader botanical groups by supporting scoped taxonomic relationships and broadcast neighborhood services (`target: all`).
- **Definition of Done**:
  - `PlantRelation` supports defining relationships with explicit taxonomic scopes (Plant, Genus, Family) and universal broadcast (`target: all` for general soil/neighborhood benefits like nitrogen fixation, dynamic accumulation, or nematode suppression within proximity radius).
  - Companion evaluation engine resolves compatibility in 4 tiers: exact plant pair (Tier 1: Species) -> Genus fallback derived from scientific names (Tier 2) -> Botanical Family fallback derived from the `families` collection (Tier 3) -> Broadcast neighborhood rules within distance (Tier 4: `all`).
  - Strict specificity precedence: narrower rules shadow/override broader rules for the same mechanism (Species > Genus > Family > Broadcast) so that specific antagonistic exceptions (e.g. Fennel vs Tomato) are never overridden by family synergies.
  - Full backward compatibility with existing direct species-to-species `PlantRelation` records.
- **Dependencies**: Iteration 37, Iteration 38, Iteration 64.
- **Risks**: Over-generalization of rare species-specific antagonisms if family-level or broadcast rules override specific exceptions without an explicit precedence rule (mitigated by deterministic specificity shadowing).
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT HIERARCHICAL TAXONOMIC AND BROADCAST COMPANION RESOLUTION FOR PLANT RELATIONS

  WHY:
  Pairwise species-to-species edges (e.g., Tagetes minuta -> Solanum lycopersicum) fail to cover related species (Tagetes erecta, Solanum melongena) and cannot naturally express broadcast soil services (e.g., Trifolium nitrogen fixation or Tagetes nematicidal exudates for any neighboring crop within proximity) or family-wide dynamics (e.g., Solanaceae blight susceptibility, Fabaceae-Allium antagonism). Requiring millions of manual pairwise combinations creates massive knowledge gaps.

  WHAT:
  Extend the companion relationship model and evaluation engine to support multi-tier hierarchical and broadcast companion resolution:
  1. Scoped Companion Modeling: Support defining companion relations with explicit scopes for source and target (Plant, Genus, Family) and universal broadcast (`target: all` for neighborhood ecosystem services like nitrogen fixation, soil pest repellent, or pollinator attraction).
  2. Multi-tier Resolution Engine: In companion evaluation, resolve relationships across 4 tiers:
     - Tier 1 (Species): Exact plant-to-plant match (highest precedence).
     - Tier 2 (Genus): Derived from scientificName (e.g., Tagetes spp., Allium spp.).
     - Tier 3 (Family): Derived from botanical family reference (identity.family).
     - Tier 4 (Broadcast / All): General neighbor effect within proximity radius (e.g., Trifolium fixing nitrogen for any adjacent crop).
  3. Specificity Precedence: Narrower rules ALWAYS shadow/override broader rules for the same mechanism (Species > Genus > Family > Broadcast). Specific antagonistic exceptions (e.g., Fennel vs Tomato) strictly override broad family synergies without conflict merging.
  4. Backward Compatibility: Existing species-to-species relations remain fully valid.
  ```

## Iteration 87b (Proposal, unscheduled): Suggest What to Plant Next to a Crop

**Spec Module(s)**: [plant-relation.md](spec/modules/plant-relation.md), [spatial.md](spec/modules/spatial.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28, from the former ideas backlog).
- **Value delivered**: A gardener with a free space in a bed gets plants that fit and help their neighbours.
- **Why**: The application tells which plants get on well, but the gardener has to look for each one and check the season and the space.
- **Definition of Done**:
  - For a free place in a bed, it suggests plants that fit, that can be sown now in that place, and that have a beneficial relation with the crops nearby and no harmful one.
  - Each suggestion says why, with the relation that supports it.
  - It respects the rotation of the bed where it is known.
- **To settle in specify**:
  - How the suggestions are ordered.
  - Whether it starts from a place or from a whole bed.
- **Dependencies**: Iteration 87.
- **Risks**: With 134 curated relations, many places will have no suggestion. It says so instead of filling the gap.
- **Prompt for /speckit.specify**:
  ```text
  SUGGEST WHAT TO PLANT NEXT TO A CROP
  WHY: The companion relations are only read plant by plant, so a gardener with a free place has to look for candidates and check the season and the space.
  WHAT: Suggest for a free place the plants that fit, can be sown now and help their neighbours, with the relation that supports each one.
  ```

## Iteration 88: Expose Filter by ID in Plant Catalog Query

**Spec Module(s)**: [api-layer.md](spec/modules/api-layer.md), [query.md](spec/modules/query.md)

- **Status**: ✅ Delivered by [Iteration 84u](#iteration-84u-batch-catalogue-reads-for-the-location-layout) (2026-12-05), with a 100-id cap on `filter[id][in]`, visibility by role and the intersection with `filter[bookmarked]`.
- **Value delivered**: Allows frontend clients and consumer services to batch-resolve specific arbitrary plant IDs (e.g., hydration of Bed layouts, SeedBanks, and bookmarks) in a single request.
- **Definition of Done**: `listPlantsQuery` exposes `id: identifierField()`, validating `filter[id][eq]` and `filter[id][in]`, backed by existing `PlantQueryMapper` persistence support.
- **Dependencies**: Iteration 4, Iteration 16.
- **Risks**: None.
- **Prompt for /speckit.specify**:
  ```text
  EXPOSE FILTER BY ID IN PLANT CATALOG QUERY
  WHY: Clients holding plant ID references must currently fetch individual records in N+1 requests or load full catalog pages.
  WHAT: Expose `id: identifierField()` in `listPlantsQuery` schema, allowing batch resolution via `filter[id][in]` and single lookup via `filter[id][eq]`.
  ```

## Iteration 89: Promote Genus to a First-Class, Filterable Plant Field

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [api-layer.md](spec/modules/api-layer.md), [query.md](spec/modules/query.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered (2026-10-31).
- **Value delivered**: Lets the catalog be browsed by botanical genus. In the UI, a plant's genus (shown in its detail) becomes a clickable chip that lists every catalog member of that genus (e.g. from garlic's detail, jump to all _Allium_). This makes genus a real, queryable dimension of the catalog, matching the first-class genus concept the relations engine already resolves on (Iteration 87), instead of leaving it only derived for display.
- **Definition of Done**:
  - `identity.genus` is persisted on every plant, derived with the shared `deriveGenus` (capitalized first word of `scientificName`; a name with no derivable genus — e.g. a leading hybrid `×` — stores no genus, exactly as the relations read-side already handles), and kept in sync whenever `scientificName` changes (create and `PATCH`), so the stored genus never drifts from the scientific name.
  - A collated index on `identity.genus` (same `es`/strength-2 collation as the scientific-name index) backs exact, case-insensitive genus lookups without a collection scan (verified with `explain`).
  - `listPlantsQuery` exposes `genus: exactField(...)`, validating `filter[genus][eq]` and `filter[genus][in]`, translated by `PlantQueryMapper` to an exact match on `identity.genus`. The plant read view keeps exposing `genus` (already derived) so the client has the value to click.
  - A back-fill migration populates `identity.genus` for existing plants from their `scientificName` (hybrids with no derivable genus get none), without touching `version` or audit metadata, and its `down` removes only what it wrote (`$unset identity.genus`).
  - OpenAPI (`PlantIdentity`, `PlantListFilter`) matches.
- **Design note — why persist (B) over a text-prefix filter (A)**: the catalog's `identity` text filter can already approximate this today via `filter[identity][startsWith]=<genus>`, with no backend change — but it matches across `name.primary`, `aliases` and `scientificName`, is a substring/prefix heuristic rather than a taxonomic concept, and cannot be indexed for an exact genus seek. A persisted, indexed `identity.genus` is exact, fast, and coherent with Iteration 87 (where genus is already a first-class scope). The cheaper regex-on-`scientificName` option (`^<genus>\b`) is rejected as a permanent solution for the same indexing/exactness reasons; it remains a valid stop-gap the frontend can use until this iteration ships.
- **Dependencies**: Iteration 87 (genus as a first-class resolution scope), Iteration 12 (plant identity value object and listing indexes), Iteration 14 (listing query DSL).
- **Risks**: Derived genus drifting from `scientificName` if a mutation path forgets to recompute it (mitigated by deriving inside the `PlantIdentity` value object, so create/load/update all go through one place); migration miscomputing genus for hybrid or malformed scientific names (mitigated by reusing `deriveGenus` and skipping the genus tier when none is derivable, never failing).
- **Prompt for /speckit.specify**:
  ```text
  PROMOTE GENUS TO A FIRST-CLASS, FILTERABLE PLANT FIELD
  WHY: Genus is already a first-class resolution scope for plant relations (Iteration 87) but is only derived for display in the catalog, so clients cannot browse "all plants of this genus". A text-prefix search over identity is a fragile, unindexable heuristic.
  WHAT: Persist a derived, capitalized `identity.genus` on plants (via the shared deriveGenus, kept in sync with scientificName in the PlantIdentity value object), add a collated index, expose `genus: exactField()` in listPlantsQuery (filter[genus][eq]/[in]) translated by PlantQueryMapper, and back-fill existing plants with a migrate-mongo migration. Update plant.md, the OpenAPI schemas and the listing contract together.
  ```

## Iteration 90: Look Up a Plant by Slug

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [api-layer.md](spec/modules/api-layer.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered (2026-10-31).
- **Value delivered**: The plant detail route (`GET /plants/{idOrSlug}`) resolves a UUID by id and anything else by a stable, human-readable slug, so clients can link to a plant by name (e.g. `/plants/allium-sativum`) instead of carrying its UUID. This matches how the family, anomaly and garden-input catalogs already expose a slug lookup.
- **Definition of Done**:
  - Every plant carries a `slug`, derived by the `PlantIdentity` value object as the slugified `scientificName` (so it is stable and taxonomically meaningful). Like `genus`, the slug is derived output-only: it is recomputed whenever `scientificName` changes and is never read from input or storage, so it cannot drift.
  - The slug is stored once, at the top level of the plant document (not under `identity`), matching the read, summary and lookup paths; a unique index (`plants_slug_unique`) makes slug lookups indexed and deterministic. Because scientific names are already unique (`plants_scientific_name_unique`) and the slug derives from them, a soft-deleted plant keeps its slug reserved (no partial index), consistent with the scientific-name rule.
  - `GetPlant` dispatches on `UuidValidator.isValid`: a UUID uses `findById`/`findActiveById`, anything else uses `findBySlug`/`findActiveBySlug` (deleted plants still hidden from non-privileged readers). The `GET` param, OpenAPI and the plant response (top-level `slug`) match.
  - Covered by unit tests (slug derivation and the id-vs-slug dispatch) and an acceptance scenario (`GET /plants/{slug}`), plus a migration test guarding the unique-index intent.
- **Design note — why the slug is derived from `scientificName`, not the primary name**: the primary (common) name is localized and not unique, so a slug built from it would collide and drift. The scientific name is already the catalog's unique, stable key, so deriving the slug from it gives a unique, stable URL for free and reuses the existing uniqueness guarantee.
- **Dependencies**: Iteration 12 (plant identity value object and listing indexes), Iteration 89 (genus derivation, which established the derived output-only pattern the slug reuses).
- **Risks**: Two distinct scientific names could slugify to the same value in rare edge cases (e.g. differing only by whitespace); the unique index turns that into an explicit `409` on write rather than a silent, non-deterministic lookup.

## Iteration 90b: Recompute Legacy Plant Slugs

**Spec Module(s)**: [plant.md](spec/modules/plant.md), [persistence.md](spec/modules/persistence.md)

- **Status**: ✅ Delivered (2026-11-30, branch `095-recompute-legacy-slugs`), found while applying [Iteration 84n](#iteration-84n-curate-which-anomalies-affect-each-catalog-plant). No application code changed.
  - **Migration** `20261130120000-recompute-plant-slugs`: reads every plant (active and soft-deleted), plans the recompute in memory and refuses the whole run, before any write, if two plants would share a slug (naming the slug and each plant). It writes in two ordered phases guarded by the current slug (`{ _id, slug }`), so `plants_slug_unique` never rejects a valid end state (a plant whose slug another plant needs moves first to `recompute-<id>`) and a concurrent change is left alone and reported. Each recomputed plant gets `version` +1 (strong ETags) and the audit fields (`system`). Then it deletes the id, old-slug and new-slug cache entries of each recomputed plant and bumps the plant list generation; other catalogs keep their entries, and a Redis failure only logs a warning. A second run writes nothing. `down` keeps the slugs: the legacy ones break the derivation rule and the read-view parity. Its copies of the slug rule and of the plant cache keys are guarded by tests against the application's.
  - **Local catalog**: 67 of 1,888 plants recomputed, none without scientific name, no collision; no stored slug keeps a dot, `×` or apostrophe; compared with the backup taken before, only `slug`, `version` and the update metadata changed. The legacy slugs answer `404`, the derived ones `200`.
  - **Parity guards**: read-view parity cases for `var.` and `×` (the existing parity table no longer forces the stored slug into the expected body), and acceptance scenarios that look those plants up by their derived slug and `PATCH` them.
  - **Owner decision**: the document stored under `portulaca-oleracea` stays _Aegilops tauschii_ (goatgrass) and now lives under `aegilops-tauschii`. The purslane (_Portulaca oleracea_, «verdolaga») was added as a new plant through `POST /api/v1/plants` (family Portulacaceae), with content from PROTA, the Slovak University of Agriculture plant encyclopedia and Wikipedia, and its anomalies under the Iteration 84n rules (`nematodos`, `orugas-defoliadoras`, `pulgones`, backed by PROTA).
  - **Docs**: [plant.md](spec/modules/plant.md) gains a Slug section; [persistence.md](spec/modules/persistence.md) lists `plants_genus_idx`, `plants_slug_unique` and the four plant migrations of Iterations 89, 90 and 90b.
  - **Follow-up**: the purslane's companion relations; a white rust (_Albugo_) sheet, which PROTA names on purslane; the other two read-view parity differences seen in Iteration 84n (`knowledge.geneticNotes` returned only by the write response on escarola rizada; a month list sorted in the write response but in season order in the read view on manzano and melocotonero).
  - **Other environments**: deploying runs the migration there (it clears the shared plant cache), and the local dump carries the recomputed slugs and the purslane; either order ends in the same state.
- **Value delivered**: Every plant's URL slug follows the one rule of Iteration 90, so a plant reads back with the same slug after a write as before it, and a client can build the slug of a catalog plant from its scientific name.
- **Why**: Iteration 90 derives the slug from `scientificName` and promises it "cannot drift", but its backfill only set the slug of plants that had none. 67 plants of the local catalog (created in May 2026) kept an older slug that `slugify` no longer produces: 31 with a dot (`brassica-oleracea-var.-italica`, `aechmea-spp.`), 31 with `×` (`citrus-×-limonia`, `malus-×-zumi`), a few with apostrophes, a double dot or `x` (`fragaria-x-ananassa`), and _Aegilops tauschii_ stored under `portulaca-oleracea`. The read view returned the stored slug and the `PATCH` response the derived one, so the two disagreed for those plants (read-view parity), and a later change of `scientificName` would have changed their URL as a side effect.
- **Dependencies**: Iteration 90.

## Iteration 91: Implement Account Deletion & Right to be Forgotten (GDPR)

**Spec Module(s)**: [auth.md](spec/modules/auth.md), [event-bus.md](spec/modules/event-bus.md)

- **Status**: ✅ Delivered (2026-12-10, branch `113-account-deletion-gdpr`). See [auth.md §7.1](spec/modules/auth.md#71-account-deletion--right-to-be-forgotten-gdpr-currently-implemented-iteration-91). Shipped: `DELETE /api/v1/users/me` (`202`) recording `deletionRequestedAt` on the `User`; refusal of password login, refresh, Google and GitHub sign-in and forgotten password for a pending account; the hourly `EraseDueAccounts` run in the worker, which waits out the session lifetime plus a 1-minute margin and erases by `USER_OWNED_COLLECTIONS` in batches of 100, decrementing the likes counter in the same transaction, then deletes the `User`; `JWT_DEFAULT_DURATION` validated at start-up in the API and the worker; a shared `PeriodicTask` runner for the worker's scheduled jobs; 90-day retention of application logs (daily rotated files, TTL on `logs`) and of stored change events (`outbox_createdAt_ttl`). Catalog authorship is kept as it is (decided in the clarification).
- **Value delivered**: Lets a user permanently erase their account and all personal data, closing the legal gap identified before taking the product to production (GDPR Art. 17 / LOPDGDD, since the app targets users in the EU). Today there is no `DELETE` path for a user account anywhere in the API.
- **Definition of Done**: matches [auth.md §7.1](spec/modules/auth.md#71-account-deletion--right-to-be-forgotten-gdpr-currently-implemented-iteration-91):
  - `DELETE /api/v1/users/me` (authenticated) records the deletion request on the `User` through a `User` method (an optional `deletionRequestedAt`, set by the server; `User` has no `status` field, its state comes from its fields) and answers `202`: the erasure itself is asynchronous.
  - From that moment `canStartSession()` is false, so login (password, Google, GitHub) and `POST /auth/refresh` answer the same uniform `401` as other blocked accounts. Since [Iteration 30c](#iteration-30c-keep-the-sessions-in-the-database) the request also closes every open session at once.
  - The access token keeps its current lifetime (`JWT_DEFAULT_DURATION`, `2h` by default). The front end only refreshes on a timer while the tab is open, so a 15-minute token would log users out every time they come back after a short absence. Instead, the erasure waits out that lifetime: a user is erased only once `deletionRequestedAt` is older than `JWT_DEFAULT_DURATION`, so every token issued before the request has already expired and no late write can leave orphaned data behind after the erasure.
  - A scheduled sweep in the existing worker process picks up the users that are due and hard-deletes everything they own, filtered by `userId`, in bounded batches (e.g. 100 per short transaction): `locations`, `beds`, `plant_instances` (active and ended crops), `reminders`, `user_bookmarks` and `plant_likes`. Last, it hard-deletes the `User` document. No domain event is published per deleted document: every owner-scoped collection is purged, so no consumer is left to keep in sync.
  - The sweep is resumable: a crash mid-way leaves the user still due, and the next run deletes what is left, collection by collection, without failing on what is already gone.
  - Covered by: unit tests for the new `User` method and `canStartSession()`, an ATDD scenario for `DELETE /api/v1/users/me` (`202`, then login and refresh rejected), and a `*.db.test.ts` for the sweep (waits out the token lifetime, deletes every owned collection, resumes after a partial run, never touches another user's data).
- **Out of scope here**: cancelling a deletion request, admin-triggered deletion of another user's account, a per-request account check or a token blacklist, and the data export (see Iteration 92).
- **Decided in the clarification** (catalog authorship kept): the shared catalog (`plants`, `anomalies`, `garden_inputs`, `families`, `plant_relations`) keeps the username of whoever wrote each entry in `metadata.createdBy` / `metadata.updatedBy`. Those documents are not the user's and cannot be deleted; erasing an account leaves its username there as it is, an accepted risk since only maintainers write the catalog today ([auth.md §7.1](spec/modules/auth.md#71-account-deletion--right-to-be-forgotten-gdpr-currently-implemented-iteration-91)).
- **Dependencies**: Iteration 8 (User aggregate and metadata conventions). The worker process and batched-deletion patterns already exist ([Iteration 51b](#iteration-51b-migrate-bed-deletion-crop-cascade-to-async-kafka-consumer), [Iteration 82](#iteration-82-dismiss-reminders-on-bed-deletion)). Best shipped after Iteration 92, whose inventory of owned data it reuses: the erasure sweep belongs in the `PersonalData` context and deletes by `USER_OWNED_COLLECTIONS`, guarded by the same acceptance check.
- **Risks**: a collection owned by the user that the inventory misses and is never purged; the outbox and the Kafka topic keep events whose payload names the user until their own retention expires; the application `logs` collection names the user (sign-in, registration, activation, password changes) and can only be searched by free text. Resolved by expiring both: application logs (files and collection) and stored change events are kept 90 days.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT ACCOUNT DELETION & RIGHT TO BE FORGOTTEN (GDPR)
  WHY: The app will have real users in the EU before launch and currently has no way to delete an
  account or its personal data, which is a GDPR Article 17 obligation, not an optional nicety.
  WHAT: Add `DELETE /api/v1/users/me` (202) that records the deletion request on the User; from then
  on login and token refresh are rejected with the uniform 401. Keep the access token lifetime as it
  is. A scheduled, resumable sweep in the worker erases a user once the request is older than the
  access token lifetime: it hard-deletes in bounded batches, by userId, their locations, beds, crops
  (active and ended), reminders, bookmarks and plant likes, and finally the User document. No domain
  event per deleted document. Follow auth.md §7.1.
  ```

## Iteration 92: Implement Personal Data Export (GDPR Right to Portability)

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-12-10, branch `114-personal-data-export`). See [auth.md §3.7](spec/modules/auth.md#37-personal-data-export-currently-implemented-iteration-92). Shipped: `GET /api/v1/users/me/export` in the new `PersonalData` context, with every record in every state, catalog plants named by id and names (soft-deleted plants included), an allowlist of exported fields, `Content-Disposition` with a dated file name, `Cache-Control: no-store` and no `ETag`; the shared inventory `USER_OWNED_RECORD_KINDS` / `USER_OWNED_COLLECTIONS` with an acceptance guard over the migrated database; owner-scoped `findAllOwnedBy` reads on the five repositories and the `PlantNameReader` port.
- **Value delivered**: Lets a user download the personal data the app holds about them in a structured, machine-readable format, satisfying GDPR Article 20 (data portability) alongside Iteration 91's deletion flow.
- **Definition of Done**:
  - `GET /api/v1/users/me/export` (authenticated) returns one JSON document in the response body (no stored file, no signed link: there is no file storage) with the account's own fields (`email`, `username`, linked sign-in providers, `roles`, `createdAt`) and every record the user owns, filtered by `userId`: `locations`, `beds`, `plant_instances` (active and ended crops, with their removal reason), `reminders` (all states), `user_bookmarks` and `plant_likes`.
  - The export includes the account's `termsAcceptance` (`version`, `acceptedAt`) when it has one ([Iteration 93](#iteration-93-record-terms-acceptance-at-sign-up)): it is the user's own data, though no other response returns it.
  - No other user's data and no internal-only field (password hash, email activation or reset tokens, document `version`) is ever included. Catalog entries the user bookmarked or liked appear by reference (id and name), not as full catalog documents.
  - The answer is offered as a file to download (`Content-Disposition: attachment`, dated file name with no personal data, header exposed through CORS). Application logs and the event outbox are operational records, not data the user provided, and are not exported.
  - The response size follows from a home garden's scale (hundreds of crops, not millions), so a single response without pagination is enough; it reads each collection once, never one query per record.
  - Covered by unit tests for the export mapping and an ATDD scenario asserting the contract shape, that sensitive fields are absent and that another user's records never appear.
- **Dependencies**: None beyond the existing per-aggregate repositories. Ship it before Iteration 91: its inventory of owned collections is the list that Iteration 91 erases.
- **Risks**: leaking another user's data through a missed `userId` filter on one of the six collections; a collection that gains user data later and is not added to the export.
- **Prompt for /speckit.specify**:
  ```text
  IMPLEMENT PERSONAL DATA EXPORT (GDPR RIGHT TO PORTABILITY)
  WHY: Users have a legal right to receive a copy of their personal data in a portable format, and
  the app currently has no such endpoint.
  WHAT: Add `GET /api/v1/users/me/export` that returns, as one JSON response, the authenticated user's
  account fields (email, username, sign-in providers, roles, createdAt, terms acceptance) plus all of
  their locations, beds, crops (active and ended), reminders, bookmarks and plant likes, explicitly
  excluding internal-only fields (password hash, email tokens, document version).
  ```

## Iteration 93: Record Terms Acceptance at Sign-Up

**Spec Module(s)**: [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-12-09, branch `112-terms-acceptance-signup`). See [auth.md §3.6](spec/modules/auth.md#36-terms-acceptance-at-sign-up-currently-implemented-iteration-93).
- **Value delivered**: Every account created from now on keeps a record of which version of the terms of use its owner accepted and when, so the project can show it if it is ever challenged. The field is write-only: the app never reads it and no response returns it.
- **Definition of Done**:
  - The `User` aggregate gets an optional `termsAcceptance: { version, acceptedAt }`. `acceptedAt` is set by the server at the moment the account is created; the client never sends a date.
  - `POST /auth/register` requires `acceptedTermsVersion`. It must equal the current terms version from configuration (for example `TERMS_VERSION`); any other value is a `400`, so a stored version always names a text that was published. The check runs before any lookup, like the other request rules of registration.
  - `POST /auth/google` and `POST /auth/github` require `acceptedTermsVersion` on every call, with the same check. It is stored only when the sign-in creates the account (`User.registerWithProvider`); signing in to an existing account or linking a provider to it stores nothing. The client cannot know beforehand whether a sign-in will create an account, and a GitHub `code` is single-use, so asking for the acceptance in a second request after the first one fails is not possible.
  - Replacing an expired pending registration stores the acceptance of the new registration.
  - The existing accounts (the owner's and one more, in local and dev) are left without the field; no migration and no backfill. A date made up afterwards would have no legal value.
  - No read view, profile or lookup response returns the field. The personal data export of Iteration 92 includes it, since it is the user's own data.
  - OpenAPI documents the new required field on the three request bodies.
- **Breaking change**: the three request bodies gain a required field. The GitHub body is strict and rejects unknown fields, so the front end cannot send the field before the back end accepts it: both deploy together (there are no production users yet).
- **Out of scope**: asking existing users to accept a new version of the terms, storing the IP or user agent of the acceptance (personal data with no use here), and consent to optional processing such as marketing.
- **Dependencies**: none.
- **Prompt for /speckit.specify**:
  ```text
  RECORD TERMS ACCEPTANCE AT SIGN-UP
  WHY: For legal protection the project must be able to show which version of the terms of use each user accepted and when.
  WHAT: Require acceptedTermsVersion on local registration and on Google and GitHub sign-in, check it equals the current terms version from configuration (400 otherwise), and store termsAcceptance { version, acceptedAt } on the User only when the account is created, with acceptedAt set by the server. The field is write-only: no response returns it. Existing accounts are not backfilled.
  ```

## Iteration 94: Share a Location With Another User

**Spec Module(s)**: [location-sharing.md](spec/modules/location-sharing.md), [location.md](spec/modules/location.md), [auth.md](spec/modules/auth.md), [bed.md](spec/modules/bed.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: ✅ Delivered (2026-12-23, branch `144-share-location`). See [location-sharing.md](spec/modules/location-sharing.md) and [ADR 0008](adr/0008-location-access-rule.md). The API can be deployed before Iteration 94c; the front end announces sharing only after it and [Iteration 94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations).
- **Coordination with the front end**:
  - The invitation email links to `<frontend>/invitations`, a page that the front end must add.
  - A location gains `permission` and, for an editor, `ownerUsername`. A missing `permission` means `owner`.
  - New answers: `403` for an action of the owner, `429` after 10 invitation requests in 24 hours, and `409` with `conflictType: differentOwner`.
  - `createdBy` and `updatedBy` can hold the fixed mark `deleted-account-holder`, which the front end can translate.
- **Before opening to the public**: the privacy policy must state that the application stores the emails that users invite, also of people without an account, for 7 days after the last invitation or until the owner withdraws them, and up to about 30 more days in the encrypted backups ([text to use](spec/modules/location-sharing.md#7-personal-data)).
- **Value delivered**: Two people can look after the same garden, each from their own account. For example, someone who goes to work in their partner's garden sees its beds and crops and can change them.
- **Why**: Every read and write is scoped to the `userId` of the session, and a location of another user answers `404`. Today the only way to work together is to share a password.
- **Definition of Done**:
  - **Invitation**: the owner of a location invites a person by the email of their account. Only an activated account can be invited: for an email with no account, one not activated yet or one that asked to be deleted, no invitation is created and no email is sent. The answer is the same in every case and tells the owner that the invitation only arrives if that email has an active account, so it does not reveal who is registered, as in the rest of the auth flows. The invited person accepts or declines from their own account, and has no access until they accept. The owner sees the emails they invited, with their sent and expiry dates, whether or not they have an account, and can invite again at any time, also after a refusal. Nothing the owner sees reveals who is registered or who declined.
  - **Editor**: whoever accepts becomes an editor of that location only. An editor reads and edits the location, and creates, edits and removes its greenhouses, beds and crops, including the layout and the batch operations.
  - **Owner only**: deleting the location, inviting and revoking. The owner can revoke an editor at any time and an editor can leave; both take effect on the next request.
  - **Everything belongs to the location's owner**: whatever an editor creates there is stored with the owner's `userId`, and the audit metadata names the editor who did it. The account erasure, the export and the consumers work by `userId`, so a bed stored under the editor would disappear from the garden when the editor deletes their account.
  - **One access rule**: a single component resolves the session user and the location into the owner and the permission, and the use cases rely on it. The owner filter is not widened query by query.
  - **Reads**: `GET /api/v1/locations` includes the locations shared with the user, marked as shared and with the user's permission. Anyone who is neither owner nor editor still gets `404`.
  - **No change of owner**: moving a bed and transplanting a crop are refused between locations of different owners, and that cause is answered before an outdated copy. Handing over own beds and plants is Iteration 94c. A copy of a bed always stays in its location.
  - **GDPR**: memberships and invitations join the personal data export and the account erasure, for both sides. Erasing the owner's account erases the garden and its memberships; erasing an editor's account removes their access, keeps what they created and replaces their name in the audit metadata with a neutral mark, also in gardens they had already left. Invited emails are erased when withdrawn or shortly after they expire, since some belong to people without an account.
- **Settled in specify and clarify**: an editor links the owner's seed lots and reads their full record, without the germination ratio; an owner-only action answers `403` to an editor; an invitation lasts 7 days.
- **Out of scope**: a read-only role, transferring a location to another owner, public links, sharing a single bed, the cultivation log, reminders and alerts (delivered by [Iteration 94b](#iteration-94b-shared-work-log-reminders-and-alerts)), and handing over own beds or plants (Iteration 94c).
- **Dependencies**: None pending. The announcement to users waits for Iteration 94c, because the front end should not announce sharing before an editor can also bring their own containers and plants, and for [Iteration 94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations).
- **Risks**: A read or write that skips the access rule exposes another user's garden or refuses a legitimate editor; every location-scoped endpoint needs scenarios for owner, editor and stranger. Two people editing at once will meet more version conflicts (`412`/`409`). Invitation emails count against the 100 daily emails and could be used to bother other users, so they need their own rate limit. An owner who mistypes the email gets no error and only notices it in the list of invited emails, which must look the same for an email with and without an account. Someone who declines can be invited again at once, so the rate limit is their only protection. The name must not be `collaborator`, which is already the global role that maintains the catalog.
- **Prompt for /speckit.specify**:
  ```text
  SHARE A LOCATION WITH ANOTHER USER
  WHY: Two people who look after the same garden cannot work on it from their own accounts, because every record is visible only to its owner.
  WHAT: Let the owner of a location invite another person by email. Only an activated account can be invited; for any other email no invitation is created and no email is sent, and the answer is the same so it does not reveal who is registered. Once accepted, that person is an editor of that location only: they read and edit the location, its greenhouses, beds, crops and layout. Only the owner deletes the location, invites and revokes; an editor can leave. Everything created in the location belongs to its owner, with the editor named in the audit metadata. Access is resolved in one place. Shared locations appear marked in the location list; strangers still get 404. Refuse bed moves and transplants between locations of different owners. Include memberships and invitations in the personal data export and the account erasure. Do not call the editor "collaborator", which is the catalog role.
  ```

## Iteration 94b: Shared Work Log, Reminders and Alerts

**Spec Module(s)**: [cultivation-logs.md](spec/modules/cultivation-logs.md), [reminders.md](spec/modules/reminders.md), [location.md](spec/modules/location.md), [location-sharing.md](spec/modules/location-sharing.md), [auth.md](spec/modules/auth.md)

- **Status**: ✅ Delivered (2026-12-27, branch `162-shared-work-log`). The owner counted the accounts of production with the username `system` and the beds without a location: 0 of each. See [cultivation-logs.md §9.1](spec/modules/cultivation-logs.md), [reminders.md §3.8](spec/modules/reminders.md) and the note of [ADR 0008](adr/0008-location-access-rule.md).
- **Release**: the consumer worker is deployed before the API or together with it. An earlier worker would erase an account and leave its name in the log and the reminders of others. No account of production may hold the username `system`, which the application now reserves: checked on 2026-12-27.
- **Coordination with the front end**:
  - A log entry gains `recordedBy`, optional: a username or the fixed mark `deleted-account-holder`.
  - The items of the log and of the agenda gain `permission`, and those of the agenda also `locationId`. Both lists now mix own and shared gardens by default, and `filter[permission]` keeps one kind.
  - Each location of the alert summary gains `permission`, and its totals add own and shared locations.
  - A transplant can hold only one side for an editor: `details` with only `fromBedId` or only `toBedId`, without `ETag`.
  - New answers: `403` when an editor deletes an entry or a reminder that they did not create, or an entry of which they see only the departure.
  - The export gains `sharedCultivationLogEntries` and `sharedReminders`. Its `formatVersion` stays `1`.
- **Value delivered**: Everyone who works in a shared garden sees what has been done, who did it and what is left to do, so nobody waters or treats twice.
- **Definition of Done**:
  - **Work log**: an editor records and lists cultivation log entries of the shared location. Each new entry says who recorded it; today an entry only stores its owner and has no audit metadata.
  - **Reminders**: owner and editors share the same reminders of the beds and crops of the location. Work logged by an editor reschedules or closes them exactly as the owner's work does.
  - **Weather and risks**: an editor reads the anomaly outlook of the shared location, and `GET /api/v1/anomaly-alerts` includes it, marked as shared.
  - **User-wide lists**: the reminder agenda and the cultivation log can tell the user's own locations from the shared ones. Whether shared ones appear by default is settled in specify.
  - **After leaving**: entries recorded by a former editor stay in the owner's garden, and the former editor no longer sees them.
- **Settled in specify and clarify**:
  - An editor deletes only what they created. The owner deletes all. Since [Iteration 80c](#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together), undoing their own work also deletes the next watering that the system planned, if nobody changed it.
  - After the erasure of an account, its name becomes `deleted-account-holder`.
  - The export of a person holds what they created in the gardens of others, without names of places and without the words that someone else wrote. One exception since 2027-01-01: the nursery of a planting recorded under their name, whoever wrote it ([Iteration 72j](#iteration-72j-record-the-planting-of-bought-seedlings)).
  - An editor sees that a crop left for a location they cannot open, without the destination. They cannot log past work on it.
  - The agenda and the log mix own and shared gardens by default.
- **Left out**: the history of moves of a crop still shows an editor the ids of places that are not shared ([Iteration 94d](#iteration-94d-proposal-unscheduled-hide-unshared-places-in-the-history-of-a-crop)). The reminder of a crop stayed with the bed where it was planned when the crop moved to or from a location that is not shared; since 94e it follows the crop ([Iteration 94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations)).
- **Dependencies**: Iteration 94. The announcement of sharing to users waits for Iteration 94c and [Iteration 94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations).
- **Risks**: The indexes of reminders and log entries start with `userId`; a list that mixes several owners needs its queries and sorting measured. Consumers must keep using the location owner carried by the event, never the person who acted.
- **Prompt for /speckit.specify**:
  ```text
  SHARED WORK LOG, REMINDERS AND ALERTS
  WHY: People who share a garden need to see what the others have done and what is left, or they repeat waterings and treatments.
  WHAT: In a shared location, let editors record and list cultivation log entries, each naming who recorded it, and share the reminders of its beds and crops with the owner; work logged by an editor updates the reminders as the owner's work does. Editors read the anomaly outlook, and the alert summary includes shared locations, marked as shared. The user-wide agenda and log tell own locations from shared ones. Entries of a former editor stay with the garden, and the former editor loses access to them.
  ```

## Iteration 94c: Hand Over Beds and Plants to a Shared Garden

**Spec Module(s)**: [location-sharing.md](spec/modules/location-sharing.md), [bed.md](spec/modules/bed.md), [plant-instance.md](spec/modules/plant-instance.md), [seed-bank.md](spec/modules/seed-bank.md), [reminders.md](spec/modules/reminders.md), [cultivation-logs.md](spec/modules/cultivation-logs.md)

- **Status**: 🟡 Partial. The code is finished (2026-12-28, branch `168-hand-over-to-shared-garden`). See [location-sharing.md §3.1](spec/modules/location-sharing.md) and the note of 2026-12-28 of [ADR 0008](adr/0008-location-access-rule.md). No migration is needed. Released in 2.4.0, in production since 2027-01-01. Left: to confirm its message to the front end. It MUST be finished before sharing is announced to users.
- **Release**:
  - [Iteration 94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations) is released before or together.
  - The API is released before the front end (order changed on 2026-12-29). The published front end needs no change first: it shows a log entry of type `handover` as unavailable work and does not read the end reason `handed_over`. The front end that works in shared gardens needs this release.
  - The consumer worker is deployed before the API or together with it.
  - After the first handover, a problem is fixed forward: the previous version cannot read the new records.
- **Coordination with the front end**:
  - The giver cannot undo a handover, so the client asks for confirmation. The harvested and dead crops of a container do not pass, and the confirmation can say it.
  - What was handed over has new ids. The client reads both gardens and the agenda again.
  - `sameOwner` is a new cause of a `409`, only in the two new operations.
- **Value delivered**: Someone who works in their partner's garden can bring their own container, seedbed or plants to it, and the application records what happened in both gardens.
- **Why**: Iteration 94 refuses every move between owners. The person had to remove the plants from their garden, with a reason that is not true, and create them by hand in the other one.
- **What it does**:
  - **Two operations**: `POST /api/v1/beds/{id}/handover` gives a container or a seedbed with its crops, and `POST /api/v1/plant-instances/handover` gives up to 1000 crops. Moving a bed and transplanting keep refusing different owners.
  - **New owner, new record**: what is handed over becomes a new record of the garden's owner, with a new id and the giver as its author.
  - **The giver keeps the history**: the bed or crop is closed in their account, with the end reason `handed_over`. Its log, its stay in the rotation history and its sowing in the germination ratio stay there.
  - **One direction**: only the owner of a thing hands it over, and only to a garden they can edit. To return it, its new owner has to hand it over, which needs access to the other garden.
  - **All or nothing**: the closing, the creation, the entries of both logs and the events go in one transaction, with every version checked. A container raises the versions of both locations. Loose crops raise those of the beds, which change the tag of both plans.
- **Decisions of the owner (2026-12-28)**:
  1. The new owner sees the sowing day, the mark of an estimated one, the variety, the day the crop sprouted and who brought it. The notes do not pass. A variety that only the seed lot holds is copied to the crop.
  2. The answer of a crop has a new optional field, `arrival`, only on crops that were handed over.
  3. The harvest forecast counts from the sowing, as for a bought seedling. This corrects this roadmap, which said that it would start on the day of the handover.
  4. Both logs record the handover, with one entry per container or per loose crop. The entry of the new owner says who brought it, and does not name the garden of the giver.
  5. The giver sees only "handed over" and the day, not where the thing went.
  6. Harvested or dead crops do not pass. With a container they are closed with that reason, and in a set of loose crops they are refused.
  7. Seeds that had not sprouted count as sown in the ratio of the giver, but not as pending nor in the percentage.
  8. The giver chooses the day: not in the future, and not before the crop entered its current bed.
  9. A crop with a planned sowing refuses the handover.
  10. A container always arrives without a place in the plan.
  11. Each log entry says if the thing left or arrived. The giver sees both while they have access, and then only the departure.
  12. The entry of a container lists the crops that passed, in each log with the ids of its garden.
  13. The day of the arrival cannot be corrected. The mark of an estimated sowing disappears when the sowing day is corrected.
  14. Only the owner of the garden deletes the entry of the arrival.
  15. The new owner cannot say that the crop came from one of their seed lots, nor that it was bought.
  16. The personal data export holds `arrival` too, as an optional field.
  17. A handover is accepted when the new owner asked to delete their account and the erasure has not run yet. What was handed over is erased with the account.
- **Rejected**: keeping the same record with another owner. The log, the rotation history and the germination ratio find their records by owner, so the giver would lose them.
- **Out of scope**: taking things of another owner, loans that keep the original owner, handing over a whole location, and a notice to the new owner, who sees the change when they read the garden.
- **Dependencies**: Iterations 94, 94b and [94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations).
- **Risks**: A person who hands something over cannot take it back alone. Measured on a local machine on 2026-12-28, with the answer included: 20 loose crops, or a container with 20 crops, take about 0.03 s, and 1000 loose crops with positions about 0.8 s.
- **Prompt for /speckit.specify**:
  ```text
  HAND OVER BEDS AND PLANTS TO A SHARED GARDEN
  WHY: Someone who works in another person's garden brings their own containers, seedbeds and plants to it, and today the application refuses every move between owners.
  WHAT: Let a person hand over their own container or seedbed with its crops, or a set of their crops, to a location they can edit as an editor. It is a separate operation: moving a bed and transplanting keep refusing different owners. What is handed over becomes a new record of the location's owner, with the giver named in the audit metadata; in the giver's account it is closed as handed over and keeps its log, its rotation history and its sowing in the germination ratio. The new crop has no seed lot and no sowing hole. The giver's pending reminders for it are dismissed. Everything happens in one transaction with version checks. An editor cannot take things of the location's owner.
  ```

## Iteration 94d (Proposal, unscheduled): Hide Unshared Places in the History of a Crop

**Spec Module(s)**: [plant-instance.md](spec/modules/plant-instance.md), [location-sharing.md](spec/modules/location-sharing.md)

- **Status**: ⬜ Pending (proposal of 2026-12-27, found while specifying Iteration 94b). The owner postponed it that day.
- **Value delivered**: An editor learns nothing about the places that the owner did not share, not even that they exist.
- **Why**: The `transplants` of a crop hold the ids of the beds and locations where it stood. Since Iteration 94, an editor reads them also when those places are not shared. They are ids, never names, and nothing can be opened with them.
- **How likely**: low. The owner must have two locations, share only one and move crops between them.
- **Definition of Done**: In the answers about a crop, an editor does not get the id of a bed or a location that they cannot open. The owner sees the complete history.
- **To settle in specify**: whether the move stays without its hidden side, as in the cultivation log. The read of a crop needs its `ETag`, because the editor needs it to edit the crop, so the answer cannot drop the tag as a transplant of the log does.
- **Dependencies**: Iteration 94.
- **Prompt for /speckit.specify**:
  ```text
  HIDE UNSHARED PLACES IN THE HISTORY OF A CROP
  WHY: The history of moves of a crop shows an editor the ids of beds and locations that the owner did not share.
  WHAT: In every answer about a crop, leave out the ids of the beds and locations that the reader cannot open. The owner keeps the complete history. The crop keeps its ETag, because an editor needs it to edit the crop.
  ```

## Iteration 94e: Crop Reminders Between Shared and Unshared Locations

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [location-sharing.md](spec/modules/location-sharing.md), [plant-instance.md](spec/modules/plant-instance.md)

- **Status**: 🟡 Partial. The code is finished (2026-12-28, branch `164-reminders-follow-crops`). See [reminders.md §3.8 and §6](spec/modules/reminders.md) and the second note of [ADR 0008](adr/0008-location-access-rule.md). No migration is needed: on 2026-12-28 the count in production found no pending reminder with a crop in another bed. Released in 2.4.0, in production since 2027-01-01. Left: to record the count of just before and just after the release, that the consumer worker was deployed in the order below, and that the front end was told. It MUST be finished before sharing is announced to users.
- **Release**:
  - The consumer worker is deployed before the API or together with it. An earlier worker would take the event of a transplant without correcting the reminders that the transplant could not see.
  - The owner repeats the count just before the release and just after it. If the first one is not 0, the release stops and the owner decides again.
  - A transplant made by the previous API during the release moves no reminder. The new worker places it, but completes no `transplant` reminder of several crops: that one is completed by hand.
- **Coordination with the front end**:
  - `PATCH /api/v1/reminders/{id}` can answer `403`, and `DELETE` can answer it also to the author. It needs its own message, for example: "Only the owner can change this reminder: one of its plants is no longer in this garden".
  - After a transplant, the `bedId`, the `plantInstanceIds` and the version of a pending reminder can be different, and there can be new reminders. The client reads the agenda again and never keeps the `bedId`.
  - Reopening a crop reminder can also change its bed and its set.
- **Value delivered**: An editor sees the pending work of the crops they can see, and nothing of the crops that left for a place they cannot open. The owner finds each reminder in the bed where its crops are.
- **Why**: A crop reminder kept the bed where it was planned, also after the crop was transplanted, and that bed decides who sees it. An editor still saw the work of a crop that had left, and missed the work of one that had arrived.
- **What it does**:
  - A transplant takes the pending reminders of its crops to the new bed, in the same transaction, in every garden, shared or not. When only some crops of a set move, the reminder is divided by bed.
  - The move completes the `transplant` reminders of several crops that it fulfils, with the date rule that the reminders of one crop already had.
  - A finished reminder stays in its bed as history. Reopening it takes it to the bed of its crops.
- **Decisions of the owner (2026-12-27)**:
  - The reminder moves with its crop; it is not hidden. This changes the earlier rule that the bed of a reminder never changes.
  - Only the owner changes a finished reminder when one of its crops is in a place that the editor cannot open, also when the rest are still there. The editor gets only the `403`, without a mark in advance ([Iteration 94f](#iteration-94f-proposal-unscheduled-mark-the-finished-reminders-that-an-editor-cannot-change)).
  - Harvested or dead crops stay behind when the crops that grow leave, and the reminder goes with the ones that grow.
  - The export of an editor holds what they created, as before, also when they can no longer open it.
  - A reminder created, reopened or planned in the same instant as the transplant of its crop can stay in the old bed until the worker processes the move. The owner accepts it.
  - The reminders of crops that moved before are counted in production before deciding on a migration. The count of 2026-12-28 found none, so there is no migration.
- **Dependencies**: Iteration 94b.
- **Risks**: A very large transplant is slow. Measured on a local machine on 2026-12-28: 20 crops of one reminder take about 0.11 s, 1000 crops without reminders about 4.2 s, and 1000 crops with one reminder each about 4.9 s. Most of the time goes to moving the crops, not the reminders.
- **Prompt for /speckit.specify**:
  ```text
  CROP REMINDERS BETWEEN SHARED AND UNSHARED LOCATIONS
  WHY: The reminder of a crop stays with the bed where it was planned. When the crop moves to a location that is not shared, an editor still sees and changes its reminder; when it arrives from one, the editor sees the crop but not its reminder.
  WHAT: Make an editor see and change the reminder of a crop only when they can open the crop, in both directions. Settle whether the reminder is hidden or moves with its crop, and what happens to a reminder of several crops when only some move. The owner keeps every reminder.
  ```

## Iteration 94f (Proposal, unscheduled): Mark the Finished Reminders That an Editor Cannot Change

**Spec Module(s)**: [reminders.md](spec/modules/reminders.md), [location-sharing.md](spec/modules/location-sharing.md)

- **Status**: ⬜ Pending (proposal of 2026-12-27, from the specification of [Iteration 94e](#iteration-94e-crop-reminders-between-shared-and-unshared-locations)). The owner chose that day to answer only with the refusal.
- **Value delivered**: An editor does not find a button that always fails.
- **Why**: An editor reads a finished reminder in the bed where the work was done, but cannot change, reopen or delete it when one of its crops is in a place that they cannot open. They learn it only when they try. Since [Iteration 80c](#iteration-80c-undo-a-completed-reminder-and-its-log-entry-together), reading the completion of a reminder answers `forbidden` in that case, but only when the completion recorded its work.
- **How likely**: low. The owner must have two locations, share only one and move there crops with finished reminders, and the editor must want to correct one.
- **Definition of Done**: The items of `GET /api/v1/reminders` carry an optional `locked: true` when the reader can neither change nor delete the reminder for that reason. It is absent in any other case.
- **Limits known**:
  - The read by id does not carry it: its `ETag` is the version of the reminder, which does not change when a crop moves.
  - It costs two more reads for each page that holds finished crop reminders of other people.
  - The `403` stays necessary, because a crop can move after the page is loaded.
  - A client that validates the answers with the earlier contract refuses the new field until it is updated.
- **Dependencies**: Iteration 94e.
- **Prompt for /speckit.specify**:
  ```text
  MARK THE FINISHED REMINDERS THAT AN EDITOR CANNOT CHANGE
  WHY: An editor reads the finished reminders of a shared bed, but gets a 403 when they change or delete one with a crop in a place that they cannot open. Nothing tells them in advance.
  WHAT: Add an optional locked: true to the items of the reminder agenda when the reader can neither change nor delete the reminder for that reason. The read by id does not carry it, because its ETag does not change when a crop moves. The refusal stays as it is.
  ```

## Iteration 94g (Proposal, unscheduled): Live Updates in a Shared Garden

**Spec Module(s)**: [location-sharing.md](spec/modules/location-sharing.md), [api-layer.md](spec/modules/api-layer.md)

- **Status**: ⬜ Pending (proposal of 2026-12-29, asked by the owner while testing the shared log with two accounts).
- **Value delivered**: What one person does in a shared garden appears on the screen of the other without reloading. It also covers what the workers finish some seconds later, such as a reminder that a log entry completes.
- **Why**: Two people who work at the same time see old data until they reload. The API already refuses to overwrite a newer version (`If-Match`), so nothing is lost, but the person learns it only when they save.
- **Definition of Done**:
  - An open connection tells the client which location changed and what kind of data (log, reminders, layout), never the data itself. The client asks again through the usual routes, so the permissions stay in one place.
  - Only the people who can open the location get its notices, and they stop when the access is removed or the session is closed.
  - After a cut, the client connects again and asks for everything once. A lost notice is never the only way to learn a change.
- **Proposed technique**: Server-Sent Events instead of WebSockets. The notices go only from the server to the client, the changes keep using the REST routes, and it is plain HTTP. WebSockets are worth it only for traffic in both directions, such as seeing the cursor of the other person. The specification confirms it.
- **To settle in the specification**:
  - Where each API instance learns of a change. First candidate: a MongoDB Change Stream in the API, which also sees what the workers write and needs no new events. With Kafka, every instance would need its own consumer group, because in a shared one only one of them gets each message, and many changes have no event today (creating, editing or completing a reminder, deleting a log entry, saving the layout). Kafka stays for the reactions that cannot be lost.
  - The browser `EventSource` cannot send the `Authorization` header: the client reads the stream with `fetch`, or uses a ticket of a single use. The token never goes in the address.
  - The connection has to survive the idle timeouts of the hosting, with a periodic signal, and to close in order at a deployment.
  - A limit of open connections for each person.
- **Out of scope**: editing the same layout together, presence, and notices with the application closed.
- **Dependencies**: Iteration 94b. The front end can ask again when the person returns to the tab before this exists.
- **Prompt for /speckit.specify**:
  ```text
  LIVE UPDATES IN A SHARED GARDEN
  WHY: Two people who work in the same garden see old data until they reload, and what the workers finish some seconds after a write does not appear either.
  WHAT: Tell each connected person, over a stream from the server, which location that they can open has changed and what kind of data, without the data. The client asks again through the usual routes. Stop the notices when the access or the session ends, and recover from cuts by asking again once. Settle how every API instance gets every change, how the stream is authenticated and how many connections a person can open.
  ```

---

# Phase 15: Homemade Products

## Iteration 95: Recipe Editor Role

**Spec Module(s)**: [auth.md](spec/modules/auth.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: Somebody can take care of the recipes without being able to change plants or anomalies.
- **Why**: The role `collaborator` edits every shared catalog. Knowing how to make a jam is not knowing agronomy.
- **Definition of Done**:
  - A new role edits only the catalog of homemade products. The administrator grants and withdraws it like `collaborator`, and one person can have both.
  - `collaborator` keeps plants, families, anomalies, relations and garden inputs, and does not edit recipes.
  - The administrator can do everything, as today.
- **To settle in specify**:
  - The name of the role in the API.
- **Dependencies**: Iterations 30b and 31.
- **Risks**: A client that does not know the role has to ignore it.
- **Prompt for /speckit.specify**:
  ```text
  RECIPE EDITOR ROLE
  WHY: Whoever edits recipes does not have to edit plants or anomalies, but the only editing role covers every catalog.
  WHAT: Add a role that edits only the catalog of homemade products, granted by the administrator and compatible with the role of collaborator, which does not get that catalog.
  ```

## Iteration 96: Catalog of Homemade Products

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md), [plant.md](spec/modules/plant.md), [openapi.md](spec/modules/openapi.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: A gardener finds what to do with what they grow: preserves, jams, liqueurs, infused oils or seasonings.
- **Why**: The recipes of garden inputs are for the garden: they require a dose and a way to apply it, and are not linked to plants. A jam does not belong there.
- **Definition of Done**:
  - A public catalog with slug, search, filters and pages, like the other ones, edited with the role of [Iteration 95](#iteration-95-recipe-editor-role).
  - Kinds of the first version: preserves and sauces, jams, ferments and pickles, vinegars, liqueurs and drinks, infusions, infused oils and cosmetics, dried and frozen food, and seasonings.
  - Each one has ingredients, steps, times, storage, how long it lasts, precautions and sources.
  - An ingredient can link a plant of the catalog and the part that is used (fruit, flower, leaf, root or seed). A plant lists its products, and a product lists its plants.
  - A product shows the toxicity notes of the plants that it uses.
  - A traditional use can be told only as such, with its source and a fixed notice. The application never says that something cures or relieves.
  - A product is a draft until somebody publishes it. Only the people who edit see the drafts.
- **To settle in specify**:
  - Which safety data are required to publish a preserve or an infused oil, because a mistake there can cause botulism.
  - What happens to a product when one of its plants is deleted.
- **Dependencies**: Iteration 95.
- **Risks**: Food safety. No preserve is published without a reliable source for its acidity, its heat treatment and its storage.
- **Prompt for /speckit.specify**:
  ```text
  CATALOG OF HOMEMADE PRODUCTS
  WHY: Gardeners want to know what to do with their harvest, and the application has only recipes for the garden, which need a dose and are not linked to plants.
  WHAT: Build a public catalog of homemade products with ingredients linked to plants and their parts, steps, storage, precautions and sources, with drafts, toxicity notes, and traditional uses told only with a source and a notice.
  ```

## Iteration 96b: Curate the First Homemade Products

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ⬜ Pending (requirements agreed with the owner on 2026-12-28).
- **Value delivered**: The catalog opens with the recipes that the owner already uses.
- **Why**: The owner has about 25 documents with recipes and notes, without the same structure or sources.
- **Definition of Done**:
  - Each document becomes a draft with the shape of Iteration 96, linked to its plants.
  - Each draft has a source, and its doubtful points of food safety are marked for the owner.
  - Medicinal claims are removed, or written as a traditional use with its source.
  - Nothing is published until the owner approves it.
- **Dependencies**: Iteration 96.
- **Risks**: A source can contradict a recipe that the owner already uses. The source decides what is published.
- **Prompt for /speckit.specify**:
  ```text
  CURATE THE FIRST HOMEMADE PRODUCTS
  WHY: The catalog of homemade products needs its first content, and the owner has recipes without structure or sources.
  WHAT: Turn the documents of the owner into linked drafts with sources and marked safety doubts, for the owner to review and publish.
  ```

## Iteration 97 (Proposal, unscheduled): My Batches of Homemade Products

**Spec Module(s)**: [knowledge.md](spec/modules/knowledge.md)

- **Status**: ⬜ Pending (proposal of 2026-12-28: second phase, after the catalog).
- **Value delivered**: A gardener knows which jars they have, when they made them and when they expire.
- **Why**: The catalog tells how to make a product, not what the gardener has in the larder.
- **Definition of Done**:
  - A gardener records a batch of a product: day, number of jars, notes and expiry day, which is proposed from the product.
  - Batches are private, and enter the data export and the account erasure.
- **To settle in specify**:
  - Whether a batch can say which harvests it used, and whether the agenda warns before it expires.
- **Dependencies**: Iteration 96.
- **Risks**: It must not become an inventory that is a burden to keep.
- **Prompt for /speckit.specify**:
  ```text
  MY BATCHES OF HOMEMADE PRODUCTS
  WHY: After making preserves, nobody remembers how many jars are left or when they expire.
  WHAT: Let a gardener record private batches of a homemade product with their day, number of jars and expiry day.
  ```
