@reminders
Feature: Dismiss the reminders of a deleted bed
  As a gardener
  I want the pending reminders of a bed I delete, and of the crops that go with it, to leave my agenda by themselves
  So that I am not asked to care for a bed or crops that are no longer in the garden

  Background:
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-02"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20

  Scenario: Deleting a bed dismisses its pending reminders and those of its crops on behalf of the system
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002001" exists for the bed "North"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000002002" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And exactly 1 "bed.deleted" outbox records should be staged
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002001" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | bedRemoved               |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
      | metadata.createdBy | eq       | test-grower              |
      | scope              | eq       | bed                      |
      | bedId              | eq       | <North>                  |
      | type               | eq       | watering                 |
      | scheduledDate      | eq       | 2026-12-05               |
      | origin             | eq       | user                     |
    And the stored reminder "5e000000-0000-4000-8000-000000002002" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | bedRemoved               |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | scope              | eq       | crops                    |
      | plantInstanceIds.0 | eq       | <c1>                     |
      | plantInstanceIds.1 | absent   |                          |
      | bedId              | eq       | <North>                  |
      | type               | eq       | pruning                  |
    And the stored reminder "5e000000-0000-4000-8000-000000002001" should hold no null
    And the stored reminder "5e000000-0000-4000-8000-000000002002" should hold no null

  Scenario: Reminders of the bed and its crops that are already resolved stay as the gardener left them
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002011" exists for the bed "North"
    And a completed reminder with id "5e000000-0000-4000-8000-000000002012" exists for the bed "North"
    And a dismissed reminder with id "5e000000-0000-4000-8000-000000002013" and reason "Too much rain" exists for the bed "North"
    And a completed reminder with id "5e000000-0000-4000-8000-000000002014" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002011" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000002012" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002013" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002014" should be unchanged since it was seeded

  Scenario: A crop moved into the bed takes the reminders planned in its earlier bed with it
    Given a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And a growing crop "tomato" sown on "2026-03-10" grows in bed "North" after a move from bed "South" on "2026-04-15"
    And a pending reminder with id "5e000000-0000-4000-8000-000000002021" for the crop "tomato" was planned in bed "South"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002021" should match:
      | field              | operator | value      |
      | status             | eq       | dismissed  |
      | resolutionCode     | eq       | bedRemoved |
      | bedId              | eq       | <South>    |
      | plantInstanceIds.0 | eq       | <tomato>   |

  Scenario: A deletion refused for a stale version dismisses nothing
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002031" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002032" exists for the crop "c1"
    And I use If-Match '"5"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 412
    And response matches OpenAPI contract
    And exactly 0 "bed.deleted" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002031" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002032" should be unchanged since it was seeded

  Scenario: Trying to delete another gardener's bed dismisses nothing
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002041" exists for the bed "North"
    And a bed exists for another user
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<bedId>"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And exactly 0 "bed.deleted" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002041" should be unchanged since it was seeded

  Scenario: Deleting a bed that is already deleted dismisses nothing
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002051" exists for the bed "North"
    And the bed "North" is deleted
    And I use If-Match '"1"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And exactly 0 "bed.deleted" outbox records should be staged
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002051" should be unchanged since it was seeded

  Scenario: Deleting a bed without crops nor reminders answers as before and leaves other beds alone
    Given a raised_bed bed "Empty" of 100 by 100 cm exists in location "Garden"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002061" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002062" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<Empty>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And exactly 1 "bed.deleted" outbox records should be staged
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002061" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002062" should be unchanged since it was seeded

  Scenario: The reminders of a crop the cascade missed are dismissed with the bed, and the later sweep changes no reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002071" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002071" should match:
      | field          | operator | value                    |
      | status         | eq       | dismissed                |
      | resolutionCode | eq       | bedRemoved               |
      | resolvedAt     | eq       | 2026-12-02T12:00:00.000Z |
      | version        | eq       | 1                        |
    When the reconciliation sweep runs
    Then the stored reminder "5e000000-0000-4000-8000-000000002071" should match:
      | field          | operator | value                    |
      | status         | eq       | dismissed                |
      | resolutionCode | eq       | bedRemoved               |
      | resolvedAt     | eq       | 2026-12-02T12:00:00.000Z |
      | version        | eq       | 1                        |

  Scenario: A bed deletion handled after its crops were retired still dismisses their reminders
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002075" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002076" exists for the crop "c1"
    And the bed "North" was deleted with its deletion staged
    And the reconciliation sweep has run
    And today is "2026-12-05"
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002075" should match:
      | field          | operator | value                    |
      | status         | eq       | dismissed                |
      | resolutionCode | eq       | bedRemoved               |
      | resolvedAt     | eq       | 2026-12-05T12:00:00.000Z |
      | version        | eq       | 1                        |
    And the stored reminder "5e000000-0000-4000-8000-000000002076" should match:
      | field          | operator | value                    |
      | status         | eq       | dismissed                |
      | resolutionCode | eq       | bedRemoved               |
      | resolvedAt     | eq       | 2026-12-05T12:00:00.000Z |
      | version        | eq       | 1                        |

  Scenario: Every pending reminder of a busy bed is dismissed
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002081" exists for the bed "North"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000002082" exists for the bed "North"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000002083" exists for the bed "North"
    And a pending rotation reminder with id "5e000000-0000-4000-8000-000000002084" exists for the bed "North"
    And a pending harvest reminder with id "5e000000-0000-4000-8000-000000002085" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002081" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000002082" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000002083" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000002084" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
    And the stored reminder "5e000000-0000-4000-8000-000000002085" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |

  Scenario: Consuming the same bed deletion again changes nothing further
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002091" exists for the bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002092" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    And today is "2026-12-03"
    And the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000002091" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | bedRemoved               |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
      | version            | eq       | 1                        |
    And the stored reminder "5e000000-0000-4000-8000-000000002092" should match:
      | field          | operator | value                    |
      | status         | eq       | dismissed                |
      | resolutionCode | eq       | bedRemoved               |
      | resolvedAt     | eq       | 2026-12-02T12:00:00.000Z |
      | version        | eq       | 1                        |

  Scenario: A crop moved out of the bed before its deletion keeps the reminders planned in it
    Given a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And a growing crop "pepper" sown on "2026-03-10" grows in bed "South" after a move from bed "North" on "2026-04-15"
    And a pending reminder with id "5e000000-0000-4000-8000-000000002101" for the crop "pepper" was planned in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002102" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002101" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002102" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |

  Scenario: Reminders of another bed and of its crops stay as they were
    Given a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c2" sown on "2026-03-10" grows in bed "South" at 20, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002111" exists for the bed "South"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002112" exists for the crop "c2"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002113" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002111" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002112" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002113" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |

  Scenario: Another gardener's reminders stay as they were
    Given a crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234562120" exists for another user
    And a pending reminder with id "5e000000-0000-4000-8000-000000002121" exists for the crop with id "e7b0e1b2-5f11-4a12-8e12-9c1234562120" of another user
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002122" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002121" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002122" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |

  Scenario: Deleting a bed already emptied keeps the emptying code and dismisses the preparation work
    Given the crop "c1" was removed as harvested with its removal staged
    And a reminder with id "5e000000-0000-4000-8000-000000002131" for the bed "North" was dismissed by the system as bedEmptied
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000002132" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002131" should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000002132" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
      | version        | eq       | 1          |

  Scenario: Adding my reason to a reminder dismissed with its bed keeps the code
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002141" exists for the bed "North"
    And the bed "North" was deleted with its deletion staged
    And the reminders consumer has processed staged events
    And I use If-Match '"1"'
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000002141" with body
      """
      { "dismissedReason": "Dug up the whole bed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "status": "dismissed", "dismissedReason": "Dug up the whole bed", "resolutionCode": "bedRemoved" }
      """

  Scenario: Reopening a reminder dismissed with its bed keeps it in the agenda although the bed is gone
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000002151" exists for the bed "North"
    And the bed "North" was deleted with its deletion staged
    And the reminders consumer has processed staged events
    And I use If-Match '"1"'
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000002151" with body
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
    And the stored reminder "5e000000-0000-4000-8000-000000002151" should hold no null
    When the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000002151" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 2       |
    And the stored reminder "5e000000-0000-4000-8000-000000002151" should not have the fields "resolvedAt,resolutionCode"

  Scenario: Deleting a bed dismisses a set whose crops all went with it, keeping the set as it was
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a growing crop "c3" sown on "2026-03-10" grows in bed "North" at 80, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002201" exists for the crops "c3,c1,c2"
    And a pending fertilization reminder with id "5e000000-0000-4000-8000-000000002202" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002201" should match:
      | field              | operator | value                    |
      | status             | eq       | dismissed                |
      | resolutionCode     | eq       | bedRemoved               |
      | resolvedAt         | eq       | 2026-12-02T12:00:00.000Z |
      | dismissedReason    | absent   |                          |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
    And the stored reminder "5e000000-0000-4000-8000-000000002201" should hold the crops "c3,c1,c2" in order
    And the stored reminder "5e000000-0000-4000-8000-000000002202" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |

  Scenario: A set keeps the crop that had already moved to another bed when its bed is deleted
    Given a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c2" sown on "2026-03-10" grows in bed "South" at 20, 20
    And a pending reminder with id "5e000000-0000-4000-8000-000000002211" for the crops "c1,c2" was planned in bed "North"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    And the reminders consumer processes staged events again
    Then the stored reminder "5e000000-0000-4000-8000-000000002211" should match:
      | field              | operator | value                    |
      | status             | eq       | pending                  |
      | resolutionCode     | absent   |                          |
      | bedId              | eq       | <North>                  |
      | version            | eq       | 1                        |
      | metadata.updatedBy | eq       | system                   |
      | metadata.updatedAt | eq       | 2026-12-02T12:00:00.000Z |
    And the stored reminder "5e000000-0000-4000-8000-000000002211" should hold the crops "c2" in order

  Scenario: A deletion refused for a stale version leaves a set as it was
    Given a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000002221" exists for the crops "c1,c2"
    And I use If-Match '"5"'
    When I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 412
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002221" should be unchanged since it was seeded

  Scenario: A kept thinning whose crops were all removed before is dismissed when its bed is deleted
    Given a pending thinning reminder with id "5e000000-0000-4000-8000-000000002231" exists for the crop "c1"
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/plant-instances/<c1>?reason=thinned"
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002231" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 0       |
    Given 10 minutes pass
    When I use If-Match '"1"'
    And I send a DELETE user request to "/api/v1/beds/<North>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    And the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000002231" should match:
      | field          | operator | value      |
      | status         | eq       | dismissed  |
      | resolutionCode | eq       | bedRemoved |
      | version        | eq       | 1          |
