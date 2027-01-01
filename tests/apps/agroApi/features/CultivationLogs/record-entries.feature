@cultivation-log
Feature: Write down the work done in the garden
  As a gardener
  I want to record what I did on a bed or on one crop
  So that I can look it up later

  Background:
    Given today is "2026-12-19"

  Scenario: Record the watering of a bed
    Given a bed exists
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "date": "2026-12-19",
        "details": { "amountLiters": 12 },
        "notes": "  With rain water  "
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"1797681600000"'
    And the response body should contain
      """
      {
        "id": "7c000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "bedName": "Test bed",
        "locationId": "<locationId>",
        "cropsSnapshot": [],
        "type": "watering",
        "date": "2026-12-19",
        "details": { "amountLiters": 12 },
        "notes": "With rain water",
        "recordedAt": "2026-12-19T12:00:00.000Z"
      }
      """
    And the stored cultivation log entry "7c000000-0000-4000-8000-000000000001" should be the one in the response

  Scenario: The treatment of a crop holds the bed the crop was in
    Given a bed exists
    And a crop sown on "2026-03-01" exists in the bed at 50, 50
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000002",
        "scope": "instance",
        "plantInstanceId": "<cropId>",
        "type": "treatment",
        "date": "2026-12-18",
        "details": {
          "target": "pest",
          "product": { "name": "Potassium soap" },
          "concentration": { "value": 10, "unit": "ml/l" }
        }
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body matches "<bedId>" for field "bedId"
    And the response body matches "<cropId>" for field "plantInstanceId"
    And the stored cultivation log entry "7c000000-0000-4000-8000-000000000002" should be the one in the response

  Scenario: The harvest of a bed names the plant harvested
    Given a bed exists
    And a family exists
    And a plant exists
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000003",
        "scope": "bed",
        "bedId": "<bedId>",
        "plantId": "<plantId>",
        "type": "harvest",
        "date": "2026-12-19",
        "details": { "yieldGrams": 2000 }
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body matches "<plantId>" for field "plantId"
    And the stored cultivation log entry "7c000000-0000-4000-8000-000000000003" should be the one in the response

  Scenario: An id the gardener already used is refused
    Given a bed exists
    And the cultivation log of the user holds:
      | name  | type    | scope |
      | first | pruning | bed   |
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "<first>",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "date": "2026-12-19"
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the cultivation log should be unchanged since it was seeded

  Scenario: An id another gardener used is refused without a word about their entry
    Given a bed exists
    And the cultivation log of another user holds:
      | name    | type    | scope | bed   |
      | foreign | pruning | bed   | Their |
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "<foreign>",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "date": "2026-12-19"
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the response body should not have the fields "scope,bedId,plantId,type,date,details,notes,recordedAt,userId"
    And the response body should not echo "pruning"
    And the response body should not echo "Under the leaves"
    And the cultivation log should be unchanged since it was seeded

  Scenario: The bed of another gardener is not found
    Given a bed exists for another user
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000004",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "date": "2026-12-19"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000004"

  Scenario Outline: <refusal> is refused and nothing is stored
    Given a bed exists
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000005",
        "scope": "bed",
        "bedId": "<bedId>",
        "date": "2026-12-19",
        "type": "<type>",
        <fields>
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<key>"
    And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000005"

    Examples:
      | refusal                               | type     | fields                            | key                  |
      | A bed harvest without its plant       | harvest  | "details": { "yieldGrams": 300 }  | plantId              |
      | A detail the type does not know       | watering | "details": { "yieldGrams": 300 }  | details.yieldGrams   |
      | An amount of nothing                  | watering | "details": { "amountLiters": 0 }  | details.amountLiters |
      | An explicit null in an optional field | watering | "notes": null                     | notes                |
      | A handover, which only the API writes | handover | "details": { "direction": "arrival" } | type           |

  Scenario: Nobody records without signing in
    Given a bed exists
    When I send a POST request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000006",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "date": "2026-12-19"
      }
      """
    Then the response status code should be 401
    And response matches OpenAPI contract
    And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000006"
