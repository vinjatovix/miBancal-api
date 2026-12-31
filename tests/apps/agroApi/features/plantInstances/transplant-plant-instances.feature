@plantInstances @transplant
Feature: Transplant crops between beds and locations
    As a gardener who sows at home and plants out in the garden
    I want to move my seedlings to other beds in one request
    So that each crop keeps its sowing day and records where it has grown

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Home" exists
        And a location named "Garden" exists
        And a seedbed bed "Tray" of 60 by 40 cm exists in location "Home"
        And a raised_bed bed "Raised" of 100 by 100 cm exists in location "Garden"

    # Moving seedlings to the garden

    Scenario: Eight seedlings move from a home seedbed to a garden bed
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        And a seeded crop "c2" sown on "2026-03-01" grows in bed "Tray" at 10, 5
        And a seeded crop "c3" sown on "2026-03-01" grows in bed "Tray" at 15, 5
        And a seeded crop "c4" sown on "2026-03-01" grows in bed "Tray" at 20, 5
        And a seeded crop "c5" sown on "2026-03-02" grows in bed "Tray" at 5, 10
        And a seeded crop "c6" sown on "2026-03-02" grows in bed "Tray" at 10, 10
        And a seeded crop "c7" sown on "2026-03-02" grows in bed "Tray" at 15, 10
        And a seeded crop "c8" sown on "2026-03-02" grows in bed "Tray" at 20, 10
        When I transplant the crops "c8,c1,c2,c3,c4,c5,c6,c7" on "2026-04-15" to bed "Raised" in a row from 6, 50 every 12 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should list the crops "c8,c1,c2,c3,c4,c5,c6,c7" in order
        And the response crop "c8" should be in bed "Raised" at 6, 50
        And the response crop "c7" should be in bed "Raised" at 90, 50
        And the response crop "c1" should hold "2026-03-01" as "sownAt"
        And the response crop "c8" should hold "2026-03-02" as "sownAt"
        And the response crop "c1" should hold "2026-04-15" as "transplantedAt"
        And the response crop "c1" should record a move from bed "Tray" in "Home" to bed "Raised" in "Garden" on "2026-04-15"
        And the stored crop "c1" should be in bed "Raised" at 18, 50
        And the bed "Tray" should hold 0 active crops
        And the bed "Raised" should hold 8 active crops

    Scenario: A seedling keeps its seed lot and its hole when planted out
        Given a seed lot exists for the current user
        And a seeded crop "seedling" sown from the seed lot in hole "1c2d3e4f-0000-4000-8000-000000000001" on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "seedling" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response crop "seedling" should come from the seed lot
        And the response crop "seedling" should hold "1c2d3e4f-0000-4000-8000-000000000001" as "holeId"

    Scenario: A seeded crop moved out of a seedbed becomes planted
        Given a seeded crop "seedling" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "seedling" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response crop "seedling" should hold "planted" as "growthStatus"
        And the stored crop "seedling" should hold "planted" as "growthStatus"

    Scenario: A growing crop keeps its growth status
        Given a growing crop "leek" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "leek" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop "leek" should hold "growing" as "growthStatus"

    Scenario: Both the origin and the target bed raise their version once
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        And a seeded crop "c2" sown on "2026-03-01" grows in bed "Tray" at 10, 5
        When I transplant the crops "c1,c2" on "2026-04-15" to bed "Raised" in a row from 20, 50 every 30 cm
        Then the response status code should be 200
        And the beds "Tray,Raised" should be stored at version 1

    # The target bed is checked as for a placement

    Scenario: A position outside the target bed is refused and nothing moves
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Raised" in a row from 150, 50 every 10 cm
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And the beds "Tray,Raised" should be stored at version 0

    Scenario: A position too close to a crop already in the target bed is refused
        Given a planted crop "resident" sown on "2026-03-01" grows in bed "Raised" at 50, 50
        And a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Raised" in a row from 53, 50 every 10 cm
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And the beds "Tray,Raised" should be stored at version 0

    Scenario: Two crops going too close to each other are refused
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        And a seeded crop "c2" sown on "2026-03-01" grows in bed "Tray" at 10, 5
        When I transplant the crops "c1,c2" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 3 cm
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the stored crops "c1,c2" should still be in bed "Tray" at version 0
        And the beds "Tray,Raised" should be stored at version 0

    Scenario: Into a seedbed only its edges and one crop per position are checked
        Given a seedbed bed "Second tray" of 60 by 40 cm exists in location "Home"
        And a seeded crop "resident" sown on "2026-03-01" grows in bed "Second tray" at 10, 10
        And a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Second tray" in a row from 13, 10 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop "c1" should hold "seeded" as "growthStatus"

    Scenario: Into a seedbed a crop at the position of another is refused
        Given a seedbed bed "Second tray" of 60 by 40 cm exists in location "Home"
        And a seeded crop "resident" sown on "2026-03-01" grows in bed "Second tray" at 10, 10
        And a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Second tray" in a row from 10, 10 every 10 cm
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0

    Scenario: A crop sent without a position moves without one
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I send a POST user request to "/api/v1/plant-instances/transplant" with body
            """
            {
                "transplantedAt": "2026-04-15",
                "items": [{ "id": "<c1>", "version": 0, "bedId": "<Raised>" }]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop "c1" should be in bed "Raised" without a position

    Scenario: Two crops swap beds in one request
        Given a raised_bed bed "Other" of 100 by 100 cm exists in location "Garden"
        And a planted crop "left" sown on "2026-03-01" grows in bed "Raised" at 50, 50
        And a planted crop "right" sown on "2026-03-01" grows in bed "Other" at 50, 50
        When I send a POST user request to "/api/v1/plant-instances/transplant" with body
            """
            {
                "transplantedAt": "2026-04-15",
                "items": [
                    { "id": "<left>", "version": 0, "bedId": "<Other>", "position": { "x": 50, "y": 50 } },
                    { "id": "<right>", "version": 0, "bedId": "<Raised>", "position": { "x": 50, "y": 50 } }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop "left" should be in bed "Other" at 50, 50
        And the stored crop "right" should be in bed "Raised" at 50, 50

    # The moves are recorded

    Scenario: A crop that was never moved has no transplant day and no history
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I send a GET user request to "/api/v1/plant-instances/<c1>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should not have the fields "transplantedAt,transplants"

    Scenario: A second move is listed after the first and becomes the transplant day
        Given a raised_bed bed "Other" of 100 by 100 cm exists in location "Garden"
        And a crop "pricked" sown on "2026-03-01" grows in bed "Raised" at 50, 50 after moves on "2026-04-01"
        When I transplant the crops "pricked" on "2026-04-20" to bed "Other" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response crop "pricked" should list its moves on the days "2026-04-01,2026-04-20"
        And the response crop "pricked" should hold "2026-04-20" as "transplantedAt"
        And the response crop "pricked" should record a move from bed "Raised" in "Garden" to bed "Other" in "Garden" on "2026-04-20"

    Scenario: A day before the latest move is refused
        Given a raised_bed bed "Other" of 100 by 100 cm exists in location "Garden"
        And a crop "pricked" sown on "2026-03-01" grows in bed "Raised" at 50, 50 after moves on "2026-04-20"
        When I transplant the crops "pricked" on "2026-04-19" to bed "Other" in a row from 50, 50 every 10 cm
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the stored crops "pricked" should still be in bed "Raised" at version 0

    Scenario: A day before the sowing day is refused
        Given a seeded crop "c1" sown on "2026-03-10" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-03-09" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0

    Scenario Outline: A move to <target> on a day that has not started is refused
        Given a planted crop "c1" sown on "2026-03-01" grows in bed "<origin>" at 5, 5
        When I transplant the crops "c1" on "2099-01-01" to bed "<target>" in a row from 20, 20 every 10 cm
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response body matches "must not be in the future" for field "errors.transplantedAt"
        And the stored crops "c1" should still be in bed "<origin>" at version 0

        Examples:
            | origin | target |
            | Tray   | Raised |
            | Raised | Tray   |

    Scenario: A move on the sowing day is accepted
        Given a seeded crop "c1" sown on "2026-04-15" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract

    Scenario: A move on the day of the latest move is accepted
        Given a raised_bed bed "Other" of 100 by 100 cm exists in location "Garden"
        And a crop "pricked" sown on "2026-03-01" grows in bed "Raised" at 50, 50 after moves on "2026-04-20"
        When I transplant the crops "pricked" on "2026-04-20" to bed "Other" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response crop "pricked" should list its moves on the days "2026-04-20,2026-04-20"

    Scenario: Every moved crop stages one transplanted event
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        And a seeded crop "c2" sown on "2026-03-01" grows in bed "Tray" at 10, 5
        When I transplant the crops "c1,c2" on "2026-04-15" to bed "Raised" in a row from 20, 50 every 30 cm
        Then the response status code should be 200
        And exactly 2 "plant-instance.transplanted" outbox records should be staged
        And a "plant-instance.transplanted" outbox record should be staged for the crop "c1" from bed "Tray" to bed "Raised" on "2026-04-15"
        And a "plant-instance.transplanted" outbox record should be staged for the crop "c2" from bed "Tray" to bed "Raised" on "2026-04-15"

    # One request, all or nothing

    Scenario: An unknown crop in a five-item request refuses the whole request
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        And a seeded crop "c2" sown on "2026-03-01" grows in bed "Tray" at 10, 5
        And a seeded crop "c3" sown on "2026-03-01" grows in bed "Tray" at 15, 5
        And a seeded crop "c4" sown on "2026-03-01" grows in bed "Tray" at 20, 5
        When I send a POST user request to "/api/v1/plant-instances/transplant" with body
            """
            {
                "transplantedAt": "2026-04-15",
                "items": [
                    { "id": "<c1>", "version": 0, "bedId": "<Raised>" },
                    { "id": "<c2>", "version": 0, "bedId": "<Raised>" },
                    { "id": "7a000000-0000-4000-8000-0000000000ff", "version": 0, "bedId": "<Raised>" },
                    { "id": "<c3>", "version": 0, "bedId": "<Raised>" },
                    { "id": "<c4>", "version": 0, "bedId": "<Raised>" }
                ]
            }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract
        And the stored crops "c1,c2,c3,c4" should still be in bed "Tray" at version 0
        And the beds "Tray,Raised" should be stored at version 0
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

    Scenario: A stale crop version refuses the whole request
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I send a POST user request to "/api/v1/plant-instances/transplant" with body
            """
            {
                "transplantedAt": "2026-04-15",
                "items": [{ "id": "<c1>", "version": 3, "bedId": "<Raised>" }]
            }
            """
        Then the response status code should be 412
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And the beds "Tray,Raised" should be stored at version 0
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

    Scenario Outline: A target bed that is <state> is not found
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        And <setup>
        When I transplant the crops "c1" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 404
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And the beds "Tray" should be stored at version 0
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

        Examples:
            | state                | setup                                     |
            | deleted              | the bed "Raised" has been deleted         |
            | of another gardener  | the bed "Raised" belongs to another user  |

    Scenario: A harvested crop cannot be transplanted
        Given a harvested crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And the beds "Tray,Raised" should be stored at version 0
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

    Scenario: A dead crop cannot be transplanted
        Given a dead crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And the beds "Tray,Raised" should be stored at version 0
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

    Scenario: The crop current bed is refused as target
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "c1" on "2026-04-15" to bed "Tray" in a row from 30, 30 every 10 cm
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And the beds "Tray" should be stored at version 0
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

    Scenario Outline: A malformed request is refused: <case>
        Given a seeded crop "c1" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I send a POST user request to "/api/v1/plant-instances/transplant" with body
            """
            <body>
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the stored crops "c1" should still be in bed "Tray" at version 0
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

        Examples:
            | case               | body                                                                                                                        |
            | duplicate crop     | { "transplantedAt": "2026-04-15", "items": [{ "id": "<c1>", "version": 0, "bedId": "<Raised>" }, { "id": "<c1>", "version": 0, "bedId": "<Raised>" }] } |
            | empty items        | { "transplantedAt": "2026-04-15", "items": [] }                                                                             |
            | missing day        | { "items": [{ "id": "<c1>", "version": 0, "bedId": "<Raised>" }] }                                                          |
            | history sent       | { "transplantedAt": "2026-04-15", "items": [{ "id": "<c1>", "version": 0, "bedId": "<Raised>", "transplants": [] }] }       |
            | growth status sent | { "transplantedAt": "2026-04-15", "items": [{ "id": "<c1>", "version": 0, "bedId": "<Raised>", "growthStatus": "planted" }] } |

    Scenario: More than 1000 crops in one request are refused
        When I transplant 1001 crops on "2026-04-15" to bed "Raised"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And exactly 0 "plant-instance.transplanted" outbox records should be staged

    # Round beds

    Scenario: A seedling is transplanted into a round pot where it fits
        Given a round bed "Pot" of 60 cm exists in location "Garden"
        And a seeded crop "seedling" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "seedling" on "2026-04-15" to bed "Pot" in a row from 30, 30 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response crop "seedling" should be in bed "Pot" at 30, 30

    Scenario: A seedling cannot be transplanted into the corner of a round pot
        Given a round bed "Pot" of 60 cm exists in location "Garden"
        And a seeded crop "seedling" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "seedling" on "2026-04-15" to bed "Pot" in a row from 4, 4 every 10 cm
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "bounds" for field "errors.conflictType"
        And the bed "Tray" should hold 1 active crops

    Scenario: Transplanting a crop automatically records a transplant entry in the cultivation log
        Given a seeded crop "seedling" sown on "2026-03-01" grows in bed "Tray" at 5, 5
        When I transplant the crops "seedling" on "2026-04-15" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        When I send a GET user request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body matches "transplant" for field "data.0.type"
        And the response body matches "<Raised>" for field "data.0.bedId"
        And the response body matches "Raised" for field "data.0.bedName"
        And the response body matches "Tray" for field "data.0.originBedName"
        And the response body matches "Garden" for field "data.0.locationName"
