@plantInstances @seedLots
Feature: Sow crops from a seed lot, seeds grouped by hole
    As a gardener sowing from a packet
    I want each seed to remember its packet and the hole it shares
    So that I can later tell how well the packet and each sowing germinated

    Background:
        Given a family exists
        And a bed exists with type "seedbed" of 60 by 40 cm
        And a plant exists
        And a seed lot exists for the current user

    Scenario: A seed sown from a lot keeps its lot and its hole
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "0c1d2e3f-0000-4000-8000-000000000101",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 5, "y": 5 },
                "seedLotId": "<seedLotId>",
                "holeId": "1c2d3e4f-0000-4000-8000-000000000001"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "seedLotId": "<seedLotId>",
                "holeId": "1c2d3e4f-0000-4000-8000-000000000001"
            }
            """
        And the crop with id "0c1d2e3f-0000-4000-8000-000000000101" should hold "1c2d3e4f-0000-4000-8000-000000000001" as "holeId"

    Scenario: A tray of twelve seeds in four holes is sown in one batch
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    { "id": "0c1d2e3f-0000-4000-8000-000000000201", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 3, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000001" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000202", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 4, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000001" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000203", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 5, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000001" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000204", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 13, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000002" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000205", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 14, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000002" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000206", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 15, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000002" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000207", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 23, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000003" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000208", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 24, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000003" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000209", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 25, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000003" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000210", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 33, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000004" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000211", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 34, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000004" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000212", "plantId": "<plantId>", "sownAt": "2026-03-01", "position": { "x": 35, "y": 3 }, "seedLotId": "<seedLotId>", "holeId": "1c2d3e4f-0000-4000-8000-000000000004" }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the 12 stored crops sown from the seed lot should share 4 holes

    Scenario: A lot of another plant is refused and nothing is sown
        Given a plant named "Carrot" with min spacing 5 exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    { "id": "0c1d2e3f-0000-4000-8000-000000000301", "plantId": "<plantId>", "sownAt": "2026-03-01", "seedLotId": "<seedLotId>" },
                    { "id": "0c1d2e3f-0000-4000-8000-000000000302", "plantId": "<Carrot>", "sownAt": "2026-03-01", "seedLotId": "<seedLotId>" }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.1.seedLotId"
        And no crop should be stored with id "0c1d2e3f-0000-4000-8000-000000000301"
        And no crop should be stored with id "0c1d2e3f-0000-4000-8000-000000000302"

    Scenario: A lot of another user is refused and nothing is sown
        Given a seed lot exists for another user
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "0c1d2e3f-0000-4000-8000-000000000401",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "seedLotId": "<seedLotId>"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "seedLotId"
        And no crop should be stored with id "0c1d2e3f-0000-4000-8000-000000000401"

    Scenario: A bought seedling cannot come from a seed lot
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "0c1d2e3f-0000-4000-8000-000000000501",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "boughtSeedling": { "plantedAt": "2026-04-01" },
                "seedLotId": "<seedLotId>"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "seedLotId"

    Scenario: A hole that is not a UUID is refused
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "0c1d2e3f-0000-4000-8000-000000000601",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "holeId": "hole-1"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "holeId"

    Scenario: The lot of a sown seed is corrected
        Given a crop sown from the seed lot exists in the bed
        And a seed lot exists for the current user
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "seedLotId": "<seedLotId>" }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should come from the seed lot

    Scenario: The lot of a sown seed is cleared
        Given a crop sown from the seed lot exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "seedLotId": null }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should hold no "seedLotId"

    Scenario: The hole of a sown seed never changes
        Given a crop sown from the seed lot exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "holeId": "1c2d3e4f-0000-4000-8000-000000000009" }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "holeId"

    Scenario: A crop from before seed lots has no lot and no hole
        Given a crop exists in the bed
        When I send a GET user request to "/api/v1/plant-instances/<cropId>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should not have the fields "seedLotId, holeId, germinatedAt"
