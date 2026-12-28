@seedLots
Feature: Germination ratio of a seed lot
    As a gardener sowing from a packet
    I want to know how many of its seeds sprouted, per sowing and per hole
    So that I can judge the packet and how I sow it

    Background:
        Given a family exists
        And a plant exists
        And a location named "Home" exists
        And a location named "Garden" exists
        And a seedbed bed "Tray" of 60 by 40 cm exists in location "Home"
        And a seedbed bed "Pot" of 30 by 30 cm exists in location "Home"
        And a raised_bed bed "Raised" of 100 by 100 cm exists in location "Garden"
        And a seed lot exists for the current user

    Scenario: A tray of twelve seeds in four holes, eight sprouted, broken down by hole
        Given crops sown from the seed lot exist:
            | bed  | sownAt     | hole                                 | germinatedAt | growthStatus | removed        | transplantedTo |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000001 | 2026-03-09   | planted      |                | Raised         |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000001 | 2026-03-09   | growing      |                |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000001 |              | growing      | thinned        |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000002 | 2026-03-10   | growing      |                |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000002 | 2026-03-10   | growing      |                |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000002 |              | seeded       | not_germinated |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000003 | 2026-03-11   | growing      |                |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000003 | 2026-03-11   | growing      |                |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000003 |              | seeded       | not_germinated |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000004 | 2026-03-12   | growing      |                |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000004 |              | seeded       |                |                |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000004 |              | seeded       |                |                |
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio?include=holes"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should not have an ETag
        And the response body should be
            """
            {
                "seedLotId": "<seedLotId>",
                "sown": 12,
                "germinated": 8,
                "notGerminated": 2,
                "pending": 2,
                "percentage": 80,
                "batches": [
                    {
                        "bedId": "<Tray>",
                        "sownAt": "2026-03-01",
                        "sown": 12,
                        "germinated": 8,
                        "notGerminated": 2,
                        "pending": 2,
                        "percentage": 80,
                        "holes": [
                            { "holeId": "1c2d3e4f-0000-4000-8000-000000000001", "sown": 3, "germinated": 3 },
                            { "holeId": "1c2d3e4f-0000-4000-8000-000000000002", "sown": 3, "germinated": 2 },
                            { "holeId": "1c2d3e4f-0000-4000-8000-000000000003", "sown": 3, "germinated": 2 },
                            { "holeId": "1c2d3e4f-0000-4000-8000-000000000004", "sown": 3, "germinated": 1 }
                        ]
                    }
                ]
            }
            """

    Scenario: The seeds handed over count as sown, and only the sprouted ones in the percentage
        Given crops sown from the seed lot exist:
            | bed  | sownAt     | germinatedAt | growthStatus | removed        |
            | Tray | 2026-03-01 | 2026-03-09   | growing      | handed_over    |
            | Tray | 2026-03-01 | 2026-03-09   | growing      | handed_over    |
            | Tray | 2026-03-01 |              | seeded       | handed_over    |
            | Tray | 2026-03-01 |              | seeded       | not_germinated |
            | Tray | 2026-03-01 |              | seeded       |                |
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "sown": 5, "germinated": 2, "notGerminated": 1, "pending": 1, "percentage": 66.7 }
            """

    Scenario: Sowings on different days or beds are separate batches
        Given crops sown from the seed lot exist:
            | bed  | sownAt     | germinatedAt | growthStatus | removed        |
            | Pot  | 2026-03-01 | 2026-03-09   | growing      |                |
            | Pot  | 2026-04-01 |              | seeded       | not_germinated |
            | Pot  | 2026-04-01 | 2026-04-08   | growing      |                |
            | Pot  | 2026-04-01 | 2026-04-09   | growing      |                |
            | Tray | 2026-04-01 | 2026-04-09   | growing      |                |
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "sown": 5,
                "germinated": 4,
                "notGerminated": 1,
                "pending": 0,
                "percentage": 80,
                "batches": [
                    { "bedId": "<Pot>", "sownAt": "2026-04-01", "sown": 3, "germinated": 2, "notGerminated": 1, "percentage": 66.7 },
                    { "bedId": "<Tray>", "sownAt": "2026-04-01", "sown": 1, "germinated": 1, "percentage": 100 },
                    { "bedId": "<Pot>", "sownAt": "2026-03-01", "sown": 1, "germinated": 1, "percentage": 100 }
                ]
            }
            """
        And the germination ratio should list 3 batches

    Scenario: A lot whose seeds have no outcome yet gives no percentage
        Given crops sown from the seed lot exist:
            | bed  | sownAt     | growthStatus |
            | Tray | 2026-03-01 | seeded       |
            | Tray | 2026-03-01 | growing      |
            | Tray | 2026-03-01 | seeded       |
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "sown": 3, "germinated": 0, "notGerminated": 0, "pending": 2 }
            """
        And the response body should not have the fields "percentage"

    Scenario: Bought seedlings and crops removed by mistake were never sown from the lot
        Given crops sown from the seed lot exist:
            | bed  | sownAt     | growthStatus | removed | bought |
            | Tray | 2026-03-01 | seeded       | mistake |        |
            | Tray | 2026-03-01 | seeded       | mistake |        |
            | Tray | 2026-03-01 | planted      |         | yes    |
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should be
            """
            { "seedLotId": "<seedLotId>", "sown": 0, "germinated": 0, "notGerminated": 0, "pending": 0, "batches": [] }
            """

    Scenario: Seeds sown without a hole are counted apart in the breakdown
        Given crops sown from the seed lot exist:
            | bed  | sownAt     | hole                                 | germinatedAt | growthStatus |
            | Tray | 2026-03-01 | 1c2d3e4f-0000-4000-8000-000000000001 | 2026-03-09   | growing      |
            | Tray | 2026-03-01 |                                      | 2026-03-09   | growing      |
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio?include=holes"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "batches": [ { "withoutHole": { "sown": 1, "germinated": 1 } } ] }
            """

    Scenario: A deleted lot has no germination ratio
        Given a soft-deleted seed lot exists for the current user
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Another gardener's lot has no germination ratio for me
        Given a seed lot exists for another user
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: An unknown include value is refused
        When I send a GET user request to "/api/v1/seed-lots/<seedLotId>/germination-ratio?include=seeds"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "include"
