@reminders
Feature: Tell my own reminders from the ones the system makes
  As a gardener
  I want every reminder to say who made it
  So that I know which tasks I planned and which ones the app planned for me

  Background:
    Given a bed exists

  Scenario: A reminder I plan is mine and carries no system fields
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000601",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "id": "5e000000-0000-4000-8000-000000000601", "origin": "user" }
      """
    And the response body should not have the fields "cause,deferral,resolutionCode"
    And the stored reminder "5e000000-0000-4000-8000-000000000601" should match:
      | field  | operator | value |
      | origin | eq       | user  |
    And the stored reminder "5e000000-0000-4000-8000-000000000601" should not have the fields "cause,deferral,resolutionCode"

  Scenario: A follow-up made by the system says so when read by id
    Given a pending system follow-up reminder with id "5e000000-0000-4000-8000-000000000602" after "5e000000-0000-4000-8000-000000000699" exists for the bed
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000602"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "id": "5e000000-0000-4000-8000-000000000602",
        "origin": "system",
        "cause": {
          "kind": "followUp",
          "previousReminderId": "5e000000-0000-4000-8000-000000000699"
        }
      }
      """

  Scenario: The agenda tells my reminders from the system ones
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000603" exists for the bed
    And a pending system follow-up reminder with id "5e000000-0000-4000-8000-000000000604" after "5e000000-0000-4000-8000-000000000603" exists for the bed
    When I send a GET user request to "/api/v1/reminders"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "origin" should be "user,system"

  Scenario Outline: A reminder I plan cannot carry the system field <field>
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000605",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05",
        "<field>": <value>
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000605"

    Examples:
      | field          | value                                                                    |
      | origin         | "system"                                                                 |
      | cause          | { "kind": "followUp", "previousReminderId": "5e000000-0000-4000-8000-000000000699" } |
      | deferral       | { "originalDate": "2026-12-01", "reason": "rain" }                      |
      | resolutionCode | "actionLogged"                                                           |

  Scenario Outline: A reminder cannot be edited to carry the system field <field>
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000000606" linked to anomaly "aphid" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000606" with body
      """
      { "<field>": <value> }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000606" should match:
      | field       | operator | value |
      | origin      | eq       | user  |
      | anomalySlug | eq       | aphid |
      | version     | eq       | 0     |
    And the stored reminder "5e000000-0000-4000-8000-000000000606" should not have the fields "cause,deferral,resolutionCode"

    Examples:
      | field          | value                                                                    |
      | origin         | "system"                                                                 |
      | cause          | { "kind": "followUp", "previousReminderId": "5e000000-0000-4000-8000-000000000699" } |
      | anomalySlug    | "whitefly"                                                               |
      | deferral       | { "originalDate": "2026-12-01", "reason": "rain" }                      |
      | resolutionCode | "actionLogged"                                                           |
