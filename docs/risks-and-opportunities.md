# Discarded Ideas

Reviewed on 2026-12-28. The ideas that are still worth doing moved to the [roadmap](roadmap.md), as proposals without a date. This file keeps the ones that were set aside, with the reason, so that nobody studies them again from the start.

## Already Solved in Another Way

| Idea                                           | What there is today                                                                                                                                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Spatial engine in WebAssembly                  | The front end checks the distances by itself while the gardener places a crop.                                                                                                                             |
| Group nearby gardens to ask for the weather    | The weather is asked for and kept by area ([Iteration 83](roadmap.md#iteration-83-integrate-open-meteo-forecasts-with-redis-geohash)).                                                                     |
| Generate the types of the dependency container | The types are written by hand, and the build checks them against the container.                                                                                                                            |
| Delete each outbox event when it is sent       | The outbox deletes its events by itself after 90 days.                                                                                                                                                     |
| Ask for every forecast in a nightly run        | It solved a mass run of reminders that does not exist: no reminder reads the weather yet. To review if [Iteration 85](roadmap.md#iteration-85-delay-irrigation-reminders-based-on-precipitation) needs it. |
| Companions by genus, family and neighbourhood  | The reads are delivered, and the rest is in [Iteration 87](roadmap.md#iteration-87-hierarchical-taxonomic-and-broadcast-companion-resolution-for-plant-relations).                                         |

## Not Worth It Now

| Idea                                              | Why not                                                                                              | When to look at it again                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| tRPC or GraphQL, also for the companion relations | The OpenAPI contract and the reads made for each screen cover the need.                              | A screen needs data that no read gives without many requests. |
| Form schemas served as JSON Schema                | The OpenAPI contract already describes every request.                                                | A client builds its forms from the contract.                  |
| Schema registry for the events                    | The producers and the consumers live in one repository, and each payload is checked when it is read. | Another repository or another team reads the events.          |
| Vector database for diagnosis                     | Too much infrastructure for a catalog of this size.                                                  | The normal search does not find what gardeners describe.      |
| Clean up orphaned uploaded files                  | There are no uploads: the images are links.                                                          | The application accepts files.                                |
