@plantInstances @spatial @seedbed
Feature: Fill a seedbed tray cell by cell
    As a gardener sowing in a seedbed tray
    I want to place crops in cells a few centimetres apart
    So that the tray is not held to the spacing the plants need in the garden

    Background:
        Given a family exists
        And a bed exists with type "seedbed" of 60 by 40 cm
        And a plant with min spacing 50 exists

    Scenario: A crop 3 cm from another is accepted whatever the plant spacing
        Given a crop sown on "2026-03-01" exists in the bed at 10, 10
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "5eedbed0-0000-4000-8000-000000000001",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 13, "y": 10 }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crop with id "5eedbed0-0000-4000-8000-000000000001" should be stored at 13, 10

    Scenario: A tray of different plants 3 cm apart is placed in one batch
        Given a plant named "lettuce" with min spacing 30 exists
        And a plant named "onion" with min spacing 20 exists
        And a plant named "basil" with min spacing 40 exists
        When I place in the bed a 4 by 3 grid of crops 3 cm apart from 3, 3 using the plants "lettuce,onion,basil"
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response array should contain 12 items
        And the bed should hold 12 active crops
        And the bed stored version should be 1

    Scenario: A 24-cell tray of widely spaced plants is placed in one batch
        Given a plant named "tomato" with min spacing 60 exists
        When I place in the bed a 6 by 4 grid of crops 3 cm apart from 3, 3 using the plants "tomato"
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response array should contain 24 items
        And the bed should hold 24 active crops

    Scenario: A crop at the exact position of another is refused
        Given a crop sown on "2026-03-01" exists in the bed at 10, 10
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "5eedbed0-0000-4000-8000-000000000002",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 10, "y": 10 }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And no crop should be stored with id "5eedbed0-0000-4000-8000-000000000002"
        And the bed should hold 1 active crops

    Scenario: A batch with two crops at the same position stores none of them
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "5eedbed0-0000-4000-8000-000000000003",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": { "x": 20, "y": 20 }
                    },
                    {
                        "id": "5eedbed0-0000-4000-8000-000000000004",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": { "x": 20, "y": 20 }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the bed should have no active crops
        And the bed stored version should be 0

    Scenario: A crop outside the tray is refused
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "5eedbed0-0000-4000-8000-000000000005",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 61, "y": 10 }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And no crop should be stored with id "5eedbed0-0000-4000-8000-000000000005"

    Scenario: A crop moves to a free cell next to another
        Given a crop with id "5eedbed0-0000-4000-8000-000000000010" sown on "2026-03-01" exists in the bed at 10, 10
        And a crop with id "5eedbed0-0000-4000-8000-000000000011" sown on "2026-03-01" exists in the bed at 13, 10
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "position": { "x": 10, "y": 13 }
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop with id "5eedbed0-0000-4000-8000-000000000011" should be stored at 10, 13

    Scenario: A crop cannot move onto the cell of another
        Given a crop with id "5eedbed0-0000-4000-8000-000000000012" sown on "2026-03-01" exists in the bed at 10, 10
        And a crop with id "5eedbed0-0000-4000-8000-000000000013" sown on "2026-03-01" exists in the bed at 13, 10
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "position": { "x": 10, "y": 10 }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the crop with id "5eedbed0-0000-4000-8000-000000000013" should be stored at 13, 10

    Scenario: A batch moves crops to free cells next to each other
        Given a crop with id "5eedbed0-0000-4000-8000-000000000014" sown on "2026-03-01" exists in the bed at 10, 10
        And a crop with id "5eedbed0-0000-4000-8000-000000000015" sown on "2026-03-01" exists in the bed at 13, 10
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "5eedbed0-0000-4000-8000-000000000014",
                        "version": 0,
                        "position": { "x": 10, "y": 13 }
                    },
                    {
                        "id": "5eedbed0-0000-4000-8000-000000000015",
                        "version": 0,
                        "position": { "x": 13, "y": 13 }
                    }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop with id "5eedbed0-0000-4000-8000-000000000014" should be stored at 10, 13
        And the crop with id "5eedbed0-0000-4000-8000-000000000015" should be stored at 13, 13

    Scenario: A batch cannot move a crop onto the cell of another
        Given a crop with id "5eedbed0-0000-4000-8000-000000000016" sown on "2026-03-01" exists in the bed at 10, 10
        And a crop with id "5eedbed0-0000-4000-8000-000000000017" sown on "2026-03-01" exists in the bed at 13, 10
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "5eedbed0-0000-4000-8000-000000000017",
                        "version": 0,
                        "position": { "x": 10, "y": 10 }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the crop with id "5eedbed0-0000-4000-8000-000000000017" should be stored at 13, 10
        And the bed stored version should be 0

    Scenario: A crop without a position is accepted
        Given a crop sown on "2026-03-01" exists in the bed at 10, 10
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "5eedbed0-0000-4000-8000-000000000006",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should not have the fields "position"

    Scenario Outline: A crop placed in a seedbed starts as seeded unless told otherwise (<sent>)
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "5eedbed0-0000-4000-8000-000000000007",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01"<sent>
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "<status>" for field "growthStatus"

        Examples:
            | sent                        | status  |
            |                             | seeded  |
            | , "growthStatus": "growing" | growing |

    Scenario Outline: Crops placed in a batch in a seedbed start as seeded unless told otherwise (<sent>)
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "5eedbed0-0000-4000-8000-000000000008",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01"<sent>
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "<status>" for field "0.growthStatus"

        Examples:
            | sent                        | status  |
            |                             | seeded  |
            | , "growthStatus": "growing" | growing |

    Scenario: A removed crop frees its cell
        Given a removed crop with id "5eedbed0-0000-4000-8000-000000000018" exists in the bed
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "5eedbed0-0000-4000-8000-000000000009",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 30, "y": 30 }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crop with id "5eedbed0-0000-4000-8000-000000000009" should be stored at 30, 30
