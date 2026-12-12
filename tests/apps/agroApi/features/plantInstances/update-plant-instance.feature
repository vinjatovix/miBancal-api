Feature: Update Plant Instance (Crop)
    As a gardener
    I want to update crop details or move it within a bed
    So that I can track growth status changes and layout changes with concurrency protection

    Scenario: Update non-spatial attributes of a crop
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "growthStatus": "growing",
                "variety": "Cherry Roma",
                "notes": "Looking healthy"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the bed stored version should be 0

    Scenario: A crop that died is marked dead
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "growthStatus": "dead"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should hold "dead" as "growthStatus"

    Scenario: A crop marked dead by mistake grows again
        Given a family exists
        And a plant exists
        And a bed exists
        And a dead crop exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "growthStatus": "growing"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should hold "growing" as "growthStatus"

    Scenario: Sending null clears variety and notes
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with variety and notes exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "variety": null,
                "notes": null
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the stored crop should not have the fields "variety,notes"

    Scenario: Move a crop to new coordinates increments the bed version
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "position": {
                    "x": 80,
                    "y": 80
                }
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the bed stored version should be 1

    Scenario: Moving a crop into collision returns 409 conflict
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed at 30, 30
        And a crop exists in the bed at 70, 70
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "position": {
                    "x": 32,
                    "y": 32
                }
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the bed stored version should be 0

    Scenario: Move a crop near a neighbor without overlapping vital circles returns 200
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed at 30, 30
        And a crop exists in the bed at 70, 70
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "position": {
                    "x": 50,
                    "y": 50
                }
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the bed stored version should be 1
        And the crop should be stored at 50, 50

    Scenario: Moving the only crop in a bed never collides with itself
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "position": {
                    "x": 31,
                    "y": 31
                }
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the bed stored version should be 1
        And the crop should be stored at 31, 31

    Scenario: Update with stale If-Match returns 412 Precondition Failed
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        And I use If-Match '"999"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "growthStatus": "harvested"
            }
            """
        Then the response status code should be 412
        And response matches OpenAPI contract

    Scenario: Update without If-Match returns 428 Precondition Required
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "growthStatus": "harvested"
            }
            """
        Then the response status code should be 428
        And response matches OpenAPI contract

    Scenario: Updating a non-existent crop returns 404
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/99999999-9999-4999-9999-999999999999" with body
            """
            {
                "growthStatus": "harvested"
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Correcting the sowing day raises the crop version and leaves the bed alone
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567860" sown on "2026-03-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2026-03-01"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the response body matches "2026-03-01" for field "sownAt"
        And the stored crop should hold "2026-03-01" as "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567860" should be at version 1
        And the bed stored version should be 0

    Scenario: Sending the sowing day the crop already holds changes nothing
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567861" sown on "2026-03-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2026-03-10"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"0"'
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567861" should be at version 0
        And the bed stored version should be 0

    Scenario: Correcting the sowing day to a planned day in the future is accepted
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567862" sown on "2026-03-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2027-06-05"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should hold "2027-06-05" as "sownAt"

    Scenario Outline: An update with a sowing day the server does not accept leaves the crop unchanged (<body>)
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567863" sown on "2026-03-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            <body>
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "<field>"
        And the stored crop should hold "2026-03-10" as "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567863" should be at version 0

        Examples:
            | body                                | field          |
            | { "sownAt": null }                  | sownAt         |
            | { "sownAt": "2026-03-01T08:00:00Z" } | sownAt         |
            | { "sownAt": "2026-02-30" }          | sownAt         |
            | { "transplantedAt": "2026-04-01" }  | transplantedAt |
            | { "transplants": [] }               | transplants    |

    Scenario: A sowing day later than the first transplant is refused even before the latest one
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567865" sown on "2026-03-01" and transplanted on the days "2026-04-01,2026-05-01" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2026-04-10"
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "sownAt"
        And the stored crop should hold "2026-03-01" as "sownAt"

    Scenario: A sowing day on the first transplant is accepted
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567866" sown on "2026-03-01" and transplanted on the days "2026-04-01,2026-05-01" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2026-04-01"
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should hold "2026-04-01" as "sownAt"

    Scenario: Correcting the sowing day without If-Match returns 428 Precondition Required
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567864" sown on "2026-03-10" exists in the bed at 30, 30
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2026-03-01"
            }
            """
        Then the response status code should be 428
        And response matches OpenAPI contract
        And the stored crop should hold "2026-03-10" as "sownAt"

    Scenario: Correcting the sowing day with a stale If-Match returns 412 Precondition Failed
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567865" sown on "2026-03-10" exists in the bed at 30, 30
        And I use If-Match '"7"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2026-03-01"
            }
            """
        Then the response status code should be 412
        And response matches OpenAPI contract
        And the stored crop should hold "2026-03-10" as "sownAt"

    Scenario: The germination day of a seed is set without changing its growth status
        Given a family exists
        And a plant exists
        And a bed exists
        And a seeded crop exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "germinatedAt": "2026-03-09" }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should hold "2026-03-09" as "germinatedAt"
        And the stored crop should hold "seeded" as "growthStatus"

    Scenario: A germination day that is already recorded is cleared
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop that germinated on "2026-03-09" exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "germinatedAt": null }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop should hold no "germinatedAt"

    Scenario Outline: A germination day is refused when <case>
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "germinatedAt": "<day>" }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "germinatedAt"

        Examples:
            | case                              | day        |
            | it comes before the sowing        | 2026-02-20 |
            | it has not started anywhere yet   | 2999-01-01 |

    Scenario: A sowing day moved past the germination day is refused on the sowing day
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop that germinated on "2026-03-09" exists in the bed
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "sownAt": "2026-03-12" }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "sownAt"
