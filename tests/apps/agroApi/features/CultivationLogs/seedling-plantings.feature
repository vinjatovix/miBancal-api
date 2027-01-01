@cultivation-log
Feature: The planting of bought seedlings writes itself in the log
  As a gardener who buys seedlings
  I want the day I planted them to be in my log
  So that I know later when they arrived and from which nursery

  Background:
    Given today is "2026-06-10"
    And a family exists
    And a plant named "Fresa" with min spacing 1 exists
    And a plant named "Lechuga" with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has these beds:
      | name    | type       | x   | y | width | height |
      | Norte   | raised_bed | 0   | 0 | 200   | 200    |
      | Bandeja | seedbed    | 300 | 0 | 200   | 200    |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in

  Scenario: Six strawberries of one nursery are one line of the log
    When the signed-in gardener places in the bed "Norte":
      | name  | count | plant | sownAt     | boughtOn   | nursery           |
      | fresa | 6     | Fresa | 2026-03-25 | 2026-06-10 | Vivero del barrio |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | scope | bed   | date       | author | nursery           | crops |
      | crops | Norte | 2026-06-10 | lucia  | Vivero del barrio | fresa |
    And the log of "lucia" should hold no sowing entry
    And the log of "lucia" should hold no transplant entry

  Scenario: The planting is read with its crops and its nursery
    Given the gardener "lucia" planted these bought seedlings:
      | name  | count | bed   | plant | plantedAt  | nursery           |
      | fresa | 6     | Norte | Fresa | 2026-06-08 | Vivero del barrio |
    And the planting of the crop "fresa1" is called "plantacion"
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<plantacion>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "type": "seedlingPlanting", "scope": "crops", "date": "2026-06-08", "bedId": "<Norte>", "bedName": "Norte",
        "details": { "nursery": "Vivero del barrio" }, "recordedBy": "lucia"
      }
      """

  Scenario: The planting is found from any of its crops
    Given the gardener "lucia" planted these bought seedlings:
      | name  | count | bed   | plant | plantedAt  |
      | fresa | 6     | Norte | Fresa | 2026-06-08 |
    And the planting of the crop "fresa1" is called "plantacion"
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][eq]=<fresa6>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed ids should be exactly those of "plantacion"

  Scenario: One seedling placed alone is a set of one crop
    When I send a POST logged-in request to "/api/v1/plant-instances" with body
      """
      {
        "id": "7e000000-0000-4000-8000-000000000001", "bedId": "<Norte>", "plantId": "<Fresa>",
        "sownAt": "2026-03-25", "boughtSeedling": { "plantedAt": "2026-06-08" }, "position": { "x": 50, "y": 50 }
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the crop of the response is called "fresa"
    And the log of "lucia" should hold these seedlingPlanting entries:
      | scope | bed   | date       | crops |
      | crops | Norte | 2026-06-08 | fresa |

  Scenario: Later strawberries of the same bed, day and nursery join that line
    Given the gardener "lucia" planted these bought seedlings:
      | name  | count | bed   | plant | plantedAt  | nursery           |
      | fresa | 6     | Norte | Fresa | 2026-06-08 | Vivero del barrio |
    When the signed-in gardener places in the bed "Norte":
      | name  | count | plant | sownAt     | boughtOn   | nursery           | y   |
      | nueva | 2     | Fresa | 2026-03-25 | 2026-06-08 | Vivero del barrio | 100 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | nursery           | crops        |
      | Norte | 2026-06-08 | Vivero del barrio | fresa, nueva |

  Scenario: Two species planted together are two lines
    When the signed-in gardener places in the bed "Norte":
      | name    | count | plant   | sownAt     | boughtOn   |
      | fresa   | 3     | Fresa   | 2026-03-25 | 2026-06-10 |
      | lechuga | 2     | Lechuga | 2026-03-25 | 2026-06-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | crops   |
      | Norte | 2026-06-10 | fresa   |
      | Norte | 2026-06-10 | lechuga |

  Scenario: Seedlings of two nurseries, and those of an unknown one, are three lines
    When the signed-in gardener places in the bed "Norte":
      | name      | count | plant | sownAt     | boughtOn   | nursery           |
      | barrio    | 2     | Fresa | 2026-03-25 | 2026-06-10 | Vivero del barrio |
      | mercado   | 2     | Fresa | 2026-03-25 | 2026-06-10 | Mercado           |
      | sinnombre | 1     | Fresa | 2026-03-25 | 2026-06-10 |                   |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | nursery           | crops     |
      | Norte | 2026-06-10 | Vivero del barrio | barrio    |
      | Norte | 2026-06-10 | Mercado           | mercado   |
      | Norte | 2026-06-10 |                   | sinnombre |

  Scenario: The seedling of an editor is another line in the log of the owner
    Given the gardener "lucia" planted these bought seedlings:
      | name  | count | bed   | plant | plantedAt  |
      | fresa | 6     | Norte | Fresa | 2026-06-08 |
    And the gardener "marta" is signed in
    When the signed-in gardener places in the bed "Norte":
      | name | plant | sownAt     | boughtOn   | y   |
      | otra | Fresa | 2026-03-25 | 2026-06-08 | 100 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the log of "marta" should hold no seedlingPlanting entry
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | author | crops |
      | Norte | 2026-06-08 | lucia  | fresa |
      | Norte | 2026-06-08 | marta  | otra  |

  Scenario: A batch with a seedling planted before it was sown is refused and nothing is written
    When the signed-in gardener places in the bed "Norte":
      | name  | plant | sownAt     | boughtOn   |
      | buena | Fresa | 2026-03-25 | 2026-06-10 |
      | mala  | Fresa | 2026-06-09 | 2026-06-01 |
    Then the response status code should be 400
    And response matches OpenAPI contract
    And none of the crops "buena, mala" should be stored
    And the log of "lucia" should hold no seedlingPlanting entry

  Scenario: A planting planned for later writes nothing yet
    When the signed-in gardener places in the bed "Norte":
      | name  | plant | sownAt     | boughtOn   |
      | fresa | Fresa | 2026-03-25 | 2026-06-20 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the crops "fresa" should be stored as bought on "2026-06-20" at version 0
    And the log of "lucia" should hold no seedlingPlanting entry

  Scenario: A seedling that goes first to a seedbed has the same line
    When the signed-in gardener places in the bed "Bandeja":
      | name  | count | plant | sownAt     | boughtOn   |
      | fresa | 2     | Fresa | 2026-03-25 | 2026-06-10 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed     | date       | crops |
      | Bandeja | 2026-06-10 | fresa |
    And the log of "lucia" should hold no prickingOut entry

  Scenario: The reminder to transplant the bed stays pending
    Given the gardener "lucia" has these reminders:
      | name       | type       | bed   | day        |
      | trasplante | transplant | Norte | 2026-06-10 |
    When the signed-in gardener places in the bed "Norte":
      | name  | plant | sownAt     | boughtOn   |
      | fresa | Fresa | 2026-03-25 | 2026-06-10 |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminders should be unchanged since they were seeded
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | crops |
      | Norte | 2026-06-10 | fresa |

  Scenario: Nobody records a planting by hand
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  |
      | fresa | Norte | Fresa | 2026-06-20 |
    When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7e000000-0000-4000-8000-000000000002", "scope": "crops", "bedId": "<Norte>", "plantInstanceIds": ["<fresa>"],
        "type": "seedlingPlanting", "date": "2026-06-10"
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "type"
    And the log of "lucia" should hold no seedlingPlanting entry
