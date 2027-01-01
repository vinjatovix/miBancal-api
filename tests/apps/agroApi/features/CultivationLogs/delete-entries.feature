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

  Scenario: The deletion of a planting leaves its bought seedlings as they are
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" planted these bought seedlings:
      | name  | count | bed   | plantedAt  | nursery           |
      | fresa | 3     | Norte | 2026-06-08 | Vivero del barrio |
    And the planting of the crop "fresa1" is called "plantacion"
    And the gardener "lucia" is signed in
    When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<plantacion>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold no seedlingPlanting entry
    And the crops "fresa" should be stored as bought on "2026-06-08" from "Vivero del barrio" at version 0

  Scenario: The record of a bought seedling sent again writes the planting that was deleted
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plantedAt  | nursery           |
      | fresa | Norte | 2026-06-08 | Vivero del barrio |
    And the planting of the crop "fresa" was deleted from the log
    And the gardener "lucia" is signed in
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "boughtSeedling": { "plantedAt": "2026-06-08" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | nursery           | crops |
      | Norte | 2026-06-08 | Vivero del barrio | fresa |

  Scenario Outline: An editor gets <status> when they delete a planting recorded by <author>
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has a bed named "Norte"
    And the gardener "marta" edits the location "Huerta"
    And the gardener "<author>" planted these bought seedlings:
      | name  | bed   | plantedAt  |
      | fresa | Norte | 2026-06-08 |
    And the planting of the crop "fresa" is called "plantacion"
    And the gardener "marta" is signed in
    When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<plantacion>"
    Then the response status code should be <status>
    And response matches OpenAPI contract
    And the cultivation log of "lucia" should hold <count> entries
    And the crops "fresa" should be stored as bought on "2026-06-08" at version 0

    Examples:
      | author | status | count |
      | marta  | 204    | 0     |
      | lucia  | 403    | 1     |
