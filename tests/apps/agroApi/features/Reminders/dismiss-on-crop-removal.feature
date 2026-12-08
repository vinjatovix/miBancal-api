@reminders
Feature: Dismiss the reminders of a removed crop
  As a gardener
  I want the pending reminders of a crop I remove to leave my agenda by themselves
  So that I am not asked to care for a crop that is no longer in the garden

  Background:
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-02"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20

  Scenario Outline: Removing a crop as <reason> dismisses its pending reminders on behalf of the system
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001001" exists for the crop "c1"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000001002" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=<reason>"
    Then the response status code should be 204
    And exactly 1 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001001" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | instanceRemoved          |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
      | metadata.createdBy | eq       | test-grower              |
      | scope              | eq       | instance                 |
      | plantInstanceId    | eq       | <c1>                     |
      | bedId              | eq       | <North>                  |
      | type               | eq       | watering                 |
      | scheduledDate      | eq       | 2026-12-05               |
      | origin             | eq       | user                     |
    And the stored reminder "5e000000-0000-4000-8000-000000001002" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
      | type           | eq       | pruning         |
      | version        | eq       | 1               |
    And the stored reminder "5e000000-0000-4000-8000-000000001001" should hold no null

    Examples:
      | reason    |
      | harvested |
      | dead      |
      | mistake   |

  Scenario: Reminders of the crop that are already resolved stay as the gardener left them
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001011" exists for the crop "c1"
    And a completed reminder with id "5e000000-0000-4000-8000-000000001012" exists for the crop "c1"
    And a dismissed reminder with id "5e000000-0000-4000-8000-000000001013" and reason "Too much rain" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001011" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000001012" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000001013" should be unchanged since it was seeded

  Scenario: Removing several crops in one batch dismisses the reminders of each one
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a growing crop "c3" sown on "2026-03-10" grows in bed "North" at 80, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001021" exists for the crop "c1"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001022" exists for the crop "c2"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001023" exists for the crop "c3"
    When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
      """
      {
          "items": [
              { "id": "<c1>", "version": 0, "reason": "harvested" },
              { "id": "<c2>", "version": 0, "reason": "dead" },
              { "id": "<c3>", "version": 0, "reason": "mistake" }
          ]
      }
      """
    Then the response status code should be 204
    And response matches OpenAPI contract
    And exactly 3 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001021" should match:
      | field           | operator | value           |
      | status          | eq       | dismissed       |
      | resolutionCode  | eq       | instanceRemoved |
      | plantInstanceId | eq       | <c1>            |
    And the stored reminder "5e000000-0000-4000-8000-000000001022" should match:
      | field           | operator | value           |
      | status          | eq       | dismissed       |
      | resolutionCode  | eq       | instanceRemoved |
      | plantInstanceId | eq       | <c2>            |
    And the stored reminder "5e000000-0000-4000-8000-000000001023" should match:
      | field           | operator | value           |
      | status          | eq       | dismissed       |
      | resolutionCode  | eq       | instanceRemoved |
      | plantInstanceId | eq       | <c3>            |

  Scenario: A refused batch removal dismisses nothing
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001031" exists for the crop "c1"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001032" exists for the crop "c2"
    When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
      """
      {
          "items": [
              { "id": "<c1>", "version": 0, "reason": "harvested" },
              { "id": "<c2>", "version": 1, "reason": "harvested" }
          ]
      }
      """
    Then the response status code should be 412
    And response matches OpenAPI contract
    And exactly 0 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001031" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000001032" should be unchanged since it was seeded

  Scenario Outline: A refused removal because <case> dismisses nothing
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001041" exists for the crop "c1"
    And I use If-Match '<version>'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1><query>"
    Then the response status code should be <status>
    And response matches OpenAPI contract
    And exactly 0 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001041" should be unchanged since it was seeded

    Examples:
      | case                                  | version | query                                | status |
      | the version is stale                  | "5"     | ?reason=dead                         | 412    |
      | the end day is before the sowing      | "0"     | ?reason=harvested&endedAt=2026-03-09 | 400    |

  Scenario: Consuming the same removal again changes nothing further
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001051" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=dead"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    And today is "2026-12-03"
    And the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000001051" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | instanceRemoved          |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
      | version            | eq       | 1                        |

  Scenario: Removing a crop without reminders answers the same and leaves the agenda alone
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001061" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    And exactly 1 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001061" should be unchanged since it was seeded

  Scenario: Reminders of the bed and of other crops in it are left alone
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001071" exists for the crop "c1"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001072" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001073" exists for the crop "c2"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001071" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000001072" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000001073" should be unchanged since it was seeded

  Scenario: A reminder planned before the crop was transplanted is dismissed with the crop
    Given a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And a growing crop "tomato" sown on "2026-03-10" grows in bed "North" after a move from bed "South" on "2026-04-15"
    And a pending reminder with id "5e000000-0000-4000-8000-000000001081" for the crop "tomato" was planned in bed "South"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<tomato>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001081" should match:
      | field           | operator | value           |
      | status          | eq       | dismissed       |
      | resolutionCode  | eq       | instanceRemoved |
      | bedId           | eq       | <South>         |
      | plantInstanceId | eq       | <tomato>        |

  Scenario: Another gardener's reminders are left alone
    Given a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234561090" exists for another user
    And a pending reminder with id "5e000000-0000-4000-8000-000000001091" exists for the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234561090" of another user
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001092" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001092" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000001091" should be unchanged since it was seeded

  Scenario: Adding my reason to a reminder dismissed with its crop keeps the code
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001101" exists for the crop "c1"
    And the crop "c1" was removed as harvested with its removal staged
    And the reminders consumer has processed staged events
    And I use If-Match '"1"'
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000001101" with body
      """
      { "dismissedReason": "Pulled them all" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "status": "dismissed", "dismissedReason": "Pulled them all", "resolutionCode": "instanceRemoved" }
      """
    And the stored reminder "5e000000-0000-4000-8000-000000001101" should match:
      | field           | operator | value           |
      | status          | eq       | dismissed       |
      | dismissedReason | eq       | Pulled them all |
      | resolutionCode  | eq       | instanceRemoved |

  Scenario: Reopening a reminder dismissed with its crop keeps it in the agenda
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001111" exists for the crop "c1"
    And the crop "c1" was removed as dead with its removal staged
    And the reminders consumer has processed staged events
    And I use If-Match '"1"'
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000001111" with body
      """
      { "status": "pending" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "status": "pending", "version": 2 }
      """
    And the response body should not have the fields "resolvedAt,resolutionCode"
    And the stored reminder "5e000000-0000-4000-8000-000000001111" should hold no null
    When the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000001111" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 2       |
    And the stored reminder "5e000000-0000-4000-8000-000000001111" should not have the fields "resolvedAt,resolutionCode"

  Scenario: Completing a reminder dismissed with its crop drops the code
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001121" exists for the crop "c1"
    And the crop "c1" was removed as harvested with its removal staged
    And the reminders consumer has processed staged events
    And today is "2026-12-03"
    And I use If-Match '"1"'
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000001121" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "status": "completed", "resolvedAt": "2026-12-03T12:00:00.000Z" }
      """
    And the response body should not have the fields "resolutionCode"
    And the stored reminder "5e000000-0000-4000-8000-000000001121" should match:
      | field      | operator | value                    |
      | status     | eq       | completed                |
      | resolvedAt | eq       | 2026-12-03T12:00:00.000Z |
    And the stored reminder "5e000000-0000-4000-8000-000000001121" should not have the fields "resolutionCode"
    And the stored reminder "5e000000-0000-4000-8000-000000001121" should hold no null
