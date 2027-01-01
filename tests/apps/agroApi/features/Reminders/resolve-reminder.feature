@reminders
Feature: Mark a care task as done or dismiss it
  As a gardener
  I want to tick off a reminder, dismiss it with an optional reason, or reopen it
  So that my agenda shows what is still to do

  Background:
    Given a bed exists
    And today is "2026-12-02"

  Scenario: Complete a pending reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000201" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000201" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the response body should contain
      """
      { "status": "completed", "resolvedAt": "2026-12-02T12:00:00.000Z", "version": 1 }
      """
    And the stored reminder "5e000000-0000-4000-8000-000000000201" should match:
      | field      | operator | value                    |
      | status     | eq       | completed                |
      | resolvedAt | eq       | 2026-12-02T12:00:00.000Z |
      | version    | eq       | 1                        |
    And the stored reminder "5e000000-0000-4000-8000-000000000201" should hold no null

  Scenario: Dismiss a pending reminder with a reason
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000202" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000202" with body
      """
      { "status": "dismissed", "dismissedReason": "  Rained all week  " }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the stored reminder "5e000000-0000-4000-8000-000000000202" should match:
      | field           | operator | value                    |
      | status          | eq       | dismissed                |
      | dismissedReason | eq       | Rained all week          |
      | resolvedAt      | eq       | 2026-12-02T12:00:00.000Z |

  Scenario: Dismiss a pending reminder without a reason
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000203" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000203" with body
      """
      { "status": "dismissed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should not have the fields "dismissedReason"
    And the stored reminder "5e000000-0000-4000-8000-000000000203" should match:
      | field           | operator | value                    |
      | status          | eq       | dismissed                |
      | dismissedReason | absent   |                          |
      | resolvedAt      | eq       | 2026-12-02T12:00:00.000Z |

  Scenario: A reason alone does not dismiss a pending reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000204" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000204" with body
      """
      { "dismissedReason": "Rained all week" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000204" should match:
      | field           | operator | value   |
      | status          | eq       | pending |
      | dismissedReason | absent   |         |
      | version         | eq       | 0       |

  Scenario: A reason cannot come with another resolution
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000205" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000205" with body
      """
      { "status": "completed", "dismissedReason": "Rained all week" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000205" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 0       |

  Scenario: Dismiss a completed reminder and stamp the new instant
    Given a completed reminder with id "5e000000-0000-4000-8000-000000000206" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000206" with body
      """
      { "status": "dismissed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000206" should match:
      | field      | operator | value                    |
      | status     | eq       | dismissed                |
      | resolvedAt | eq       | 2026-12-02T12:00:00.000Z |

  Scenario: Complete a dismissed reminder and drop its reason
    Given a dismissed reminder with id "5e000000-0000-4000-8000-000000000207" and reason "Too cold" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000207" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should not have the fields "dismissedReason"
    And the stored reminder "5e000000-0000-4000-8000-000000000207" should match:
      | field           | operator | value                    |
      | status          | eq       | completed                |
      | dismissedReason | absent   |                          |
      | resolvedAt      | eq       | 2026-12-02T12:00:00.000Z |

  Scenario: Reopen a resolved reminder
    Given a dismissed reminder with id "5e000000-0000-4000-8000-000000000208" and reason "Too cold" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000208" with body
      """
      { "status": "pending" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the response body should not have the fields "resolvedAt,dismissedReason"
    And the stored reminder "5e000000-0000-4000-8000-000000000208" should match:
      | field           | operator | value   |
      | status          | eq       | pending |
      | resolvedAt      | absent   |         |
      | dismissedReason | absent   |         |

  Scenario: Change the reason of a dismissed reminder
    Given a dismissed reminder with id "5e000000-0000-4000-8000-000000000209" and reason "Too cold" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000209" with body
      """
      { "dismissedReason": "Frost forecast" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000209" should match:
      | field           | operator | value                    |
      | status          | eq       | dismissed                |
      | dismissedReason | eq       | Frost forecast           |
      | resolvedAt      | eq       | 2026-12-04T10:00:00.000Z |

  Scenario: Clear the reason of a dismissed reminder
    Given a dismissed reminder with id "5e000000-0000-4000-8000-000000000210" and reason "Too cold" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000210" with body
      """
      { "dismissedReason": null }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000210" should match:
      | field           | operator | value                    |
      | status          | eq       | dismissed                |
      | dismissedReason | absent   |                          |
      | resolvedAt      | eq       | 2026-12-04T10:00:00.000Z |
    And the stored reminder "5e000000-0000-4000-8000-000000000210" should hold no null

  Scenario: Asking for the current state again changes nothing
    Given a completed reminder with id "5e000000-0000-4000-8000-000000000211" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000211" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the stored reminder "5e000000-0000-4000-8000-000000000211" should match:
      | field      | operator | value                    |
      | resolvedAt | eq       | 2026-12-04T10:00:00.000Z |
      | version    | eq       | 0                        |

  Scenario: A change needs the current version
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000212" exists for the bed
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000212" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 428
    And response matches OpenAPI contract

  Scenario: A stale version changes nothing
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000213" exists for the bed
    When I use If-Match '"3"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000213" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 412
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000213" should match:
      | field      | operator | value   |
      | status     | eq       | pending |
      | resolvedAt | absent   |         |
      | version    | eq       | 0       |

  Scenario: A reminder of another gardener is not found
    Given a reminder with id "5e000000-0000-4000-8000-000000000214" exists for another user
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000214" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000214" should match:
      | field  | operator | value   |
      | status | eq       | pending |

  Scenario: A reminder for a removed crop can still be read
    Given a removed crop with id "5e0000c0-0000-4000-8000-000000000201" exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000215" exists for the crop
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000215"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "scope": "crops", "plantInstanceIds": ["5e0000c0-0000-4000-8000-000000000201"], "status": "pending" }
      """

  Scenario: A reminder for a removed crop can still be completed
    Given a removed crop with id "5e0000c0-0000-4000-8000-000000000202" exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000216" exists for the crop
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000216" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000216" should match:
      | field  | operator | value     |
      | status | eq       | completed |

  Scenario: A reminder for a soft-deleted bed can still be reopened
    Given a soft-deleted bed exists for the current user
    And a completed reminder with id "5e000000-0000-4000-8000-000000000217" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000217" with body
      """
      { "status": "pending" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000217" should match:
      | field      | operator | value   |
      | status     | eq       | pending |
      | resolvedAt | absent   |         |

  Scenario Outline: Reopening a reminder closed by the system as <code> gives it back with the same set
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a reminder with id "<id>" for the crops "c1,c2" was dismissed by the system as <code>
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/<id>" with body
      """
      { "status": "pending" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "status": "pending", "scope": "crops", "version": 1 }
      """
    And the response reminder should hold the crops "c1,c2" in order
    And the response body should not have the fields "resolvedAt,resolutionCode"

    Examples:
      | code            | id                                   |
      | instanceRemoved | 5e000000-0000-4000-8000-000000000230 |
      | bedRemoved      | 5e000000-0000-4000-8000-000000000231 |

  Scenario: Completing and deleting a crop reminder work as for any reminder
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000232" exists for the crops "c1,c2"
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000232" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "status": "completed", "scope": "crops" }
      """
    When I use If-Match '"1"'
    And I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000232"
    Then the response status code should be 204
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000232"
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000232"
    Then the response status code should be 404

  Scenario: A kept thinning reminder whose crops were removed can still be read
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000000240" exists for the crops "c1,c2"
    When I remove the crops "c1,c2" as thinned in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    And I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000240"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "scope": "crops", "status": "pending", "type": "thinning" }
      """
    And the response reminder should hold the crops "c1,c2" in order

  Scenario: A kept thinning reminder whose crops were removed can be edited
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000000241" exists for the crops "c1,c2"
    When I remove the crops "c1,c2" as thinned in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    And I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000241" with body
      """
      { "notes": "Thinning already finished" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the stored reminder "5e000000-0000-4000-8000-000000000241" should match:
      | field   | operator | value                     |
      | status  | eq       | pending                   |
      | notes   | eq       | Thinning already finished |
      | version | eq       | 1                         |

  Scenario: A kept thinning reminder whose crops were removed can still be completed
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000000242" exists for the crops "c1,c2"
    When I remove the crops "c1,c2" as thinned in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    And I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000242" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000242" should match:
      | field      | operator | value                    |
      | status     | eq       | completed                |
      | resolvedAt | eq       | 2026-12-02T12:00:00.000Z |
      | version    | eq       | 1                        |

  Scenario: A kept thinning reminder whose crops were removed can still be dismissed
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending thinning reminder with id "5e000000-0000-4000-8000-000000000243" exists for the crops "c1,c2"
    When I remove the crops "c1,c2" as thinned in one batch
    Then the response status code should be 204
    When the reminders consumer processes staged events
    And I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000243" with body
      """
      { "status": "dismissed", "dismissedReason": "Thinning done manually" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000243" should match:
      | field           | operator | value                    |
      | status          | eq       | dismissed                |
      | dismissedReason | eq       | Thinning done manually   |
      | resolvedAt      | eq       | 2026-12-02T12:00:00.000Z |
      | version         | eq       | 1                        |

  Scenario Outline: Completing a <type> by its status alone records nothing
    Given a pending <type> reminder with id "5e000000-0000-4000-8000-000000000250" exists for the bed
    And the gardener "lucia" is the user of the shared tests
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000250" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "type": "<type>", "status": "completed", "version": 1 }
      """
    And the cultivation log of "lucia" should hold 0 entries
    And exactly 1 reminder should be stored

    Examples:
      | type            |
      | watering        |
      | fertilization   |
      | pruning         |
      | treatment       |
      | rotation        |
      | harvest         |
      | transplant      |
      | weeding         |
      | mulching        |
      | staking         |
      | soilPreparation |
      | thinning        |
      | prickingOut     |
      | sowing          |

  Scenario: Completing a watering by its status alone plans no other
    Given a family exists
    And the following named plants exist:
      | key    | name   | knowledge.watering.frequency |
      | tomato | Tomato | weekly                       |
      | basil  | Basil  | daily                        |
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "b1" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000250" exists for the bed "North"
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000250" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the cultivation log of "lucia" should hold 0 entries
    And no outbox records should be staged
    And exactly 1 reminder should be stored

  Scenario: Closing a harvest that is already in the log records it no second time
    Given a family exists
    And the following named plants exist:
      | key    | name   | knowledge.watering.frequency |
      | tomato | Tomato | weekly                       |
      | basil  | Basil  | daily                        |
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "b1" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a pending harvest reminder with id "5e000000-0000-4000-8000-000000000250" exists for the bed "North"
    And the cultivation log of the gardener "lucia" holds:
      | name     | bed   | type    | date       |
      | tomatoes | North | harvest | 2026-12-01 |
      | leaves   | North | harvest | 2026-12-01 |
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000250" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the cultivation log should be unchanged since it was seeded
    And exactly 1 reminder should be stored

  Scenario: Dismissing a pruning records nothing and plans nothing
    Given a family exists
    And the following named plants exist:
      | key    | name   | knowledge.watering.frequency |
      | tomato | Tomato | weekly                       |
      | basil  | Basil  | daily                        |
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "b1" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000000250" exists for the bed "North"
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000250" with body
      """
      { "status": "dismissed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the cultivation log of "lucia" should hold 0 entries
    And exactly 1 reminder should be stored

  Scenario Outline: A watering that <case> keeps its entry and its next one when its status becomes <status>
    Given a family exists
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy   |
      | watering | recorded | follows | North | 2026-12-10 | <closedBy> |
    And I use If-Match '"1"'
    When I send a PATCH user request to "/api/v1/reminders/<watering>" with body
      """
      { "status": "<status>" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "watering" should match:
      | field   | operator | value    |
      | status  | eq       | <status> |
      | version | eq       | 2        |
    And the reminder "follows" should be stored as it was seeded
    And the stored cultivation log entry "<recorded>" should belong to "lucia" and name "lucia" as its author

    Examples:
      | case                              | closedBy | status    |
      | recorded its work                 |          | pending   |
      | was closed by an entry of the log | entry    | pending   |
      | recorded its work                 |          | dismissed |
