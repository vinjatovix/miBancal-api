@reminders
Feature: Plan a care reminder
  As a gardener
  I want to plan a care task for one of my beds or one of my living crops
  So that I know what to do and on which day

  Background:
    Given a bed exists

  Scenario: Plan a bed reminder and read it back
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05",
        "notes": "  Use rain water  "
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "id": "5e000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05",
        "status": "pending",
        "notes": "Use rain water",
        "version": 0
      }
      """
    And the response body should not have the fields "plantInstanceId,resolvedAt,dismissedReason"
    And the stored reminder "5e000000-0000-4000-8000-000000000001" should hold no null
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000001"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "id": "5e000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "status": "pending",
        "notes": "Use rain water"
      }
      """

  Scenario: Plan a reminder for a living crop
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000002",
        "scope": "instance",
        "bedId": "<bedId>",
        "plantInstanceId": "<cropId>",
        "type": "pruning",
        "scheduledDate": "2026-12-06"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "scope": "instance",
        "bedId": "<bedId>",
        "plantInstanceId": "<cropId>",
        "type": "pruning",
        "status": "pending"
      }
      """
    And the response body should not have the fields "resolvedAt,notes"
    And the stored reminder "5e000000-0000-4000-8000-000000000002" should hold no null

  Scenario: Plan a reminder due on a day already past
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000003",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "rotation",
        "scheduledDate": "2020-01-15"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract

  Scenario Outline: Plan a reminder for a <type> bed kept <environment>
    Given a bed exists with environment "<environment>" and type "<type>"
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "<id>",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract

    Examples:
      | environment | type    | id                                   |
      | indoor      | seedbed | 5e000000-0000-4000-8000-000000000004 |
      | greenhouse  | seedbed | 5e000000-0000-4000-8000-000000000005 |

  Scenario Outline: Refuse a reminder whose shape is wrong (<case>)
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      <body>
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000010"

    Examples:
      | case                       | body                                                                                                                                                                              |
      | crop scope without crop    | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "instance", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-12-05" }                                     |
      | bed scope naming a crop    | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "plantInstanceId": "<cropId>", "type": "watering", "scheduledDate": "2026-12-05" }          |
      | unknown type               | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "mowing", "scheduledDate": "2026-12-05" }                                           |
      | blank notes                | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-12-05", "notes": "   " }                          |
      | day that does not exist    | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-02-30" }                                         |
      | server-owned status        | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-12-05", "status": "completed" }                   |

  Scenario: Refuse a crop that lives in another bed
    Given a crop exists in the bed
    And a bed exists
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000011",
        "scope": "instance",
        "bedId": "<bedId>",
        "plantInstanceId": "<cropId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000011"

  Scenario: A bed of another gardener is not found
    Given a bed exists for another user
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000012",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000012"

  Scenario: A soft-deleted bed is not found
    Given a soft-deleted bed exists for the current user
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000013",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000013"

  Scenario: A bed that does not exist is not found
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000014",
        "scope": "bed",
        "bedId": "5e0000be-0000-4000-8000-0000000000ff",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000014"

  Scenario: A removed crop is not found
    Given a removed crop with id "5e0000c0-0000-4000-8000-000000000001" exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000015",
        "scope": "instance",
        "bedId": "<bedId>",
        "plantInstanceId": "5e0000c0-0000-4000-8000-000000000001",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000015"

  Scenario: A crop of another gardener is not found
    Given a crop with id "5e0000c0-0000-4000-8000-000000000002" exists for another user
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000016",
        "scope": "instance",
        "bedId": "<bedId>",
        "plantInstanceId": "5e0000c0-0000-4000-8000-000000000002",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000016"

  Scenario Outline: A crop that no longer grows cannot get a reminder (<growth>)
    Given a <growth> crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000017",
        "scope": "instance",
        "bedId": "<bedId>",
        "plantInstanceId": "<cropId>",
        "type": "harvest",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000017"

    Examples:
      | growth    |
      | harvested |
      | dead      |

  Scenario: A reused id is a conflict
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000018" exists for the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000018",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "pruning",
        "scheduledDate": "2026-12-09"
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000018" should match:
      | field         | operator | value      |
      | type          | eq       | watering   |
      | scheduledDate | eq       | 2026-12-05 |

  Scenario: Planning needs an authenticated gardener
    When I send a POST request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000019",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 401
    And response matches OpenAPI contract
