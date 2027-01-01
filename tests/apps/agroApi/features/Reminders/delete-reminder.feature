@reminders
Feature: Delete a reminder
  As a gardener
  I want to remove a reminder I no longer need, whatever its state
  So that my agenda keeps only the tasks I care about

  Background:
    Given a bed exists

  Scenario Outline: Delete a <state> reminder for good
    Given <seed>
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/reminders/<id>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no reminder should be stored with id "<id>"

    Examples:
      | state     | id                                   | seed                                                                                       |
      | pending   | 5e000000-0000-4000-8000-000000000401 | a pending watering reminder with id "5e000000-0000-4000-8000-000000000401" exists for the bed |
      | completed | 5e000000-0000-4000-8000-000000000402 | a completed reminder with id "5e000000-0000-4000-8000-000000000402" exists                 |
      | dismissed | 5e000000-0000-4000-8000-000000000403 | a dismissed reminder with id "5e000000-0000-4000-8000-000000000403" and reason "Frost" exists |

  Scenario: A deleted reminder is no longer found
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000404" exists for the bed
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000404"
    Then the response status code should be 204
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000404"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: A reminder of another gardener is not found and stays stored
    Given a reminder with id "5e000000-0000-4000-8000-000000000405" exists for another user
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000405"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000405" should match:
      | field  | operator | value   |
      | status | eq       | pending |

  Scenario: A deletion needs the current version
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000406" exists for the bed
    When I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000406"
    Then the response status code should be 428
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000406" should match:
      | field  | operator | value   |
      | status | eq       | pending |

  Scenario: A stale version keeps the reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000407" exists for the bed
    When I use If-Match '"2"'
    And I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000407"
    Then the response status code should be 412
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000407" should match:
      | field   | operator | value |
      | version | eq       | 0     |

  Scenario: Delete a reminder whose crop was removed
    Given a removed crop with id "5e0000c0-0000-4000-8000-000000000401" exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000408" exists for the crop
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000408"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000408"

  Scenario: Delete a reminder whose bed was soft-deleted
    Given a soft-deleted bed exists for the current user
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000409" exists for the bed
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000409"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000409"

  Scenario: Deleting a watering completed with its work keeps its entry and its next one
    Given a family exists
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    And I use If-Match '"1"'
    When I send a DELETE user request to "/api/v1/reminders/<watering>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no reminder should be stored with id "watering"
    And the reminder "follows" should be stored as it was seeded
    And the stored cultivation log entry "<recorded>" should belong to "lucia" and name "lucia" as its author
