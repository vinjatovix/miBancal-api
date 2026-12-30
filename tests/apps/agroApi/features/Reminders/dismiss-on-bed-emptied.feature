@reminders
Feature: Dismiss the crop work of a bed left without crops
  As a gardener
  I want the pending pruning, treatment and harvest reminders of a bed to leave my agenda when its last crop goes
  So that I am not asked to tend crops that are gone, while I keep watering the soil and preparing the bed for the next ones

  Background:
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-02"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20

  Scenario Outline: Removing the only crop as <reason> dismisses the pruning of its bed on behalf of the system
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003001" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=<reason>"
    Then the response status code should be 204
    And exactly 1 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003001" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | bedEmptied               |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
      | scope              | eq       | bed                      |
      | bedId              | eq       | <North>                  |
      | type               | eq       | pruning                  |
    And the stored reminder "5e000000-0000-4000-8000-000000003001" should hold no null

    Examples:
      | reason    |
      | harvested |
      | dead      |
      | mistake   |

  Scenario: Moving the only crop to another bed dismisses the pruning of the bed it left
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003011" exists for the bed "North"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003012" exists for the bed "South"
    When I transplant the crops "c1" on "2026-12-01" to bed "South" in a row from 50, 50 every 10 cm
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 1 "plant-instance.transplanted" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003011" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | bedEmptied               |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
    And the stored reminder "5e000000-0000-4000-8000-000000003012" should be unchanged since it was seeded

  Scenario Outline: A <type> reminder of the emptied bed <outcome>
    Given a pending <type> reminder with id "5e000000-0000-4000-8000-000000003021" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003021" should match:
      | field   | operator | value     |
      | status  | eq       | <status>  |
      | version | eq       | <version> |

    Examples:
      | type            | outcome                    | status    | version |
      | pruning         | is dismissed               | dismissed | 1       |
      | treatment       | is dismissed               | dismissed | 1       |
      | harvest         | is dismissed               | dismissed | 1       |
      | staking         | is dismissed               | dismissed | 1       |
      | watering        | stays to care for the soil | pending   | 0       |
      | weeding         | stays to care for the soil | pending   | 0       |
      | mulching        | stays to care for the soil | pending   | 0       |
      | fertilization   | stays for the next crop    | pending   | 0       |
      | rotation        | stays for the next crop    | pending   | 0       |
      | transplant      | stays for the next crop    | pending   | 0       |
      | soilPreparation | stays for the next crop    | pending   | 0       |
      | sowing          | stays for the next crop    | pending   | 0       |
      | prickingOut     | stays for the next crop    | pending   | 0       |
      | thinning        | is dismissed               | dismissed | 1       |

  Scenario: Moving the only crop to another bed keeps the watering of the bed it left
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000003025" exists for the bed "North"
    When I transplant the crops "c1" on "2026-12-01" to bed "South" in a row from 50, 50 every 10 cm
    Then the response status code should be 200
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003025" should be unchanged since it was seeded

  Scenario: Removing one of two crops leaves the bed reminders alone
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 60, 60
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003031" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003031" should be unchanged since it was seeded

  Scenario: Removing every crop of the bed in one batch dismisses its pruning once
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 60, 60
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003041" exists for the bed "North"
    When I send a DELETE user request to "/api/v1/plant-instances/batch" with body
      """
      {
          "items": [
              { "id": "<c1>", "version": 0, "reason": "harvested" },
              { "id": "<c2>", "version": 0, "reason": "dead" }
          ]
      }
      """
    Then the response status code should be 204
    And response matches OpenAPI contract
    And exactly 2 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003041" should match:
      | field          | operator | value                    |
      | status         | eq       | dismissed                |
      | resolutionCode | eq       | bedEmptied               |
      | resolvedAt     | eq       | 2026-12-02T12:00:00.000Z |
      | version        | eq       | 1                        |

  Scenario Outline: Marking the only crop <growthStatus> without removing it leaves the bed reminders alone
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003051" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a PATCH user request to "/api/v1/plant-instances/<c1>" with body
      """
      { "growthStatus": "<growthStatus>" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And exactly 0 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003051" should be unchanged since it was seeded

    Examples:
      | growthStatus |
      | harvested    |
      | dead         |

  Scenario: A removal handled days later keeps the reminder created after the bed was emptied
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003055" exists for the bed "North"
    And the crop "c1" was removed as harvested with its removal staged
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003056" created on "2026-12-03T08:00:00.000Z" exists for the bed "North"
    And today is "2026-12-05"
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003055" should match:
      | field          | operator | value                    |
      | status         | eq       | dismissed                |
      | resolutionCode | eq       | bedEmptied               |
      | resolvedAt     | eq       | 2026-12-05T12:00:00.000Z |
      | version        | eq       | 1                        |
    And the stored reminder "5e000000-0000-4000-8000-000000003056" should be unchanged since it was seeded

  Scenario: The crop's own reminders follow the crop, not the emptied bed
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000003061" exists for the crop "c1"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003062" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000003063" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003061" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
      | version        | eq       | 1               |
    And the stored reminder "5e000000-0000-4000-8000-000000003062" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedEmptied |
      | version        | eq       | 1          |
    And the stored reminder "5e000000-0000-4000-8000-000000003063" should be unchanged since it was seeded

  Scenario: A crop moved out keeps its own reminders pending
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003071" exists for the crop "c1"
    When I transplant the crops "c1" on "2026-12-01" to bed "South" in a row from 50, 50 every 10 cm
    Then the response status code should be 200
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003071" should match:
      | field   | operator | value   |
      | bedId   | eq       | <South> |
      | status  | eq       | pending |
      | version | eq       | 1       |

  Scenario: A crop leaving a bed deleted in the meantime gives no reminder the emptying code
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003081" exists for the bed "North"
    And the crop "c1" was removed as harvested with its removal staged
    And the bed "North" is deleted
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003081" should be unchanged since it was seeded

  Scenario: A removal refused for a stale version dismisses nothing
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003091" exists for the bed "North"
    And I use If-Match '"5"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=harvested"
    Then the response status code should be 412
    And response matches OpenAPI contract
    And exactly 0 "plant-instance.removed" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003091" should be unchanged since it was seeded

  Scenario: A move refused for a position outside the target bed dismisses nothing
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003101" exists for the bed "North"
    When I transplant the crops "c1" on "2026-12-01" to bed "South" in a row from 150, 50 every 10 cm
    Then the response status code should be 409
    And response matches OpenAPI contract
    And exactly 0 "plant-instance.transplanted" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003101" should be unchanged since it was seeded

  Scenario: Consuming the same emptying again changes nothing further
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003111" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=dead"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    And today is "2026-12-03"
    And the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000003111" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | bedEmptied               |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
      | version            | eq       | 1                        |

  Scenario: Reopening a reminder dismissed with the emptied bed keeps it in the agenda
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000003121" exists for the bed "North"
    And the crop "c1" was removed as harvested with its removal staged
    And the reminders consumer has processed staged events
    And I use If-Match '"1"'
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000003121" with body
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
    And the stored reminder "5e000000-0000-4000-8000-000000003121" should hold no null
    When the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000003121" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 2       |
    And the stored reminder "5e000000-0000-4000-8000-000000003121" should not have the fields "resolvedAt,resolutionCode"

  Scenario: A set emptied by removing all its crops is closed by the removals, never by the emptying
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003201" exists for the crops "c1,c2"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000003202" exists for the bed "North"
    When I remove the crops "c1,c2" as harvested in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003201" should match:
      | field          | operator | value           |
      | status         | eq       | dismissed       |
      | resolutionCode | eq       | instanceRemoved |
      | version        | eq       | 2               |
    And the stored reminder "5e000000-0000-4000-8000-000000003202" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedEmptied |

  Scenario: Removing the only crop as thinned keeps the bed thinning reminder pending
    Given a pending thinning reminder with id "5e000000-0000-4000-8000-000000003211" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=thinned"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003211" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 0       |
