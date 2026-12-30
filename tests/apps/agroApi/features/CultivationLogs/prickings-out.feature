@cultivation-log
Feature: A pricking out records itself in the log
  As a gardener
  I want a move of crops to a seedbed to write itself as a pricking out
  So that I do not write it by hand and my log gives it its true name

  Background:
    Given today is "2026-06-10"
    And a family exists
    And a plant named "Lechuga" with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has these beds:
      | name     | type       | x   | y   | width | height |
      | Bandeja1 | seedbed    | 0   | 0   | 200   | 200    |
      | Bandeja2 | seedbed    | 300 | 0   | 200   | 200    |
      | Bandeja3 | seedbed    | 600 | 0   | 200   | 200    |
      | Norte    | raised_bed | 900 | 0   | 200   | 200    |
      | Maceta   | container  | 900 | 300 | 100   | 100    |
    And the gardener "lucia" is signed in

  Scenario: Thirty seedlings in a seedbed move together to another seedbed
    When the signed-in gardener places in the bed "Bandeja1":
      | name    | count | plant   | sownAt     |
      | lechuga | 30    | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener transplants on "2026-06-10":
      | crops   | bed      |
      | lechuga | Bandeja2 |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these prickingOut entries:
      | bed      | date       | crops   |
      | Bandeja2 | 2026-06-10 | lechuga |
    And the log of "lucia" should hold no transplant entry

  Scenario Outline: Seedlings in a seedbed move to a bed that is not a seedbed, a pot included
    When the signed-in gardener places in the bed "Bandeja1":
      | name    | count | plant   | sownAt     |
      | lechuga | 2     | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener transplants on "2026-06-10":
      | crops   | bed   |
      | lechuga | <bed> |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these transplant entries:
      | bed   | date       | crops    |
      | <bed> | 2026-06-10 | lechuga1 |
      | <bed> | 2026-06-10 | lechuga2 |
    And the log of "lucia" should hold no prickingOut entry

    Examples:
      | bed    |
      | Norte  |
      | Maceta |

  Scenario: A request moves some plants to a seedbed and others to a garden bed
    When the signed-in gardener places in the bed "Bandeja1":
      | name       | count | plant   | sownAt     |
      | bandeja    | 2     | Lechuga | 2026-06-01 |
      | trasplante | 2     | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener transplants on "2026-06-10":
      | crops      | bed      |
      | bandeja    | Bandeja2 |
      | trasplante | Norte    |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these prickingOut entries:
      | bed      | date       | crops   |
      | Bandeja2 | 2026-06-10 | bandeja |
    And the log of "lucia" should hold these transplant entries:
      | bed   | date       | crops       |
      | Norte | 2026-06-10 | trasplante1 |
      | Norte | 2026-06-10 | trasplante2 |

  Scenario: Destination of a pricking out later stops being a seedbed
    When the signed-in gardener places in the bed "Bandeja1":
      | name    | plant   | sownAt     |
      | lechuga | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener transplants on "2026-06-10":
      | crops   | bed      |
      | lechuga | Bandeja2 |
    Then the response status code should be 200
    And the log of "lucia" should hold these prickingOut entries:
      | bed      | date       | crops   |
      | Bandeja2 | 2026-06-10 | lechuga |
    Given I use If-Match '"1"'
    When I send a PATCH logged-in request to "/api/v1/beds/<Bandeja2>" with body
      """
      {
        "bedType": "container"
      }
      """
    Then the response status code should be 200
    And the log of "lucia" should hold these prickingOut entries:
      | bed      | date       | crops   |
      | Bandeja2 | 2026-06-10 | lechuga |
    And the log of "lucia" should hold no transplant entry

  Scenario: A pending reminder to prick out 30 seedlings is completed on the day it is due
    When the signed-in gardener places in the bed "Bandeja1":
      | name    | count | plant   | sownAt     |
      | lechuga | 30    | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    And the gardener "lucia" has these reminders:
      | name | bed      | crop    | type        | day        |
      | plan | Bandeja1 | lechuga | prickingOut | 2026-06-10 |
    When the signed-in gardener transplants on "2026-06-10":
      | crops   | bed      |
      | lechuga | Bandeja2 |
    Then the response status code should be 200
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the stored reminder "plan" should match:
      | field          | operator | value        |
      | bedId          | eq       | <Bandeja2>   |
      | status         | eq       | completed    |
      | resolutionCode | eq       | actionLogged |

  Scenario: A pending reminder to prick out a whole tray stays pending until completed by hand
    When the signed-in gardener places in the bed "Bandeja1":
      | name    | count | plant   | sownAt     |
      | lechuga | 30    | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    And the gardener "lucia" has these reminders:
      | name | bed      | type        | day        |
      | plan | Bandeja1 | prickingOut | 2026-06-10 |
    When the signed-in gardener transplants on "2026-06-10":
      | crops   | bed      |
      | lechuga | Bandeja2 |
    Then the response status code should be 200
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the reminder "plan" should be stored as it was seeded

  Scenario: A pending reminder to transplant some seedlings stays pending when they move to a seedbed
    When the signed-in gardener places in the bed "Bandeja1":
      | name    | count | plant   | sownAt     |
      | lechuga | 3     | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    And the gardener "lucia" has these reminders:
      | name | bed      | crop    | type       | day        |
      | plan | Bandeja1 | lechuga | transplant | 2026-06-10 |
    When the signed-in gardener transplants on "2026-06-10":
      | crops   | bed      |
      | lechuga | Bandeja2 |
    Then the response status code should be 200
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the stored reminder "plan" should match:
      | field  | operator | value      |
      | bedId  | eq       | <Bandeja2> |
      | status | eq       | pending    |

  Scenario: Crops of two trays that move to a third one and to a garden bed in one request
    When the signed-in gardener places in the bed "Bandeja1":
      | name | count | plant   | sownAt     |
      | p1   | 2     | Lechuga | 2026-06-01 |
      | t1   | 2     | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener places in the bed "Bandeja2":
      | name | count | plant   | sownAt     |
      | p2   | 2     | Lechuga | 2026-06-01 |
      | t2   | 2     | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener transplants on "2026-06-10":
      | crops  | bed      |
      | p1, p2 | Bandeja3 |
      | t1, t2 | Norte    |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these prickingOut entries:
      | bed      | date       | crops |
      | Bandeja3 | 2026-06-10 | p1    |
      | Bandeja3 | 2026-06-10 | p2    |
    And the log of "lucia" should hold these transplant entries:
      | bed   | date       | crops |
      | Norte | 2026-06-10 | t11   |
      | Norte | 2026-06-10 | t12   |
      | Norte | 2026-06-10 | t21   |
      | Norte | 2026-06-10 | t22   |

  Scenario: A transplant recorded by hand for a move to a seedbed is accepted
    When the signed-in gardener places in the bed "Bandeja1":
      | name    | plant   | sownAt     |
      | lechuga | Lechuga | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener transplants on "2026-06-10":
      | crops   | bed      |
      | lechuga | Bandeja2 |
    Then the response status code should be 200
    And the log of "lucia" should hold these prickingOut entries:
      | bed      | date       | crops   |
      | Bandeja2 | 2026-06-10 | lechuga |
    When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000001",
        "scope": "instance",
        "plantInstanceId": "<lechuga>",
        "type": "transplant",
        "date": "2026-06-10",
        "details": {
          "fromBedId": "<Bandeja1>",
          "toBedId": "<Bandeja2>"
        }
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the log of "lucia" should hold these prickingOut entries:
      | bed      | date       | crops   |
      | Bandeja2 | 2026-06-10 | lechuga |
    And the log of "lucia" should hold these transplant entries:
      | bed      | date       | crops   |
      | Bandeja2 | 2026-06-10 | lechuga |
