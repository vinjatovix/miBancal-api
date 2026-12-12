@plantInstances @spatial @bed-shape
Feature: Crops are kept inside the real circle of a round bed
    As a gardener with round beds and pots
    I want crops to fit only where the bed really is
    So that nothing is planted in the empty corners of a pot

    Background:
        Given a family exists
        And a plant with min spacing 10 exists

    Scenario Outline: A crop is placed in a round bed where there is ground
        Given a round bed of 100 cm exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567801",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": <x>, "y": <y> }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

        Examples:
            | x   | y  |
            | 50  | 50 |
            | 100 | 50 |
            | 50  | 0  |
            | 85  | 85 |

    Scenario: A crop in the corner of a round bed is refused
        Given a round bed of 100 cm exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567802",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 5, "y": 5 }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "bounds" for field "errors.conflictType"
        And the response body matches "(5, 5)" for field "errors.coordinates"
        And the response body matches "100x100" for field "errors.bedBounds"
        And the bed stored version should be 0
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567802"

    Scenario: A crop in a square bed still fits in its corner
        Given a bed of 100 by 100 cm exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567803",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 5, "y": 5 }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

    Scenario: A batch with a crop in the corner of a round bed is refused as a whole
        Given a round bed of 100 cm exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567804",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": { "x": 50, "y": 50 }
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567805",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": { "x": 95, "y": 95 }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "bounds" for field "errors.conflictType"
        And the response body matches "1" for field "errors.itemIndex"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567804"

    Scenario: A crop moved to the corner of a round bed is refused
        Given a round bed of 100 cm exists
        And a crop exists in the bed at 50, 50
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "position": { "x": 5, "y": 95 } }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "bounds" for field "errors.conflictType"
        And the crop should be stored at 50, 50

    Scenario: Crops of a batch moved inside a round bed are accepted
        Given a round bed of 100 cm exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567806" and version 0 exists in the bed at 50, 50
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567806",
                        "version": 0,
                        "position": { "x": 90, "y": 50 }
                    }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567806" should be stored at 90, 50

    Scenario: A round seedbed takes crops close together but not in the corner
        Given a round bed of 100 cm exists with type "seedbed"
        And a crop exists in the bed at 50, 50
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567807",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 53, "y": 50 }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

    Scenario: A round seedbed refuses a crop in the corner
        Given a round bed of 100 cm exists with type "seedbed"
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567808",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": { "x": 2, "y": 2 }
            }
            """
        Then the response status code should be 409
        And the response body matches "bounds" for field "errors.conflictType"
        And response matches OpenAPI contract
