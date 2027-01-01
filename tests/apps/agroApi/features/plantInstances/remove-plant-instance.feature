Feature: Remove Plant Instance (Crop)
    As a gardener
    I want to remove a crop from a bed
    So that the space becomes available for new plantings and its removal is tracked

    Scenario: Remove a crop successfully
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=harvested&endedAt=2026-09-15"
        Then the response status code should be 204
        And the bed stored version should be 1
        And the crop should be removed with reason "harvested", end day "2026-09-15" and growth status "harvested"
        And exactly 1 "plant-instance.removed" outbox records should be staged

    Scenario: Removing a crop with stale If-Match returns 412
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        And I use If-Match '"999"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=dead"
        Then the response status code should be 412
        And response matches OpenAPI contract
        And the bed stored version should be 0
        And exactly 0 "plant-instance.removed" outbox records should be staged

    Scenario: Removing a crop without If-Match returns 428
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=dead"
        Then the response status code should be 428
        And response matches OpenAPI contract
        And the bed stored version should be 0

    Scenario: Removing a non-existent crop returns 404
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/99999999-9999-4999-9999-999999999999?reason=mistake"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Removing a crop belonging to another user returns 404
        Given a bed exists for another user
        And a crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=dead"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A dead crop without an end day ends today
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=dead"
        Then the response status code should be 204
        And the bed stored version should be 1
        And the crop should be removed with reason "dead", end day today and growth status "dead"

    Scenario: A crop placed by mistake keeps its growth status and records no end day
        Given a family exists
        And a plant exists
        And a bed exists
        And a growing crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=mistake"
        Then the response status code should be 204
        And the bed stored version should be 1
        And the crop should be removed with reason "mistake", no end day and growth status "growing"

    Scenario: A sown seed removed as not_germinated keeps its growth status and records no end day
        Given a family exists
        And a plant exists
        And a bed exists
        And a seeded crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=not_germinated"
        Then the response status code should be 204
        And the crop should be removed with reason "not_germinated", no end day and growth status "seeded"

    Scenario: A sown seed removed as thinned keeps its growth status and records an end day
        Given a family exists
        And a plant exists
        And a bed exists
        And a seeded crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=thinned"
        Then the response status code should be 204
        And the crop should be removed with reason "thinned", end day today and growth status "seeded"

    Scenario: A seed that sprouted cannot end as not germinated
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop that germinated on "2026-03-09" exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=not_germinated"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "reason"
        And the bed should hold 1 active crops

    Scenario: A transplanted seedling cannot end as not germinated
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop transplanted on "2026-04-01" exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=not_germinated"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "reason"

    Scenario: A crop already marked harvested can end as dead
        Given a family exists
        And a plant exists
        And a bed exists
        And a harvested crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=dead&endedAt=2026-09-15"
        Then the response status code should be 204
        And the crop should be removed with reason "dead", end day "2026-09-15" and growth status "dead"

    Scenario: A crop already marked harvested can end as thinned
        Given a family exists
        And a plant exists
        And a bed exists
        And a harvested crop exists in the bed
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId>?reason=thinned&endedAt=2026-09-15"
        Then the response status code should be 204
        And the crop should be removed with reason "thinned", end day "2026-09-15" and growth status "harvested"

    Scenario Outline: A removal is refused when <case>
        Given a family exists
        And a plant exists
        And a bed exists
        And a crop sown on "2026-03-10" exists in the bed at 30, 30
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<cropId><query>"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "<field>"
        And the bed stored version should be 0
        And the bed should hold 1 active crops
        And exactly 0 "plant-instance.removed" outbox records should be staged

        Examples:
            | case                                       | query                                    | field   |
            | no reason is given                         |                                          | reason  |
            | the reason is unknown                      | ?reason=eaten                            | reason  |
            | the reason belongs to a handover           | ?reason=handed_over                      | reason  |
            | an end day is sent with a mistake          | ?reason=mistake&endedAt=2026-09-15       | endedAt |
            | an end day is sent with not germinated     | ?reason=not_germinated&endedAt=2026-09-15 | endedAt |
            | the end day is before the sowing           | ?reason=harvested&endedAt=2026-03-09     | endedAt |
            | the end day has not started anywhere yet   | ?reason=harvested&endedAt=2999-01-01     | endedAt |

    Scenario Outline: A crop ends on the day it entered its bed when <case>
        Given a family exists
        And a plant exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And <crop>
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<tomato>?reason=harvested&endedAt=<endedAt>"
        Then the response status code should be 204
        And the stored crop "tomato" should be removed with reason "harvested", end day "<endedAt>" and growth status "harvested"

        Examples:
            | case                      | crop                                                                                                        | endedAt    |
            | it was sown in place      | a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 30, 30                                 | 2026-03-10 |
            | it is a bought seedling   | a bought seedling "tomato" sown on "2026-03-01" and planted on "2026-04-02" grows in bed "North" at 30, 30  | 2026-04-02 |
            | it was transplanted twice | a crop "tomato" sown on "2026-03-10" grows in bed "North" at 30, 30 after moves on "2026-04-15, 2026-05-20" | 2026-05-20 |

    Scenario Outline: A crop cannot end the day before it entered its bed when <case>
        Given a family exists
        And a plant exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And <crop>
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<tomato>?reason=harvested&endedAt=<endedAt>"
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should include "endedAt"
        And the bed "North" should hold 1 active crops

        Examples:
            | case                      | crop                                                                                                        | endedAt    |
            | it was sown in place      | a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 30, 30                                 | 2026-03-09 |
            | it is a bought seedling   | a bought seedling "tomato" sown on "2026-03-01" and planted on "2026-04-02" grows in bed "North" at 30, 30  | 2026-04-01 |
            | it was transplanted twice | a crop "tomato" sown on "2026-03-10" grows in bed "North" at 30, 30 after moves on "2026-04-15, 2026-05-20" | 2026-05-19 |

    Scenario: A crop already removed is not found and keeps its reason and end day
        Given a family exists
        And a plant exists
        And a location named "Garden" exists
        And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
        And a planted crop "tomato" sown on "2026-03-10" grows in bed "North" at 30, 30
        And the crop "tomato" was harvested on "2026-09-15"
        And I use If-Match '"0"'
        When I send a DELETE user request to "/api/v1/plant-instances/<tomato>?reason=dead"
        Then the response status code should be 404
        And response matches OpenAPI contract
        And the stored crop "tomato" should be removed with reason "harvested", end day "2026-09-15" and growth status "harvested"
