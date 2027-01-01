@reminders
Feature: Release a removed crop from its reminders
  As a gardener
  I want a crop I remove to leave the pending reminders that cover it, and a reminder to leave my agenda once none of its crops is left
  So that I am not asked to care for crops that are no longer in the garden

  Background:
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-02"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20

  Scenario Outline: Removing the only crop of a reminder as <reason> dismisses it on behalf of the system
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
      | scope              | eq       | crops                    |
      | plantInstanceIds.0 | eq       | <c1>                     |
      | plantInstanceIds.1 | absent   |                          |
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
      | field              | operator | value           |
      | status             | eq       | dismissed       |
      | resolutionCode     | eq       | instanceRemoved |
      | plantInstanceIds.0 | eq       | <c1>            |
    And the stored reminder "5e000000-0000-4000-8000-000000001022" should match:
      | field              | operator | value           |
      | status             | eq       | dismissed       |
      | resolutionCode     | eq       | instanceRemoved |
      | plantInstanceIds.0 | eq       | <c2>            |
    And the stored reminder "5e000000-0000-4000-8000-000000001023" should match:
      | field              | operator | value           |
      | status             | eq       | dismissed       |
      | resolutionCode     | eq       | instanceRemoved |
      | plantInstanceIds.0 | eq       | <c3>            |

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

  Scenario: A removal handled after the deletion of its bed dismisses the reminder of the crop as on time
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000001055" exists for the crop "c1"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001056" exists for the bed "North"
    And the crop "c1" was removed as harvested with its removal staged
    And 10 minutes pass
    And the bed "North" was deleted with its deletion staged
    When the reminders consumer processes staged events in reverse order
    Then the stored reminder "5e000000-0000-4000-8000-000000001055" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
      | version        | eq       | 1               |
    And the stored reminder "5e000000-0000-4000-8000-000000001056" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
      | version        | eq       | 1          |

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
      | field              | operator | value           |
      | status             | eq       | dismissed       |
      | resolutionCode     | eq       | instanceRemoved |
      | bedId              | eq       | <South>         |
      | plantInstanceIds.0 | eq       | <tomato>        |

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

  Scenario Outline: Removing one crop of a set as <reason> takes it out and keeps the reminder pending
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a growing crop "c3" sown on "2026-03-10" grows in bed "North" at 80, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001201" exists for the crops "c1,c2,c3"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=<reason>"
    Then the response status code should be 204
    And exactly 1 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001201" should match:
      | field              | operator | value                    |
      | status             | eq       | pending                  |
      | scope              | eq       | crops                    |
      | resolvedAt         | absent   |                          |
      | resolutionCode     | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
      | bedId              | eq       | <North>                  |
      | type               | eq       | watering                 |
    And the stored reminder "5e000000-0000-4000-8000-000000001201" should hold the crops "c2,c3" in order
    And the stored reminder "5e000000-0000-4000-8000-000000001201" should hold no null

    Examples:
      | reason    |
      | harvested |
      | dead      |
      | mistake   |

  Scenario: Removing the last crop left in a shrunk set dismisses the reminder, keeping that crop
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001211" exists for the crops "c1,c2"
    And the crop "c1" was removed as harvested with its removal staged
    And the reminders consumer has processed staged events
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c2>?reason=dead"
    Then the response status code should be 204
    When the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000001211" should match:
      | field           | operator | value                    |
      | status          | eq       | dismissed                |
      | resolutionCode  | eq       | instanceRemoved          |
      | resolvedAt      | eq       | 2026-12-02T12:00:00.000Z |
      | dismissedReason | absent   |                          |
      | version         | eq       | 2                        |
    And the stored reminder "5e000000-0000-4000-8000-000000001211" should hold the crops "c2" in order

  Scenario: Removing every crop of a set in one batch dismisses it whatever the order the removals arrive in
    Given 14 growing crops "carrots" sown on "2026-03-10" grow in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001221" exists for the crops "carrots"
    When I remove the crops "carrots" as harvested in one batch
    Then the response status code should be 204
    And exactly 14 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events in shuffled order
    Then the stored reminder "5e000000-0000-4000-8000-000000001221" should match:
      | field              | operator | value           |
      | status             | eq       | dismissed       |
      | resolutionCode     | eq       | instanceRemoved |
      | plantInstanceIds.0 | exists   |                 |
      | plantInstanceIds.1 | absent   |                 |
      | version            | eq       | 14              |

  Scenario: Removing part of a set in one batch leaves exactly the other crops, in their order
    Given 10 growing crops "removed" sown on "2026-03-10" grow in bed "North"
    And 4 growing crops "kept" sown on "2026-03-10" grow in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001231" exists for the crops "kept.1,removed,kept.2,kept.3,kept.4"
    When I remove the crops "removed" as harvested in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events in shuffled order
    Then the stored reminder "5e000000-0000-4000-8000-000000001231" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 10      |
    And the stored reminder "5e000000-0000-4000-8000-000000001231" should hold the crops "kept" in order

  Scenario: One removal shrinks every set holding the crop and dismisses the set it was alone in
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a growing crop "c3" sown on "2026-03-10" grows in bed "North" at 80, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001241" exists for the crops "c1,c2"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000001242" exists for the crops "c3,c1"
    And a pending harvest reminder with id "5e000000-0000-4000-8000-000000001243" exists for the crops "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001241" should match:
      | field  | operator | value   |
      | status | eq       | pending |
    And the stored reminder "5e000000-0000-4000-8000-000000001241" should hold the crops "c2" in order
    And the stored reminder "5e000000-0000-4000-8000-000000001242" should match:
      | field  | operator | value   |
      | status | eq       | pending |
    And the stored reminder "5e000000-0000-4000-8000-000000001242" should hold the crops "c3" in order
    And the stored reminder "5e000000-0000-4000-8000-000000001243" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000001243" should hold the crops "c1" in order

  Scenario: A crop only marked as harvested stays in its sets
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001251" exists for the crops "c1,c2"
    And I use If-Match '"0"'
    When I send a PATCH user request to "/api/v1/plant-instances/<c1>" with body
      """
      { "growthStatus": "harvested" }
      """
    Then the response status code should be 200
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001251" should be unchanged since it was seeded

  Scenario: A refused batch removal leaves a set as it was
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001261" exists for the crops "c1,c2"
    When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
      """
      {
          "items": [
              { "id": "<c1>", "version": 0, "reason": "harvested" },
              { "id": "<c2>", "version": 3, "reason": "harvested" }
          ]
      }
      """
    Then the response status code should be 412
    And exactly 0 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001261" should be unchanged since it was seeded

  Scenario: Consuming the same removal from a set again changes nothing further
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000001271" exists for the crops "c1,c2"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=dead"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    And the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000001271" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 1       |
    And the stored reminder "5e000000-0000-4000-8000-000000001271" should hold the crops "c2" in order

  Scenario: Removing all five crops of a thinning reminder as thinned keeps it pending with all crops
    Given 5 growing crops "c" sown on "2026-03-10" grow in bed "North"
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000001281" exists for the crops "c"
    When I remove the crops "c" as thinned in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001281" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 0       |
    And the stored reminder "5e000000-0000-4000-8000-000000001281" should hold the crops "c" in order

  Scenario: Removing three of five crops of a thinning reminder as thinned leaves the other two active crops
    Given 5 growing crops "c" sown on "2026-03-10" grow in bed "North"
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000001282" exists for the crops "c"
    When I remove the crops "c.1,c.2,c.3" as thinned in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001282" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 1       |
    And the stored reminder "5e000000-0000-4000-8000-000000001282" should hold the crops "c.4,c.5" in order

  Scenario: Two crops dead and later three thinned leaves the three thinned crops pending even in shuffled order
    Given 5 growing crops "c" sown on "2026-03-10" grow in bed "North"
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000001283" exists for the crops "c"
    When I remove the crops "c.1,c.2" as dead in one batch
    Then the response status code should be 204
    Given 10 minutes pass
    When I remove the crops "c.3,c.4,c.5" as thinned in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events in shuffled order
    Then the stored reminder "5e000000-0000-4000-8000-000000001283" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
    And the stored reminder "5e000000-0000-4000-8000-000000001283" should hold the crops "c.3,c.4,c.5" in order

  Scenario: Removing all five crops of a thinning reminder as dead dismisses it
    Given 5 growing crops "c" sown on "2026-03-10" grow in bed "North"
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000001284" exists for the crops "c"
    When I remove the crops "c" as dead in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000001284" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |

