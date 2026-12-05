@reminders
Feature: Take over a reminder the system made or touched
  As a gardener
  I want to move, edit, resolve or delete any reminder the system made or touched
  So that the agenda stays mine even when the app plans for me

  Background:
    Given a bed exists
    And today is "2026-12-02"

  Scenario Outline: Changing a pending system treatment keeps who made it and why
    Given a pending system treatment with id "5e000000-0000-4000-8000-000000000901" for anomaly "aphid" raised by emergenceWindow exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000901" with body
      """
      <body>
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the stored reminder "5e000000-0000-4000-8000-000000000901" should match:
      | field              | operator | value           |
      | <field>            | eq       | <value>         |
      | origin             | eq       | system          |
      | anomalySlug        | eq       | aphid           |
      | cause.kind         | eq       | anomalyRisk     |
      | cause.outlookEntry | eq       | emergenceWindow |

    Examples:
      | change        | body                              | field         | value         |
      | moving it     | { "scheduledDate": "2026-12-20" } | scheduledDate | 2026-12-20    |
      | editing notes | { "notes": "Spray at dusk" }      | notes         | Spray at dusk |
      | completing it | { "status": "completed" }         | status        | completed     |
      | dismissing it | { "status": "dismissed" }         | status        | dismissed     |

  Scenario: Reopening a treatment the system made and closed keeps who made it and drops the code
    Given a system treatment with id "5e000000-0000-4000-8000-000000000902" for anomaly "aphid" completed by the system exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000902" with body
      """
      { "status": "pending" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000902" should match:
      | field       | operator | value   |
      | status      | eq       | pending |
      | origin      | eq       | system  |
      | anomalySlug | eq       | aphid   |
      | cause.kind  | eq       | anomalyRisk |
    And the stored reminder "5e000000-0000-4000-8000-000000000902" should not have the fields "resolutionCode,resolvedAt"

  Scenario: A pending system reminder can be deleted for good
    Given a pending system follow-up reminder with id "5e000000-0000-4000-8000-000000000903" after "5e000000-0000-4000-8000-000000000999" exists for the bed
    When I use If-Match '"0"'
    And I send a DELETE user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000903"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000903"
    And a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000903" should return status 404

  Scenario Outline: The type of <reminder> cannot change
    Given <seed>
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/<id>" with body
      """
      { "type": "pruning" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminder "<id>" should match:
      | field   | operator | value  |
      | type    | eq       | <type> |
      | version | eq       | 0      |

    Examples:
      | reminder                       | id                                   | type      | seed                                                                                                                                                  |
      | a system reminder              | 5e000000-0000-4000-8000-000000000904 | watering  | a pending system follow-up reminder with id "5e000000-0000-4000-8000-000000000904" after "5e000000-0000-4000-8000-000000000999" exists for the bed |
      | a treatment linked to an anomaly | 5e000000-0000-4000-8000-000000000905 | treatment | a pending treatment reminder with id "5e000000-0000-4000-8000-000000000905" linked to anomaly "aphid" exists for the bed                          |

  Scenario: Sending the current type of a system treatment changes nothing
    Given a pending system treatment with id "5e000000-0000-4000-8000-000000000906" for anomaly "aphid" raised by favourableConditions exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000906" with body
      """
      { "type": "treatment" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'

  Scenario: The type of an unlinked reminder of mine still changes
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000907" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000907" with body
      """
      { "type": "pruning" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000907" should match:
      | field | operator | value   |
      | type  | eq       | pruning |

  Scenario: Moving a deferred reminder to another day drops the deferral
    Given a reminder with id "5e000000-0000-4000-8000-000000000908" first due on "2026-12-05" deferred to "2026-12-07" for rain exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000908" with body
      """
      { "scheduledDate": "2026-12-12" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should not have the fields "deferral"
    And the stored reminder "5e000000-0000-4000-8000-000000000908" should not have the fields "deferral"

  Scenario Outline: <change> a deferred reminder keeps the deferral
    Given a <state> reminder with id "5e000000-0000-4000-8000-000000000909" first due on "2026-12-05" deferred to "2026-12-07" for rain exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000909" with body
      """
      <body>
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000909" should match:
      | field                 | operator | value      |
      | deferral.originalDate | eq       | 2026-12-05 |
      | deferral.reason       | eq       | rain       |

    Examples:
      | change             | state     | body                              |
      | Keeping the day of | pending   | { "scheduledDate": "2026-12-07" } |
      | Completing         | pending   | { "status": "completed" }         |
      | Dismissing         | pending   | { "status": "dismissed" }         |
      | Reopening          | completed | { "status": "pending" }           |

  Scenario Outline: <change> a reminder the system closed drops its code
    Given <seed>
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/<id>" with body
      """
      { "status": "<status>" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "<id>" should match:
      | field  | operator | value    |
      | status | eq       | <status> |
    And the stored reminder "<id>" should not have the fields "resolutionCode"

    Examples:
      | change                    | id                                   | status    | seed                                                                                                         |
      | Reopening                 | 5e000000-0000-4000-8000-000000000910 | pending   | a reminder with id "5e000000-0000-4000-8000-000000000910" completed by the system exists for the bed        |
      | Dismissing                | 5e000000-0000-4000-8000-000000000911 | dismissed | a reminder with id "5e000000-0000-4000-8000-000000000911" completed by the system exists for the bed        |
      | Completing                | 5e000000-0000-4000-8000-000000000912 | completed | a reminder with id "5e000000-0000-4000-8000-000000000912" dismissed by the system as bedEmptied exists for the bed |

  Scenario: Asking a reminder the system completed for its current status keeps the code
    Given a reminder with id "5e000000-0000-4000-8000-000000000913" completed by the system exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000913" with body
      """
      { "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the stored reminder "5e000000-0000-4000-8000-000000000913" should match:
      | field          | operator | value        |
      | resolutionCode | eq       | actionLogged |

  Scenario: Adding my reason to a reminder the system dismissed keeps its code
    Given a reminder with id "5e000000-0000-4000-8000-000000000914" dismissed by the system as riskSubsided exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000914" with body
      """
      { "dismissedReason": "The frost killed them" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000914" should match:
      | field           | operator | value                 |
      | status          | eq       | dismissed             |
      | dismissedReason | eq       | The frost killed them |
      | resolutionCode  | eq       | riskSubsided          |
