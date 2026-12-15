Feature: Place a Crop in a Bed
    As a gardener
    I want to place a crop of a plant into a bed at coordinates
    So that I can track my plantings spatially and prevent invalid overlaps

    Scenario: Successfully place a crop in a bed
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567890",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 50,
                    "y": 50
                },
                "growthStatus": "planted",
                "variety": "Roma",
                "notes": "Testing placement"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response crop should be active
        And the response ETag should match the body version
        And the bed stored version should be 1

    Scenario: Placing a crop that is already dead records it as dead
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567891",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "growthStatus": "dead"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567891" should hold "dead" as "growthStatus"

    Scenario: Placing a crop without a position skips the spatial checks
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed at 50, 50
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567895",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should hold exactly the fields "id,userId,bedId,plantId,growthStatus,instanceStatus,sownAt,metadata,version"

    Scenario: Placing a crop outside bed boundaries returns a 409 conflict
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567891",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 9999,
                    "y": 9999
                }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the bed stored version should be 0

    Scenario: Placing a crop colliding with an existing crop returns a 409 conflict
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed at 50, 50
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567892",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 52,
                    "y": 52
                }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the bed stored version should be 0

    Scenario: Placing a crop for a non-existent plant returns a 404
        Given a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567893",
                "bedId": "<bedId>",
                "plantId": "99999999-9999-4999-9999-999999999999",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 20,
                    "y": 20
                }
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Placing a crop in a bed belonging to another user returns a 404
        Given a family exists
        And a plant exists
        And a bed exists for another user
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567894",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 20,
                    "y": 20
                }
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Placing a crop in a soft-deleted bed returns a 404
        Given a family exists
        And a plant exists
        And a soft-deleted bed exists for the current user
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678b1",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 20,
                    "y": 20
                }
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c12345678b1"

    Scenario: Placing crops whose vital circles only touch is accepted (reported real case)
        Given a family exists
        And a bed exists
        And a crop of a plant with min spacing 50 exists in the bed at 50, 50
        And a plant with min spacing 30 exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678a0",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 90.32,
                    "y": 50
                }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response crop should be active
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c12345678a0" should be stored at 90.32, 50
        And the bed stored version should be 1

    Scenario: Placing crops exactly at the sum of their vital radii is accepted
        Given a family exists
        And a bed exists
        And a crop of a plant with min spacing 50 exists in the bed at 50, 50
        And a plant with min spacing 30 exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678a1",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 90,
                    "y": 50
                }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response crop should be active
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c12345678a1" should be stored at 90, 50
        And the bed stored version should be 1

    Scenario: Placing a crop whose vital circle overlaps a neighbor returns a 409 conflict
        Given a family exists
        And a bed exists
        And a crop of a plant with min spacing 50 exists in the bed at 50, 50
        And a plant with min spacing 30 exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678a2",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 89,
                    "y": 50
                }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c12345678a2"
        And the bed stored version should be 0

    Scenario: Placing a crop near the bed border lets its vital circle overflow
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678a3",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 1,
                    "y": 1
                }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response crop should be active
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c12345678a3" should be stored at 1, 1
        And the bed stored version should be 1

    Scenario: Placing a crop with an id already used by another user's crop returns a 409
        Given a family exists
        And a plant exists
        And a bed exists for another user
        And a crop exists in the bed at 10, 10
        And a bed exists
        And I record the current bed
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "<cropId>",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 20,
                    "y": 20
                }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the crop should not belong to the current bed
        And the bed should be unchanged

    Scenario: Placing a crop records the sowing day it was sent with
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c0",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "2026-03-01" for field "sownAt"
        And the response body should not have the fields "transplantedAt,plantedAt"
        And a GET user request to "/api/v1/plant-instances/e7b0e1b2-5f11-4a12-8e12-9c12345678c0" should return a body containing
            """
            {
                "sownAt": "2026-03-01"
            }
            """

    Scenario: Placing a crop with a planned sowing day in the future is accepted
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c1",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2027-06-05"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "2027-06-05" for field "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c12345678c1" should hold "2027-06-05" as "sownAt"

    Scenario: Placing a crop without a sowing day is refused
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c2",
                "bedId": "<bedId>",
                "plantId": "<plantId>"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "sownAt"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c12345678c2"

    Scenario Outline: Placing a crop with a date the server does not accept is refused (<field>)
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c3",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "<field>": "2026-03-01"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "<field>"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c12345678c3"

        Examples:
            | field          |
            | plantedAt      |
            | transplantedAt |
            | transplants    |

    Scenario Outline: Placing a crop with a sowing day that is not a calendar day is refused (<sownAt>)
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c4",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "<sownAt>"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "sownAt"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c12345678c4"

        Examples:
            | sownAt               |
            | 2026-03-01T08:00:00Z |
            | 2026-02-30           |

    Scenario: Placing a crop closer than its spacing in a typed garden bed returns a 409 conflict
        Given a family exists
        And a bed exists with type "raised_bed"
        And a crop of a plant with min spacing 50 exists in the bed at 50, 50
        And a plant with min spacing 30 exists
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c5",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01",
                "position": {
                    "x": 53,
                    "y": 50
                }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c12345678c5"
        And the bed stored version should be 0

    Scenario Outline: A crop placed without a growth status in a garden bed starts as planted (<bed>)
        Given a family exists
        And a plant exists
        And <bed>
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c6",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-01"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "planted" for field "growthStatus"

        Examples:
            | bed                                  |
            | a bed exists                         |
            | a bed exists with type "in_ground"   |

    Scenario Outline: Crops placed in a batch without a growth status in a garden bed start as planted (<bed>)
        Given a family exists
        And a plant exists
        And <bed>
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c12345678c7",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01"
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "planted" for field "0.growthStatus"

        Examples:
            | bed                                  |
            | a bed exists                         |
            | a bed exists with type "container"   |
