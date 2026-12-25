@cultivation-log
Feature: Remove a mistaken entry
  As a gardener
  I want to delete an entry I recorded by mistake
  So that I can record it again as it was

  Scenario: Delete an entry for good and nothing else
    Given the cultivation log of the user holds:
      | name    | bed   |
      | mistake | North |
      | kept    | North |
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<mistake>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no cultivation log entry should be stored with id "<mistake>"
    And only the entry "mistake" should be gone from the cultivation log

  Scenario: Deleting the entry of a crop leaves the bed and the crop as they were
    Given a bed exists
    And a crop sown on "2026-03-01" exists in the bed at 50, 50
    And I record the current bed
    And the cultivation log of the user holds:
      | name    | type    | scope    | bed   | crop   |
      | mistake | pruning | instance | bedId | cropId |
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<mistake>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the bed should be unchanged
    And the crop should be stored at 50, 50

  Scenario: A deleted entry is no longer found
    Given a cultivation log entry "mistake" of the user was recorded and deleted
    When I send a GET user request to "/api/v1/cultivation-log-entries/<mistake>"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: The id of a deleted entry can be used again
    Given today is "2026-12-19"
    And a bed exists
    And a cultivation log entry "mistake" of the user was recorded and deleted
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "<mistake>",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "date": "2026-12-19"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the stored cultivation log entry "<mistake>" should be the one in the response

  Scenario: The entry of another gardener is not found and stays
    Given the cultivation log of another user holds:
      | name    |
      | foreign |
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<foreign>"
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the cultivation log should be unchanged since it was seeded

  Scenario: An id that names no entry is not found
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/7c000000-0000-4000-8000-000000000001"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: An id that is not a UUID is refused
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/nope"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "id"

  Scenario: Nobody deletes without signing in
    Given the cultivation log of the user holds:
      | name  |
      | entry |
    When I send a DELETE request to "/api/v1/cultivation-log-entries/<entry>"
    Then the response status code should be 401
    And response matches OpenAPI contract
    And the cultivation log should be unchanged since it was seeded
