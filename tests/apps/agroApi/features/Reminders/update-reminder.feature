@reminders
Feature: Reschedule or correct a pending care task
  As a gardener
  I want to move a reminder to another day, change its type or its notes
  So that my agenda follows the season without planning the task again

  Background:
    Given a bed exists
    And today is "2026-12-02"

  Scenario: Move a pending reminder to another day
    Given a pending reminder with id "5e000000-0000-4000-8000-000000000301" and notes "Use rain water" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000301" with body
      """
      { "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the stored reminder "5e000000-0000-4000-8000-000000000301" should match:
      | field         | operator | value          |
      | scheduledDate | eq       | 2026-12-09     |
      | type          | eq       | watering       |
      | notes         | eq       | Use rain water |
      | status        | eq       | pending        |

  Scenario: Change the type of a pending reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000302" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000302" with body
      """
      { "type": "fertilization" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000302" should match:
      | field         | operator | value         |
      | type          | eq       | fertilization |
      | scheduledDate | eq       | 2026-12-05    |

  Scenario: Clear the notes of a pending reminder
    Given a pending reminder with id "5e000000-0000-4000-8000-000000000303" and notes "Use rain water" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000303" with body
      """
      { "notes": null }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should not have the fields "notes"
    And the stored reminder "5e000000-0000-4000-8000-000000000303" should match:
      | field | operator | value |
      | notes | absent   |       |
    And the stored reminder "5e000000-0000-4000-8000-000000000303" should hold no null

  Scenario: Omitted notes stay as they were
    Given a pending reminder with id "5e000000-0000-4000-8000-000000000304" and notes "Use rain water" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000304" with body
      """
      { "type": "pruning" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000304" should match:
      | field | operator | value          |
      | notes | eq       | Use rain water |
      | type  | eq       | pruning        |

  Scenario: A resolved reminder keeps its details
    Given a completed reminder with id "5e000000-0000-4000-8000-000000000305" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000305" with body
      """
      { "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000305" should match:
      | field         | operator | value      |
      | scheduledDate | eq       | 2026-12-05 |
      | version       | eq       | 0          |

  Scenario: Reopen and reschedule in one request
    Given a completed reminder with id "5e000000-0000-4000-8000-000000000306" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000306" with body
      """
      { "status": "pending", "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000306" should match:
      | field         | operator | value      |
      | status        | eq       | pending    |
      | scheduledDate | eq       | 2026-12-09 |
      | resolvedAt    | absent   |            |

  Scenario: Reschedule and complete in one request
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000307" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000307" with body
      """
      { "scheduledDate": "2026-12-01", "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000307" should match:
      | field         | operator | value                    |
      | status        | eq       | completed                |
      | scheduledDate | eq       | 2026-12-01               |
      | resolvedAt    | eq       | 2026-12-02T12:00:00.000Z |

  Scenario Outline: The target of a reminder never changes (<field>)
    Given a crop exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000308" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000308" with body
      """
      { "<field>": "<value>" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000308" should match:
      | field   | operator | value |
      | scope   | eq       | bed   |
      | version | eq       | 0     |

    Examples:
      | field           | value    |
      | scope           | instance |
      | bedId           | <bedId>  |
      | plantInstanceId | <cropId> |

  Scenario: Blank notes are refused
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000309" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000309" with body
      """
      { "notes": "   " }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract

  Scenario: A correction needs the current version
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000310" exists for the bed
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000310" with body
      """
      { "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 428
    And response matches OpenAPI contract
