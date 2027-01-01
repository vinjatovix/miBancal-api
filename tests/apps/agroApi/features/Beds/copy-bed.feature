@beds @copy-bed
Feature: Copy Bed
    As a user
    I want to duplicate a bed multiple times at once
    So that I can expand my garden setup without recreating each bed manually

    Background:
        Given a location named "Huerto Principal" with north angle 45 exists

    Scenario: Duplicate a round bed multiple times without crops
        Given a placed bed named "Maceta" exists in location "Huerto Principal" with:
            | width | height | depth | shape  | type      | environment | rotation | x  | y  |
            | 26    | 26     | 30    | circle | container | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Maceta" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "11111111-1111-4111-8111-111111111101",
                        "position": { "x": 100, "y": 100 }
                    },
                    {
                        "id": "11111111-1111-4111-8111-111111111102",
                        "position": { "x": 200, "y": 100 }
                    },
                    {
                        "id": "11111111-1111-4111-8111-111111111103",
                        "position": { "x": 300, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 3 copies
        And the copies should be:
            | name     | width | height | depth | shape  | rotation | x   | y   |
            | Maceta 2 | 26    | 26     | 30    | circle | 0        | 100 | 100 |
            | Maceta 3 | 26    | 26     | 30    | circle | 0        | 200 | 100 |
            | Maceta 4 | 26    | 26     | 30    | circle | 0        | 300 | 100 |

    Scenario: A rotated rectangular bed copies its rotation and computes netOrientation
        Given a placed bed named "Bancal Rectangular" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 120   | 200    | 30    | rectangle | raised_bed | outdoor     | 90       | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal Rectangular" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "22222222-2222-4222-8222-222222222201",
                        "position": { "x": 500, "y": 500 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copies should be:
            | name                 | width | height | depth | shape     | rotation | x   | y   |
            | Bancal Rectangular 2 | 120   | 200    | 30    | rectangle | 90       | 500 | 500 |
        And the copy 1 should have netOrientation 135

    Scenario: A circular bed always copies with rotation 0
        Given a placed bed named "Maceton" exists in location "Huerto Principal" with:
            | width | height | depth | shape  | type      | environment | rotation | x  | y  |
            | 50    | 50     | 40    | circle | container | indoor      | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Maceton" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "33333333-3333-4333-8333-333333333301",
                        "position": { "x": 600, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copies should be:
            | name      | width | height | depth | shape  | rotation | x   | y   |
            | Maceton 2 | 50    | 50     | 40    | circle | 0        | 600 | 100 |

    Scenario: Fills gaps in numbered names when some numbers already exist
        Given a placed bed named "Maceta" exists in location "Huerto Principal" with:
            | width | height | depth | shape  | type      | environment | rotation | x  | y  |
            | 26    | 26     | 30    | circle | container | outdoor     | 0        | 10 | 10 |
        And active beds named "Maceta 2, Maceta 4" exist for the user in location "Huerto Principal"
        When I send a POST user request to copy the bed "Maceta" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "44444444-4444-4444-8444-444444444401",
                        "position": { "x": 700, "y": 100 }
                    },
                    {
                        "id": "44444444-4444-4444-8444-444444444402",
                        "position": { "x": 800, "y": 100 }
                    },
                    {
                        "id": "44444444-4444-4444-8444-444444444403",
                        "position": { "x": 900, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 3 copies
        And the copies should be:
            | name     | width | height | depth | shape  | rotation | x   | y   |
            | Maceta 3 | 26    | 26     | 30    | circle | 0        | 700 | 100 |
            | Maceta 5 | 26    | 26     | 30    | circle | 0        | 800 | 100 |
            | Maceta 6 | 26    | 26     | 30    | circle | 0        | 900 | 100 |

    Scenario: Occupied name matches case and accent insensitively
        Given a placed bed named "Maceta" exists in location "Huerto Principal" with:
            | width | height | depth | shape  | type      | environment | rotation | x  | y  |
            | 26    | 26     | 30    | circle | container | outdoor     | 0        | 10 | 10 |
        And active beds named "maceta 2" exist for the user in location "Huerto Principal"
        When I send a POST user request to copy the bed "Maceta" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "55555555-5555-4555-8555-555555555501",
                        "position": { "x": 1000, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copies should be:
            | name     | width | height | depth | shape  | rotation | x    | y   |
            | Maceta 3 | 26    | 26     | 30    | circle | 0        | 1000 | 100 |

    Scenario: An unplaced original bed creates placed copies at the requested positions
        Given an unplaced bed named "Bancal Flotante" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type      | environment |
            | 100   | 150    | 25    | rectangle | in_ground | outdoor     |
        When I send a POST user request to copy the bed "Bancal Flotante" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "66666666-6666-4666-8666-666666666601",
                        "position": { "x": 1100, "y": 200 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copies should be:
            | name              | width | height | depth | shape     | rotation | x    | y   |
            | Bancal Flotante 2 | 100   | 150    | 25    | rectangle | 0        | 1100 | 200 |

    Scenario: A position far outside the location frame that does not overlap is accepted
        Given a placed bed named "Maceta Lejana" exists in location "Huerto Principal" with:
            | width | height | depth | shape  | type      | environment | rotation | x  | y  |
            | 26    | 26     | 30    | circle | container | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Maceta Lejana" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "77777777-7777-4777-8777-777777777701",
                        "position": { "x": 10000, "y": 10000 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copies should be:
            | name            | width | height | depth | shape  | rotation | x     | y     |
            | Maceta Lejana 2 | 26    | 26     | 30    | circle | 0        | 10000 | 10000 |

    Scenario: Duplicating a pot with 3 active crops clones them at the same positions with today's date
        Given today is "2026-12-12"
        And a plant named "Camomila" with min spacing 10 exists
        And a placed bed named "Maceta Con Cultivos" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type      | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | container | outdoor     | 0        | 10 | 10 |
        And an active crop of plant "Camomila" grows in bed "Maceta Con Cultivos" at 15, 15
        And an active crop of plant "Camomila" grows in bed "Maceta Con Cultivos" at 45, 15
        And an active crop of plant "Camomila" grows in bed "Maceta Con Cultivos" at 75, 15
        When I send a POST user request to copy the bed "Maceta Con Cultivos" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    {
                        "id": "88888888-8888-4888-8888-888888888801",
                        "position": { "x": 150, "y": 100 }
                    },
                    {
                        "id": "88888888-8888-4888-8888-888888888802",
                        "position": { "x": 300, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 2 copies
        And the copy 1 should list 3 crop ids
        And the copy 2 should list 3 crop ids
        And all crops of the copies should be sown on "2026-12-12" with growth status "planted" and no optional fields
        And each copy should have crops at positions 15, 15 and 45, 15 and 75, 15

    Scenario: Duplicating a seedbed bed clones active crops into seeded status
        Given today is "2026-12-12"
        And a plant named "Lechuga" with min spacing 10 exists
        And a placed bed named "Semillero" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type    | environment | rotation | x  | y  |
            | 50    | 100    | 10    | rectangle | seedbed | greenhouse  | 0        | 10 | 10 |
        And an active crop of plant "Lechuga" grows in bed "Semillero" at 20, 20
        When I send a POST user request to copy the bed "Semillero" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    {
                        "id": "99999999-9999-4999-8999-999999999901",
                        "position": { "x": 200, "y": 300 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copy 1 should list 1 crop ids
        And all crops of the copies should be sown on "2026-12-12" with growth status "seeded" and no optional fields

    Scenario: Only active crops are copied when bed has both active and removed crops
        Given today is "2026-12-12"
        And a plant named "Espinaca" with min spacing 10 exists
        And a placed bed named "Bancal Mixto" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And an active crop of plant "Espinaca" grows in bed "Bancal Mixto" at 20, 20
        And an active crop of plant "Espinaca" grows in bed "Bancal Mixto" at 40, 20
        And a removed crop of plant "Espinaca" was in bed "Bancal Mixto" at 60, 20
        When I send a POST user request to copy the bed "Bancal Mixto" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    {
                        "id": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
                        "position": { "x": 500, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copy 1 should list 2 crop ids
        And all crops of the copies should be sown on "2026-12-12" with growth status "planted" and no optional fields

    Scenario: Harvested and dead crops still in the bed are not copied
        Given a plant named "Acelga" with min spacing 10 exists
        And a placed bed named "Bancal Agotado" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And a seed lot exists for the current user
        And crops sown from the seed lot exist:
            | bed | hole | growthStatus |
            | Bancal Agotado |  | growing |
            | Bancal Agotado |  | harvested |
            | Bancal Agotado |  | dead |
        When I send a POST user request to copy the bed "Bancal Agotado" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    {
                        "id": "cccccccc-cccc-4ccc-8ccc-cccccccccc11",
                        "position": { "x": 500, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the copy 1 should list 1 crop ids


    Scenario: A bed with no living crop is copied without crops
        Given a plant named "Acelga" with min spacing 10 exists
        And a placed bed named "Bancal Vacío" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And a seed lot exists for the current user
        And crops sown from the seed lot exist:
            | bed | hole | growthStatus |
            | Bancal Vacío |  | harvested |
            | Bancal Vacío |  | dead |
        When I send a POST user request to copy the bed "Bancal Vacío" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    {
                        "id": "cccccccc-cccc-4ccc-8ccc-cccccccccc12",
                        "position": { "x": 500, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the copy 1 should list 0 crop ids


    Scenario: A seedbed sown in holes keeps its seed lot and gets new holes
        Given a plant named "Acelga" with min spacing 10 exists
        And a placed bed named "Semillero Golpes" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type    | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | seedbed | outdoor     | 0        | 10 | 10 |
        And a seed lot exists for the current user
        And crops sown from the seed lot exist:
            | bed | hole | growthStatus |
            | Semillero Golpes | 11111111-1111-4111-8111-111111111111 | seeded |
            | Semillero Golpes | 11111111-1111-4111-8111-111111111111 | seeded |
            | Semillero Golpes | 22222222-2222-4222-8222-222222222222 | seeded |
        When I send a POST user request to copy the bed "Semillero Golpes" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    {
                        "id": "cccccccc-cccc-4ccc-8ccc-cccccccccc13",
                        "position": { "x": 500, "y": 100 }
                    },
                    {
                        "id": "cccccccc-cccc-4ccc-8ccc-cccccccccc15",
                        "position": { "x": 800, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the copy 1 should list 3 crop ids
        And the crops of copy 1 should come from the seed lot in 2 new holes
        And the copy 2 should list 3 crop ids
        And the crops of copy 2 should come from the seed lot in 2 new holes


    Scenario: Crops of a deleted seed lot are copied without a lot
        Given a plant named "Acelga" with min spacing 10 exists
        And a placed bed named "Semillero Sin Lote" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type    | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | seedbed | outdoor     | 0        | 10 | 10 |
        And a soft-deleted seed lot exists for the current user
        And crops sown from the seed lot exist:
            | bed | hole | growthStatus |
            | Semillero Sin Lote | 11111111-1111-4111-8111-111111111111 | seeded |
            | Semillero Sin Lote | 11111111-1111-4111-8111-111111111111 | seeded |
        When I send a POST user request to copy the bed "Semillero Sin Lote" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    {
                        "id": "cccccccc-cccc-4ccc-8ccc-cccccccccc14",
                        "position": { "x": 500, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the copy 1 should list 2 crop ids
        And the crops of copy 1 should have no seed lot and share 1 new holes


    Scenario: Duplicating with includeCrops false ignores crops present in the original
        Given a plant named "Rábano" with min spacing 10 exists
        And a placed bed named "Bancal Con Cultivos" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And an active crop of plant "Rábano" grows in bed "Bancal Con Cultivos" at 30, 30
        When I send a POST user request to copy the bed "Bancal Con Cultivos" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01",
                        "position": { "x": 600, "y": 200 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And the copy 1 should list 0 crop ids

    Scenario: Original reminders are not copied to new beds
        Given a placed bed named "Bancal Con Recordatorios" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And a reminder exists for bed "Bancal Con Recordatorios"
        When I send a POST user request to copy the bed "Bancal Con Recordatorios" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "cccccccc-cccc-4ccc-8ccc-cccccccccc01",
                        "position": { "x": 700, "y": 300 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies
        And no reminders should exist for the copies

    Scenario: A third copy overlapping a placed bed rejects all copies with 409 bedOverlap and leaves location unchanged
        Given the location "Huerto Principal" is recorded
        And a placed bed named "Bancal Obstaculo" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x   | y   |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 500 | 500 |
        And a placed bed named "Bancal A Duplicar" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal A Duplicar" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "dddddddd-dddd-4ddd-8ddd-dddddddddd01",
                        "position": { "x": 1000, "y": 1000 }
                    },
                    {
                        "id": "dddddddd-dddd-4ddd-8ddd-dddddddddd02",
                        "position": { "x": 2000, "y": 1000 }
                    },
                    {
                        "id": "dddddddd-dddd-4ddd-8ddd-dddddddddd03",
                        "position": { "x": 550, "y": 550 }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And the response body matches "bedOverlap" for field "errors.conflictType"
        And the response body matches "<Bancal Obstaculo>" for field "errors.bedId"
        And the response body matches "2" for field "errors.copyIndex"
        And response matches OpenAPI contract
        And the location "Huerto Principal" should be unchanged
        And no bed should exist with id "dddddddd-dddd-4ddd-8ddd-dddddddddd01"
        And no bed should exist with id "dddddddd-dddd-4ddd-8ddd-dddddddddd02"
        And no bed should exist with id "dddddddd-dddd-4ddd-8ddd-dddddddddd03"
        And no crops should exist in bed "dddddddd-dddd-4ddd-8ddd-dddddddddd01"
        And no crops should exist in bed "dddddddd-dddd-4ddd-8ddd-dddddddddd02"
        And no crops should exist in bed "dddddddd-dddd-4ddd-8ddd-dddddddddd03"

    Scenario: Two copies in the same request overlapping each other reject with 409 bedOverlap
        Given a placed bed named "Bancal Para AutoSolape" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal Para AutoSolape" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01",
                        "position": { "x": 1000, "y": 1000 }
                    },
                    {
                        "id": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02",
                        "position": { "x": 1050, "y": 1050 }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And the response body matches "bedOverlap" for field "errors.conflictType"
        And the response body matches "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01" for field "errors.bedId"
        And the response body matches "1" for field "errors.copyIndex"
        And response matches OpenAPI contract
        And no bed should exist with id "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01"
        And no bed should exist with id "eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02"

    Scenario: A copy placed where an unplaced bed or a bed from another location exists is accepted
        Given a location named "Otro Huerto" exists
        And an unplaced bed named "Bancal Sin Colocar" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type      | environment |
            | 100   | 100    | 30    | rectangle | in_ground | outdoor     |
        And a placed bed named "Bancal Otro Huerto" exists in location "Otro Huerto" with:
            | width | height | depth | shape     | type       | environment | rotation | x   | y   |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 500 | 500 |
        And a placed bed named "Bancal Base" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal Base" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "ffffffff-ffff-4fff-8fff-ffffffffff01",
                        "position": { "x": 500, "y": 500 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 1 copies

    Scenario: Duplicating updates the location version and matches the calculated layout tag
        Given I hold the layout tag of location "Huerto Principal"
        And a placed bed named "Bancal Inicial" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal Inicial" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "12121212-1212-4212-8212-121212121201",
                        "position": { "x": 1000, "y": 1000 }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the stored version of location "Huerto Principal" should be 1 higher than the held layout tag
        And the response ETag should differ from the held layout tag
        And the response ETag should match the calculated layout tag of location "Huerto Principal"

    Scenario: Duplicating a nonexistent bed responds with 404
        When I send a POST user request to "/api/v1/beds/12345678-1234-4234-8234-123456789abc/copies" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "13131313-1313-4313-8313-131313131301",
                        "position": { "x": 100, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Duplicating a bed belonging to another user responds with 404
        Given a bed named "Bancal Ajeno" exists for another user
        When I send a POST user request to copy the bed "Bancal Ajeno" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "14141414-1414-4414-8414-141414141401",
                        "position": { "x": 100, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Duplicating a soft-deleted bed responds with 404
        Given a soft-deleted bed named "Bancal Borrado" exists for the user
        When I send a POST user request to copy the bed "Bancal Borrado" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "15151515-1515-4515-8515-151515151501",
                        "position": { "x": 100, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Duplicating a bed whose location is deleted responds with 404
        Given a placed bed named "Bancal Huerto Borrado" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And the location of bed "Bancal Huerto Borrado" is soft-deleted
        When I send a POST user request to copy the bed "Bancal Huerto Borrado" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "16161616-1616-4616-8616-161616161601",
                        "position": { "x": 100, "y": 100 }
                    }
                ]
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario Outline: Invalid copy request payload (<case>) is rejected with 400
        Given a placed bed named "Bancal Valido" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal Valido" with body
            """
            <body>
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

        Examples:
            | case                  | body                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
            | 0 copies              | { "includeCrops": false, "copies": [] }                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
            | duplicate copy ids    | { "includeCrops": false, "copies": [{ "id": "17171717-1717-4717-8717-171717171701", "position": { "x": 100, "y": 100 } }, { "id": "17171717-1717-4717-8717-171717171701", "position": { "x": 200, "y": 100 } }] }                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
            | copy without position | { "includeCrops": false, "copies": [{ "id": "17171717-1717-4717-8717-171717171702" }] }                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
            | missing includeCrops  | { "copies": [{ "id": "17171717-1717-4717-8717-171717171703", "position": { "x": 100, "y": 100 } }] }                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
            | unknown field at root | { "includeCrops": false, "copies": [{ "id": "17171717-1717-4717-8717-171717171704", "position": { "x": 100, "y": 100 } }], "extra": "invalid" }                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
            | unknown field in copy | { "includeCrops": false, "copies": [{ "id": "17171717-1717-4717-8717-171717171705", "position": { "x": 100, "y": 100 }, "rotation": 90 }] }                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
            | 21 copies             | { "includeCrops": false, "copies": [{ "id": "18181818-1818-4818-8818-181818181801", "position": { "x": 10, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181802", "position": { "x": 20, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181803", "position": { "x": 30, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181804", "position": { "x": 40, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181805", "position": { "x": 50, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181806", "position": { "x": 60, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181807", "position": { "x": 70, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181808", "position": { "x": 80, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181809", "position": { "x": 90, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181810", "position": { "x": 100, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181811", "position": { "x": 110, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181812", "position": { "x": 120, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181813", "position": { "x": 130, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181814", "position": { "x": 140, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181815", "position": { "x": 150, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181816", "position": { "x": 160, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181817", "position": { "x": 170, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181818", "position": { "x": 180, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181819", "position": { "x": 190, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181820", "position": { "x": 200, "y": 0 } }, { "id": "18181818-1818-4818-8818-181818181821", "position": { "x": 210, "y": 0 } }] } |

    Scenario: A copy id belonging to another user bed is rejected with 409 without conflictType
        Given a bed with id "19191919-1919-4919-8919-191919191999" exists for another user
        And a placed bed named "Bancal Origen" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal Origen" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "19191919-1919-4919-8919-191919191999",
                        "position": { "x": 500, "y": 500 }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response errors should not include "conflictType"
        And the response body matches "19191919-1919-4919-8919-191919191999" for field "errors.bedId"

    Scenario: A copy id belonging to a soft-deleted bed is rejected with 409 without conflictType
        Given a soft-deleted bed with id "20202020-2020-4020-8020-202020202099" exists for the user
        And a placed bed named "Bancal Origen Dos" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal Origen Dos" with body
            """
            {
                "includeCrops": false,
                "copies": [
                    {
                        "id": "20202020-2020-4020-8020-202020202099",
                        "position": { "x": 500, "y": 500 }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response errors should not include "conflictType"
        And the response body matches "20202020-2020-4020-8020-202020202099" for field "errors.bedId"

    Scenario: Duplicating a bed with 60 active crops into 20 copies creates 1200 crops
        Given a placed bed named "Bancal Masivo" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And the bed "Bancal Masivo" has 60 active crops
        When I send a POST user request to copy the bed "Bancal Masivo" with body
            """
            {
                "includeCrops": true,
                "copies": [
                    { "id": "30303030-3030-4030-8030-303030303001", "position": { "x": 200, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303002", "position": { "x": 400, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303003", "position": { "x": 600, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303004", "position": { "x": 800, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303005", "position": { "x": 1000, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303006", "position": { "x": 1200, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303007", "position": { "x": 1400, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303008", "position": { "x": 1600, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303009", "position": { "x": 1800, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303010", "position": { "x": 2000, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303011", "position": { "x": 2200, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303012", "position": { "x": 2400, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303013", "position": { "x": 2600, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303014", "position": { "x": 2800, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303015", "position": { "x": 3000, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303016", "position": { "x": 3200, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303017", "position": { "x": 3400, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303018", "position": { "x": 3600, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303019", "position": { "x": 3800, "y": 0 } },
                    { "id": "30303030-3030-4030-8030-303030303020", "position": { "x": 4000, "y": 0 } }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response should contain 20 copies
        And each copy should list 60 crop ids

    Scenario: A copy placed inside a greenhouse is a greenhouse bed
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 2000, 0 in location "Huerto Principal"
        And a bed "North" with no type is placed at 0, 0 in location "Huerto Principal"
        When I send a POST user request to copy the bed "North" with body
            """
            { "includeCrops": false, "copies": [{ "id": "44444444-4444-4444-8444-444444444401", "position": { "x": 2050, "y": 50 } }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And every copy should have the environment "greenhouse"

    Scenario: A copy across a greenhouse wall creates nothing
        Given a greenhouse named "Tunnel" of 600 by 300 is placed at 2000, 0 in location "Huerto Principal"
        And a bed "North" with no type is placed at 0, 0 in location "Huerto Principal"
        When I send a POST user request to copy the bed "North" with body
            """
            { "includeCrops": false, "copies": [{ "id": "44444444-4444-4444-8444-444444444402", "position": { "x": 2550, "y": 50 } }] }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "errors": { "conflictType": "structureBoundary" } }
            """

    Scenario: The copies of confirmed crops are written in the log, one sowing for each copy
        Given today is "2026-12-12"
        And the gardener "lucia" is the user of the shared tests
        And a family exists
        And a plant with min spacing 10 exists
        And a placed bed named "Bancal" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And the bed "Bancal" has these crops of the plant:
            | name       | status  | sownAt     | boughtOn   | sownHere | x  | y  |
            | zanahoria1 | growing | 2026-10-01 |            | yes      | 10 | 10 |
            | zanahoria2 | growing | 2026-10-05 |            | yes      | 30 | 10 |
            | tomate     | growing | 2026-10-01 | 2026-10-20 |          | 50 | 10 |
            | esqueje    | growing | 2026-10-01 |            |          | 70 | 10 |
        When I send a POST user request to copy the bed "Bancal" with body
            """
            {
                "includeCrops": true,
                "sownHere": true,
                "copies": [
                    { "id": "19191919-1919-4919-8919-191919191901", "position": { "x": 500, "y": 100 } },
                    { "id": "19191919-1919-4919-8919-191919191902", "position": { "x": 800, "y": 100 } }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And each copy should list 4 crop ids
        And each bed copied from "Bancal" should have one sowing on "2026-12-12" with its 2 confirmed crops

    Scenario Outline: A copy <case> writes no sowing
        Given the gardener "lucia" is the user of the shared tests
        And a family exists
        And a plant with min spacing 10 exists
        And a placed bed named "Bancal" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And the bed "Bancal" has these crops of the plant:
            | name      | status  | sownAt     | sownHere    | x  | y  |
            | zanahoria | growing | 2026-10-01 | <confirmed> | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal" with body
            """
            { <fields>, "copies": [{ "id": "19191919-1919-4919-8919-191919191903", "position": { "x": 500, "y": 100 } }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And each copy should list <crops> crop ids
        And no crop of the bed with id "19191919-1919-4919-8919-191919191903" should be stored as sown in the garden
        And the log of "lucia" should hold no sowing entry

        Examples:
            | case                             | confirmed | fields                                    | crops |
            | without the confirmation         | yes       | "includeCrops": true                      | 1     |
            | that says that it is not sown    | yes       | "includeCrops": true, "sownHere": false   | 1     |
            | of a bed with no confirmed crop  | no        | "includeCrops": true, "sownHere": true    | 1     |
            | without the crops                | yes       | "includeCrops": false, "sownHere": true   | 0     |

    Scenario: A copy refused for the space writes no sowing
        Given the gardener "lucia" is the user of the shared tests
        And a family exists
        And a plant with min spacing 10 exists
        And a placed bed named "Bancal" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And the bed "Bancal" has these crops of the plant:
            | name      | status  | sownAt     | sownHere | x  | y  |
            | zanahoria | growing | 2026-10-01 | yes      | 10 | 10 |
        When I send a POST user request to copy the bed "Bancal" with body
            """
            { "includeCrops": true, "sownHere": true, "copies": [{ "id": "19191919-1919-4919-8919-191919191904", "position": { "x": 50, "y": 50 } }] }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the log of "lucia" should hold no sowing entry

    Scenario: The copies of a bought seedling are not bought, and the log keeps only the planting of the first
        Given the gardener "lucia" is the user of the shared tests
        And today is "2026-12-12"
        And a family exists
        And a plant with min spacing 10 exists
        And a placed bed named "Bancal" exists in location "Huerto Principal" with:
            | width | height | depth | shape     | type       | environment | rotation | x  | y  |
            | 100   | 100    | 30    | rectangle | raised_bed | outdoor     | 0        | 10 | 10 |
        And the gardener "lucia" planted these bought seedlings:
            | name  | bed    | plantedAt  | nursery           |
            | fresa | Bancal | 2026-10-01 | Vivero del barrio |
        When I send a POST user request to copy the bed "Bancal" with body
            """
            { "includeCrops": true, "copies": [{ "id": "19191919-1919-4919-8919-191919191904", "position": { "x": 500, "y": 100 } }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And each copy should list 1 crop ids
        And all crops of the copies should be sown on "2026-12-12" with growth status "planted" and no optional fields
        And the log of "lucia" should hold these seedlingPlanting entries:
            | bed    | date       | nursery           | crops |
            | Bancal | 2026-10-01 | Vivero del barrio | fresa |
