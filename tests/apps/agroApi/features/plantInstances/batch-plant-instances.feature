Feature: Batch Plant Instances Operations
    As a gardener using sowing brushes and multi-selection tools
    I want to place, update, relocate, and remove plant instances in batch
    So that I can manipulate groups of crops atomically without hitting rate limits or causing partial failures

    # --------------------------------------------------------------------------
    # User Story 1: Batch Placement (POST /api/v1/plant-instances/batch)
    # --------------------------------------------------------------------------

    Scenario: Successfully place multiple crops in a bed atomically
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567801",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": {
                            "x": 20,
                            "y": 20
                        },
                        "growthStatus": "planted",
                        "variety": "Roma",
                        "notes": "Batch item 1"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567802",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": {
                            "x": 80,
                            "y": 80
                        },
                        "growthStatus": "seeded"
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response array should contain 2 items
        And the response array should contain crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567801" at 20, 20
        And the response array should contain crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567802" at 80, 80
        And the bed stored version should be 1
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567801" should be stored at 20, 20
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567802" should be stored at 80, 80

    Scenario: A batch may place crops that are already dead
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567803",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "growthStatus": "dead"
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567803" should hold "dead" as "growthStatus"

    Scenario: Internal collision within batch is rejected atomically
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567803",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": {
                            "x": 50,
                            "y": 50
                        }
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567804",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": {
                            "x": 50.5,
                            "y": 50
                        }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "internal" for field "errors.conflictType"
        And the response body matches "0" for field "errors.itemIndex"
        And the response body matches "1" for field "errors.collidingWithIndex"
        And the bed stored version should be 0
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567803"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567804"

    Scenario: Collision against existing crop in bed is rejected atomically
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567805" exists in the bed at 50, 50
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567806",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": {
                            "x": 51,
                            "y": 50
                        }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "existing" for field "errors.conflictType"
        And the response body matches "0" for field "errors.itemIndex"
        And the response body matches "e7b0e1b2-5f11-4a12-8e12-9c1234567805" for field "errors.collidingWithCropId"
        And the bed stored version should be 0
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567806"

    Scenario: Placing out-of-bounds crops in batch returns 409
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567807",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "position": {
                            "x": 9999,
                            "y": 9999
                        }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "bounds" for field "errors.conflictType"
        And the response body matches "0" for field "errors.itemIndex"
        And the bed stored version should be 0
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567807"

    # --------------------------------------------------------------------------
    # User Story 2: Batch Update & Relocation (PATCH /api/v1/plant-instances/batch)
    # --------------------------------------------------------------------------

    Scenario: Successfully update and relocate crops in batch
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567810" and version 0 exists in the bed at 20, 20
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567811" and version 0 exists in the bed at 40, 40
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567810",
                        "version": 0,
                        "position": {
                            "x": 25,
                            "y": 25
                        },
                        "growthStatus": "growing"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567811",
                        "version": 0,
                        "notes": "Batch updated"
                    }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response array should contain 2 items
        And the response array should contain crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567810" at 25, 25
        And the bed stored version should be 1
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567810" should be stored at 25, 25
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567810" should be at version 1
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567811" should be at version 1

    Scenario: Swap positions between two batch crops without self-blocking
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567812" and version 0 exists in the bed at 20, 20
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567813" and version 0 exists in the bed at 70, 70
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567812",
                        "version": 0,
                        "position": {
                            "x": 70,
                            "y": 70
                        }
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567813",
                        "version": 0,
                        "position": {
                            "x": 20,
                            "y": 20
                        }
                    }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567812" should be stored at 70, 70
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567813" should be stored at 20, 20

    Scenario: Batch update with stale version returns 412 and rolls back atomically
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567814" and version 0 exists in the bed at 20, 20
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567815" and version 2 exists in the bed at 40, 40
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567814",
                        "version": 0,
                        "position": {
                            "x": 25,
                            "y": 25
                        }
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567815",
                        "version": 1
                    }
                ]
            }
            """
        Then the response status code should be 412
        And response matches OpenAPI contract
        And the bed stored version should be 0
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567814" should be stored at 20, 20

    Scenario: Relocating crop into collision with fixed neighbor returns 409
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567816" and version 0 exists in the bed at 20, 20
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567817" and version 0 exists in the bed at 50, 50
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567816",
                        "version": 0,
                        "position": {
                            "x": 51,
                            "y": 50
                        }
                    }
                ]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "existing" for field "errors.conflictType"
        And the response body matches "0" for field "errors.itemIndex"
        And the response body matches "e7b0e1b2-5f11-4a12-8e12-9c1234567817" for field "errors.collidingWithCropId"
        And the bed stored version should be 0
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567816" should be stored at 20, 20

    Scenario: A harvested crop can be moved within its bed
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a harvested crop "c1" sown on "2026-03-01" grows in bed "North" at 20, 20
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [{ "id": "<c1>", "version": 0, "position": { "x": 60, "y": 60 } }]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop "c1" should be in bed "North" at 60, 60
        And the stored crop "c1" should hold "harvested" as "growthStatus"

    Scenario: A crop marked dead by mistake grows again in a batch
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a dead crop "c1" sown on "2026-03-01" grows in bed "North" at 20, 20
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [{ "id": "<c1>", "version": 0, "growthStatus": "growing" }]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored crop "c1" should hold "growing" as "growthStatus"

    Scenario: A harvested crop still takes its space until it is removed
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a harvested crop "c1" sown on "2026-03-01" grows in bed "North" at 50, 50
        And a growing crop "c2" sown on "2026-03-01" grows in bed "North" at 20, 20
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [{ "id": "<c2>", "version": 0, "position": { "x": 52, "y": 50 } }]
            }
            """
        Then the response status code should be 409
        And response matches OpenAPI contract
        And the response body matches "existing" for field "errors.conflictType"
        And the response body matches "0" for field "errors.itemIndex"
        And the response body matches "<c1>" for field "errors.collidingWithCropId"
        And the stored crop "c2" should be in bed "North" at 20, 20

    Scenario: A batch update with crops of two beds is refused
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-01" grows in bed "North" at 20, 20
        And a growing crop "c2" sown on "2026-03-01" grows in bed "South" at 20, 20
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    { "id": "<c1>", "version": 0, "growthStatus": "harvested" },
                    { "id": "<c2>", "version": 0, "growthStatus": "harvested" }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the stored crop "c1" should hold "growing" as "growthStatus"
        And the stored crop "c2" should hold "growing" as "growthStatus"

    # --------------------------------------------------------------------------
    # User Story 3: Batch Removal (DELETE /api/v1/plant-instances/batch)
    # --------------------------------------------------------------------------

    Scenario: Successfully remove multiple crops in batch
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567820" and version 0 exists in the bed at 20, 20
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567821" and version 0 exists in the bed at 50, 50
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567820",
                        "version": 0,
                        "reason": "harvested"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567821",
                        "version": 0,
                        "reason": "harvested"
                    }
                ]
            }
            """
        Then the response status code should be 204
        And response matches OpenAPI contract
        And the bed stored version should be 1
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567820" should be removed
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567821" should be removed
        And exactly 2 "plant-instance.removed" outbox records should be staged

    Scenario: Batch delete with stale version returns 412 and rolls back atomically
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567822" and version 0 exists in the bed at 20, 20
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567823" and version 2 exists in the bed at 50, 50
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567822",
                        "version": 0,
                        "reason": "harvested"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567823",
                        "version": 1,
                        "reason": "harvested"
                    }
                ]
            }
            """
        Then the response status code should be 412
        And response matches OpenAPI contract
        And the bed stored version should be 0
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567822" should be stored at 20, 20
        And exactly 0 "plant-instance.removed" outbox records should be staged

    Scenario: Each crop of a batch removal keeps its own reason
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
        And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
        And a growing crop "c3" sown on "2026-03-10" grows in bed "North" at 80, 20
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    { "id": "<c1>", "version": 0, "reason": "harvested", "endedAt": "2026-09-15" },
                    { "id": "<c2>", "version": 0, "reason": "dead", "endedAt": "2026-08-01" },
                    { "id": "<c3>", "version": 0, "reason": "mistake" }
                ]
            }
            """
        Then the response status code should be 204
        And the stored crop "c1" should be removed with reason "harvested", end day "2026-09-15" and growth status "harvested"
        And the stored crop "c2" should be removed with reason "dead", end day "2026-08-01" and growth status "dead"
        And the stored crop "c3" should be removed with reason "mistake", no end day and growth status "growing"
        And the beds "North" should be stored at version 1
        And exactly 3 "plant-instance.removed" outbox records should be staged

    Scenario: The seeds of a tray that did not sprout and the thinned ones are removed in one batch
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a seeded crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
        And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    { "id": "<c1>", "version": 0, "reason": "not_germinated" },
                    { "id": "<c2>", "version": 0, "reason": "thinned" }
                ]
            }
            """
        Then the response status code should be 204
        And the stored crop "c1" should be removed with reason "not_germinated", no end day and growth status "seeded"
        And the stored crop "c2" should be removed with reason "thinned", no end day and growth status "growing"

    Scenario Outline: A batch removal with an item with <case> changes nothing
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
        And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    { "id": "<c1>", "version": 0, "reason": "harvested" },
                    { "id": "<c2>", "version": 0<second> }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "<field>"
        And the bed "North" should be stored at version 0 with its crops unchanged
        And the bed "North" should hold 2 active crops
        And exactly 0 "plant-instance.removed" outbox records should be staged

        Examples:
            | case                         | second                                              | field           |
            | no reason                    |                                                     | items.1.reason  |
            | the reason of a handover     | , "reason": "handed_over"                           | items.1.reason  |
            | an end day with a mistake    | , "reason": "mistake", "endedAt": "2026-09-15"      | items.1.endedAt |
            | an end day when thinned      | , "reason": "thinned", "endedAt": "2026-09-15"      | items.1.endedAt |
            | an end day before the sowing | , "reason": "dead", "endedAt": "2026-03-09"         | items.1.endedAt |
            | an end day in the future     | , "reason": "dead", "endedAt": "2999-01-01"         | items.1.endedAt |

    Scenario: A shared end day is accepted from the latest day the selected crops entered their bed
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
        And a bought seedling "c2" sown on "2026-03-01" and planted on "2026-04-02" grows in bed "North" at 50, 20
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    { "id": "<c1>", "version": 0, "reason": "harvested", "endedAt": "2026-04-02" },
                    { "id": "<c2>", "version": 0, "reason": "harvested", "endedAt": "2026-04-02" }
                ]
            }
            """
        Then the response status code should be 204
        And the stored crop "c1" should be removed with reason "harvested", end day "2026-04-02" and growth status "harvested"
        And the stored crop "c2" should be removed with reason "harvested", end day "2026-04-02" and growth status "harvested"

    Scenario: A shared end day before the latest day the selected crops entered their bed changes nothing
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
        And a bought seedling "c2" sown on "2026-03-01" and planted on "2026-04-02" grows in bed "North" at 50, 20
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    { "id": "<c1>", "version": 0, "reason": "harvested", "endedAt": "2026-04-01" },
                    { "id": "<c2>", "version": 0, "reason": "harvested", "endedAt": "2026-04-01" }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.1.endedAt"
        And the bed "North" should be stored at version 0 with its crops unchanged
        And the bed "North" should hold 2 active crops

    Scenario: A batch removal with crops of two beds is refused
        Given a family exists
        And a plant with min spacing 10 exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
        And a growing crop "c1" sown on "2026-03-01" grows in bed "North" at 20, 20
        And a growing crop "c2" sown on "2026-03-01" grows in bed "South" at 20, 20
        When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    { "id": "<c1>", "version": 0, "reason": "dead" },
                    { "id": "<c2>", "version": 0, "reason": "dead" }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the bed "North" should hold 1 active crops
        And the bed "South" should hold 1 active crops

    # --------------------------------------------------------------------------
    # User Story 4: Volume & Boundary Constraints
    # --------------------------------------------------------------------------

    Scenario: Empty items array is rejected with 400
        Given a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": []
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

    Scenario: Duplicate item IDs within batch is rejected with 400
        Given a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567830",
                        "plantId": "e7b0e1b2-5f11-4a12-8e12-9c1234567831",
                        "sownAt": "2026-03-01"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567830",
                        "plantId": "e7b0e1b2-5f11-4a12-8e12-9c1234567831",
                        "sownAt": "2026-03-01"
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

    # --------------------------------------------------------------------------
    # Sowing days
    # --------------------------------------------------------------------------

    Scenario: Each crop of a batch keeps its own sowing day
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567850",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567851",
                        "plantId": "<plantId>",
                        "sownAt": "2027-04-15"
                    }
                ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567850" should hold "2026-03-01" as "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567851" should hold "2027-04-15" as "sownAt"

    Scenario: A batch with an item without a sowing day stores none of its crops
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567852",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567853",
                        "plantId": "<plantId>"
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.1.sownAt"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567852"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567853"
        And the bed stored version should be 0

    Scenario: A batch with a bought seedling sown after its planting day stores none of its crops
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567860",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567861",
                        "plantId": "<plantId>",
                        "sownAt": "2026-05-11",
                        "boughtSeedling": {
                            "plantedAt": "2026-05-10"
                        }
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.1.sownAt"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567860"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567861"
        And the bed stored version should be 0

    Scenario: A batch update corrects the sowing day of each crop
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567854" sown on "2026-03-10" exists in the bed at 20, 20
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567855" sown on "2026-03-10" exists in the bed at 60, 60
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567854",
                        "version": 0,
                        "sownAt": "2026-03-01"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567855",
                        "version": 0,
                        "sownAt": "2026-03-05"
                    }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567854" should hold "2026-03-01" as "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567855" should hold "2026-03-05" as "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567854" should be at version 1
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567855" should be at version 1
        And the bed stored version should be 1

    Scenario: A batch update that sows a bought seedling after its planting day changes no crop
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567862" sown on "2026-03-10" exists in the bed at 20, 20
        And a bought seedling with id "e7b0e1b2-5f11-4a12-8e12-9c1234567863" sown on "2026-03-25" and planted on "2026-05-10" exists in the bed at 60, 60
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567862",
                        "version": 0,
                        "sownAt": "2026-03-01"
                    },
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567863",
                        "version": 0,
                        "sownAt": "2026-05-11"
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.1.sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567862" should hold "2026-03-10" as "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567863" should hold "2026-03-25" as "sownAt"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567862" should be at version 0
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567863" should be at version 0
        And the bed stored version should be 0

    Scenario: A batch placement with a transplant history is refused
        Given a family exists
        And a plant exists
        And a bed exists
        When I send a POST user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "bedId": "<bedId>",
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567856",
                        "plantId": "<plantId>",
                        "sownAt": "2026-03-01",
                        "transplants": []
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.0.transplants"
        And no crop should be stored with id "e7b0e1b2-5f11-4a12-8e12-9c1234567856"

    Scenario: A batch update with a transplant history is refused
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567857" sown on "2026-03-10" exists in the bed at 20, 20
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567857",
                        "version": 0,
                        "transplants": []
                    }
                ]
            }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "items.0.transplants"
        And the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567857" should be at version 0

    Scenario: A batch update returns the transplant history of a moved crop
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234567858" sown on "2026-03-01" and transplanted on the days "2026-04-01,2026-04-20" exists in the bed at 20, 20
        When I send a PATCH user request to "/api/v1/plant-instances/batch" with body
            """
            {
                "items": [
                    {
                        "id": "e7b0e1b2-5f11-4a12-8e12-9c1234567858",
                        "version": 0,
                        "notes": "Planted out"
                    }
                ]
            }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the listed crop "e7b0e1b2-5f11-4a12-8e12-9c1234567858" should list its moves on the days "2026-04-01,2026-04-20"
