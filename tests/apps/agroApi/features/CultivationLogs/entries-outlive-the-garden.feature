@cultivation-log
Feature: The cultivation log outlives what it talks about
    As a gardener
    I want what I wrote down to stay as I wrote it
    So that the history of my garden survives moves, removals and deletions

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "Raised" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-01" grows in bed "Raised" at 50, 50
        And a growing crop "c2" sown on "2026-03-01" grows in bed "Raised" at 20, 20
        And the cultivation log holds entries about the bed "Raised" and about the crop "c1", alone and in a set with "c2"

    Scenario: Moving a crop to another bed leaves its entries as they were
        Given a raised_bed bed "Other" of 100 by 100 cm exists in location "Garden"
        When I transplant the crops "c1" on "2026-04-15" to bed "Other" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        When the domain event consumers process staged events until none remain
        Then the stored crop "c1" should be in bed "Other" at 50, 50
        And every seeded cultivation log entry should be as it was
        When I send a GET user request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the entries of the cultivation log page should hold bedName "Raised" and cropsSnapshot for "c1"

    Scenario: Removing a crop leaves its entries as they were
        Given I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested&endedAt=2026-09-15"
        Then the response status code should be 204
        And response matches OpenAPI contract
        When the domain event consumers process staged events until none remain
        Then the stored crop "c1" should be removed with reason "harvested", end day "2026-09-15" and growth status "harvested"
        And the cultivation log should be unchanged since it was seeded

    Scenario: Deleting a bed leaves the entries about it and its crops as they were
        Given I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/beds/<Raised>"
        Then the response status code should be 204
        And response matches OpenAPI contract
        When the domain event consumers process staged events until none remain
        Then the stored crop "c1" should have been removed with its bed
        And the cultivation log should be unchanged since it was seeded
        When I send a GET user request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the entries of the cultivation log page should hold bedName "Raised" and cropsSnapshot for "c1"

    Scenario: Deleting a location leaves the entries about its beds and crops as they were
        Given I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/locations/<Garden>"
        Then the response status code should be 204
        And response matches OpenAPI contract
        When the domain event consumers process staged events until none remain
        Then the bed "Raised" should be deleted at the deletion instant of location "Garden"
        And the crops of bed "Raised" should be retired at the deletion instant of location "Garden"
        And the cultivation log should be unchanged since it was seeded

    Scenario: Retiring the plant of a bed harvest leaves the entry as it was
        Given I use If-Match '"0"'
        When I send a DELETE admin request to "/api/v1/plants/<plantId>"
        Then the response status code should be 204
        And response matches OpenAPI contract
        And the stored plant has status "DELETED"
        And the cultivation log should be unchanged since it was seeded

    Scenario: Recording work for a crop in a deleted bed succeeds and resolves the historical bed name
        Given a raised_bed bed "Other" of 100 by 100 cm exists in location "Garden"
        When I transplant the crops "c1" on "2026-04-15" to bed "Other" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        Given I use If-Match '"1"'
        When I send a DELETE user request to "/api/v1/beds/<Raised>"
        Then the response status code should be 204
        When I send a POST user request to "/api/v1/cultivation-log-entries" with body
            """
            {
              "id": "7c000000-0000-4000-8000-000000000099",
              "scope": "instance",
              "plantInstanceId": "<c1>",
              "type": "watering",
              "date": "2026-04-10",
              "details": { "amountLiters": 5 }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "Raised" for field "bedName"
