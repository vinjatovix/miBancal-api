@plantInstances @boughtSeedling
Feature: Record the planting day of bought seedlings
    As a gardener who buys seedlings at a nursery
    I want to record both the day the seedling was sown and the day I planted it
    So that its growth counts from the real sowing day and its bed history starts when I planted it

    Background:
        Given a family exists
        And a plant exists
        And a bed exists

    # Placing bought seedlings

    Scenario: A bought seedling keeps its sowing day and its planting day
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000001",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10" }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "sownAt": "2026-03-25",
                "growthStatus": "planted",
                "boughtSeedling": { "plantedAt": "2026-05-10" }
            }
            """
        And the response body should not have the fields "boughtSeedling.sownAtEstimated"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000001" should hold "2026-05-10" as "boughtSeedling.plantedAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000001" should hold "2026-03-25" as "sownAt"

    Scenario: A guessed sowing day is returned as estimated
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000002",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10", "sownAtEstimated": true }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "boughtSeedling": { "plantedAt": "2026-05-10", "sownAtEstimated": true } }
            """

    Scenario: A recorded sowing day stores no estimated flag
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000003",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10", "sownAtEstimated": false }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "boughtSeedling": { "plantedAt": "2026-05-10" } }
            """
        And the response body should not have the fields "boughtSeedling.sownAtEstimated"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000003" should hold "2026-05-10" as "boughtSeedling.plantedAt"
        And the stored crop with id "b0d5eed1-0000-4000-8000-000000000003" should not have the fields "boughtSeedling.sownAtEstimated"

    Scenario: A crop sown in place returns no bought-seedling record
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000004",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25"
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should not have the fields "boughtSeedling"
        And the stored crop with id "b0d5eed1-0000-4000-8000-000000000004" should not have the fields "boughtSeedling"

    Scenario: A bought seedling placed in a seedbed starts as planted
        Given a bed exists with type "seedbed"
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000005",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10" }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body matches "planted" for field "growthStatus"

    Scenario: A batch keeps the origin and days of each crop
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000006",
                        "plantId": "<plantId>",
                        "sownAt": "2026-05-10"
                    },
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000007",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-25",
                        "boughtSeedling": { "plantedAt": "2026-05-01" }
                    },
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000008",
                        "plantId": "<plantId>",
                        "sownAt": "2026-04-01",
                        "boughtSeedling": { "plantedAt": "2026-05-10", "sownAtEstimated": true }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the stored crop with id "b0d5eed1-0000-4000-8000-000000000006" should not have the fields "boughtSeedling"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000007" should hold "2026-05-01" as "boughtSeedling.plantedAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000008" should hold "2026-05-10" as "boughtSeedling.plantedAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000008" should hold "2026-04-01" as "sownAt"

    Scenario: A sowing day after the planting day is refused
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000009",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-05-11",
                "boughtSeedling": { "plantedAt": "2026-05-10" }
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "sownAt"
        And no crop should be stored with id "b0d5eed1-0000-4000-8000-000000000009"
        And the bed stored version should be 0

    Scenario: A bought-seedling record without a planting day is refused
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-00000000000a",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25",
                "boughtSeedling": { "sownAtEstimated": true }
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "boughtSeedling.plantedAt"

    Scenario: A batch item without a planting day is refused naming the item
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "b0d5eed1-0000-4000-8000-00000000000b",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-25",
                        "boughtSeedling": {}
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.0.boughtSeedling.plantedAt"

    # Reading bought seedlings

    Scenario: Reading a bought seedling returns its record
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000010" with an estimated sowing day "2026-03-25" and planted on "2026-05-10" exists in the bed at 30, 30
        When I send a GET user request to "/api/v1/plant-instances/<cropId>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10", "sownAtEstimated": true }
            }
            """

    Scenario: Listing crops returns the record of a bought seedling
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000011" sown on "2026-03-25" and planted on "2026-05-10" exists in the bed at 30, 30
        When I send a GET user request to "/api/v1/plant-instances"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "data": [
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000011",
                        "boughtSeedling": { "plantedAt": "2026-05-10" }
                    }
                ]
            }
            """

    Scenario: Reading a bed with its crops returns the record of a bought seedling
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000012" sown on "2026-03-25" and planted on "2026-05-10" exists in the bed at 30, 30
        When I send a GET user request to "/api/v1/beds/<bedId>?include=plantInstances"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "plantInstances": [
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000012",
                        "boughtSeedling": { "plantedAt": "2026-05-10" }
                    }
                ]
            }
            """

    # Correcting existing crops

    Scenario: An ordinary crop becomes a bought seedling and leaves the bed alone
        Given a crop with id "b0d5eed1-0000-4000-8000-000000000020" sown on "2026-05-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            {
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10" }
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response should have ETag '"1"'
        And the response body should contain
            """
            {
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10" }
            }
            """
        And the crop with id "b0d5eed1-0000-4000-8000-000000000020" should be at version 1
        And the bed stored version should be 0

    Scenario: Correcting only the planting day keeps the sowing day and the origin
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000021" with an estimated sowing day "2026-03-25" and planted on "2026-05-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": { "plantedAt": "2026-05-12" } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            {
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-12", "sownAtEstimated": true }
            }
            """
        And the stored crop should hold "2026-05-12" as "boughtSeedling.plantedAt"

    Scenario: Clearing the record keeps the sowing day
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000022" sown on "2026-03-25" and planted on "2026-05-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": null }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body matches "2026-03-25" for field "sownAt"
        And the response body should not have the fields "boughtSeedling"
        And the stored crop should not have the fields "boughtSeedling"

    Scenario: Clearing the record with a new sowing day gives an ordinary crop sown that day
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000023" sown on "2026-03-25" and planted on "2026-05-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": null, "sownAt": "2026-05-10" }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body matches "2026-05-10" for field "sownAt"
        And the response body should not have the fields "boughtSeedling"
        And the stored crop should hold "2026-05-10" as "sownAt"

    Scenario: Resetting the estimated flag removes it from the crop
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000024" with an estimated sowing day "2026-03-25" and planted on "2026-05-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": { "sownAtEstimated": false } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "boughtSeedling": { "plantedAt": "2026-05-10" } }
            """
        And the response body should not have the fields "boughtSeedling.sownAtEstimated"
        And the stored crop should not have the fields "boughtSeedling.sownAtEstimated"
        And the stored crop should hold "2026-05-10" as "boughtSeedling.plantedAt"

    Scenario: A planting day after the first transplant is refused
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000025" sown on "2026-03-25", planted on "2026-05-10" and transplanted on "2026-05-20" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": { "plantedAt": "2026-05-21" } }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "boughtSeedling.plantedAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000025" should be at version 0

    Scenario: Converting a crop without a planting day is refused
        Given a crop with id "b0d5eed1-0000-4000-8000-000000000026" sown on "2026-05-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "sownAt": "2026-03-25", "boughtSeedling": { "sownAtEstimated": true } }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "boughtSeedling.plantedAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000026" should be at version 0
        And the stored crop should hold "2026-05-10" as "sownAt"

    Scenario: An empty record sent to a crop sown in place is refused
        Given a crop with id "b0d5eed1-0000-4000-8000-000000000027" sown on "2026-05-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": {} }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "boughtSeedling.plantedAt"
        And the stored crop should not have the fields "boughtSeedling"

    Scenario: A batch update converts each crop with its own days
        Given a crop with id "b0d5eed1-0000-4000-8000-000000000028" sown on "2026-05-10" exists in the bed at 20, 20
        And a crop with id "b0d5eed1-0000-4000-8000-000000000029" sown on "2026-05-12" exists in the bed at 60, 60
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000028",
                        "version": 0,
                        "sownAt": "2026-03-25",
                        "boughtSeedling": { "plantedAt": "2026-05-10" }
                    },
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000029",
                        "version": 0,
                        "sownAt": "2026-04-01",
                        "boughtSeedling": { "plantedAt": "2026-05-12", "sownAtEstimated": true }
                    }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop with id "b0d5eed1-0000-4000-8000-000000000028" should hold "2026-05-10" as "boughtSeedling.plantedAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000028" should hold "2026-03-25" as "sownAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000029" should hold "2026-05-12" as "boughtSeedling.plantedAt"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000029" should hold "2026-04-01" as "sownAt"

    # Nursery of bought seedlings

    Scenario: A bought seedling keeps the nursery where it was bought
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000030",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "  Vivero del barrio " }
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "Vivero del barrio" } }
            """
        And the crop with id "b0d5eed1-0000-4000-8000-000000000030" should hold "Vivero del barrio" as "boughtSeedling.nursery"

    Scenario: A batch keeps the nursery of each crop
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000031",
                        "plantId": "<plantId>",
                        "position": { "x": 20, "y": 20 },
                        "sownAt": "2026-03-25",
                        "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "Vivero del barrio" }
                    },
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000032",
                        "plantId": "<plantId>",
                        "position": { "x": 60, "y": 60 },
                        "sownAt": "2026-03-25",
                        "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "Semillas Ana" }
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crop with id "b0d5eed1-0000-4000-8000-000000000031" should hold "Vivero del barrio" as "boughtSeedling.nursery"
        And the crop with id "b0d5eed1-0000-4000-8000-000000000032" should hold "Semillas Ana" as "boughtSeedling.nursery"

    Scenario: Correcting only the planting day keeps the nursery
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000033" sown on "2026-03-25", planted on "2026-05-10" and bought at "Vivero del barrio" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": { "plantedAt": "2026-05-12" } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "boughtSeedling": { "plantedAt": "2026-05-12", "nursery": "Vivero del barrio" } }
            """
        And the stored crop should hold "Vivero del barrio" as "boughtSeedling.nursery"

    Scenario: Clearing only the nursery keeps the rest of the record
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000034" sown on "2026-03-25", planted on "2026-05-10" and bought at "Vivero del barrio" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": { "nursery": null } }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "boughtSeedling": { "plantedAt": "2026-05-10" } }
            """
        And the response body should not have the fields "boughtSeedling.nursery"
        And the stored crop should not have the fields "boughtSeedling.nursery"

    Scenario: Clearing the record clears its nursery too
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000035" sown on "2026-03-25", planted on "2026-05-10" and bought at "Vivero del barrio" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a PATCH user request to "/api/v1/plant-instances/<cropId>" with body
            """
            { "boughtSeedling": null }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should not have the fields "boughtSeedling"
        And the stored crop should not have the fields "boughtSeedling"

    Scenario: A nursery name that is too long is refused
        When I send a POST user request to "/api/v1/plant-instances" with body
            """
            {
                "id": "b0d5eed1-0000-4000-8000-000000000036",
                "bedId": "<bedId>",
                "plantId": "<plantId>",
                "sownAt": "2026-03-25",
                "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv" }
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "boughtSeedling.nursery"
        And no crop should be stored with id "b0d5eed1-0000-4000-8000-000000000036"

    Scenario: A batch with a blank nursery name is refused naming the item and stores nothing
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000037",
                        "plantId": "<plantId>",
                        "position": { "x": 20, "y": 20 },
                        "sownAt": "2026-03-25",
                        "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "Vivero del barrio" }
                    },
                    {
                        "id": "b0d5eed1-0000-4000-8000-000000000038",
                        "plantId": "<plantId>",
                        "position": { "x": 60, "y": 60 },
                        "sownAt": "2026-03-25",
                        "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "   " }
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.1.boughtSeedling.nursery"
        And no crop should be stored with id "b0d5eed1-0000-4000-8000-000000000037"
        And no crop should be stored with id "b0d5eed1-0000-4000-8000-000000000038"

    Scenario: Reading a bought seedling returns its nursery
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-000000000039" sown on "2026-03-25", planted on "2026-05-10" and bought at "Vivero del barrio" exists in the bed at 30, 30
        When I send a GET user request to "/api/v1/plant-instances/<cropId>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "id": "b0d5eed1-0000-4000-8000-000000000039", "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "Vivero del barrio" } }
            """

    Scenario: Listing crops returns the nursery of a bought seedling
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-00000000003a" sown on "2026-03-25", planted on "2026-05-10" and bought at "Vivero del barrio" exists in the bed at 30, 30
        When I send a GET user request to "/api/v1/plant-instances"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "data": [{ "id": "b0d5eed1-0000-4000-8000-00000000003a", "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "Vivero del barrio" } }] }
            """

    Scenario: Reading a bed with its crops returns the nursery of a bought seedling
        Given a bought seedling with id "b0d5eed1-0000-4000-8000-00000000003b" sown on "2026-03-25", planted on "2026-05-10" and bought at "Vivero del barrio" exists in the bed at 30, 30
        When I send a GET user request to "/api/v1/beds/<bedId>?include=plantInstances"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "plantInstances": [{ "id": "b0d5eed1-0000-4000-8000-00000000003b", "boughtSeedling": { "plantedAt": "2026-05-10", "nursery": "Vivero del barrio" } }] }
            """

    # Transplanting bought seedlings

    Scenario: A transplant before the planting day is refused
        Given a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "Nursery corner" of 100 by 100 cm exists in location "Garden"
        And a raised_bed bed "Raised" of 100 by 100 cm exists in location "Garden"
        And a bought seedling "tomato" sown on "2026-03-25" and planted on "2026-05-10" grows in bed "Nursery corner" at 50, 50
        When I transplant the crops "tomato" on "2026-05-09" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "transplantedAt"
        And the stored crops "tomato" should still be in bed "Nursery corner" at version 0

    Scenario: A transplant on the planting day is accepted
        Given a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "Nursery corner" of 100 by 100 cm exists in location "Garden"
        And a raised_bed bed "Raised" of 100 by 100 cm exists in location "Garden"
        And a bought seedling "tomato" sown on "2026-03-25" and planted on "2026-05-10" grows in bed "Nursery corner" at 50, 50
        When I transplant the crops "tomato" on "2026-05-10" to bed "Raised" in a row from 50, 50 every 10 cm
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response crop "tomato" should hold "2026-05-10" as "transplantedAt"
