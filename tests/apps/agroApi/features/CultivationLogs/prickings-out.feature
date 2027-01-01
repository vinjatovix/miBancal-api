@cultivation-log
Feature: A move of crops records itself in the log
  As a gardener
  I want a move of crops to write itself as a pricking out or as a transplant
  So that I do not write it by hand and one line holds the crops of a species

  Background:
    Given today is "2026-06-10"
    And a family exists
    And a plant named "Lechuga" with min spacing 1 exists
    And a plant named "Tomate" with min spacing 1 exists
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
      | bed   | date       | crops   |
      | <bed> | 2026-06-10 | lechuga |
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
      | bed   | date       | crops      |
      | Norte | 2026-06-10 | trasplante |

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
    And the stored reminder "plan" should match:
      | field          | operator | value        |
      | bedId          | eq       | <Bandeja2>   |
      | status         | eq       | completed    |
      | resolutionCode | eq       | actionLogged |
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
      | Norte | 2026-06-10 | t1    |
      | Norte | 2026-06-10 | t2    |

  Scenario Outline: 12 lettuces and <count> tomatoes that move together to <bed> leave two lines
    Given the bed "Bandeja1" has 12 growing crops of the plant "Lechuga" called "lechuga"
    And the bed "Bandeja1" has <count> growing crops of the plant "Tomate" called "tomate"
    When the signed-in gardener transplants on "2026-06-10":
      | crops           | bed   |
      | lechuga, tomate | <bed> |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these <type> entries:
      | scope   | bed   | date       | crops   |
      | crops   | <bed> | 2026-06-10 | lechuga |
      | <scope> | <bed> | 2026-06-10 | tomate  |
    And the log of "lucia" should hold no <other> entry
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
    Then the response status code should be 200
    And response matches OpenAPI contract

    Examples:
      | count | bed      | type        | scope    | other       |
      | 6     | Norte    | transplant  | crops    | prickingOut |
      | 1     | Norte    | transplant  | instance | prickingOut |
      | 1     | Bandeja2 | prickingOut | crops    | transplant  |

  Scenario: A move that does not fit for one of its crops moves none and leaves the log empty
    Given the bed "Bandeja1" has 3 growing crops of the plant "Lechuga" called "lechuga"
    When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
      """
      {
        "transplantedAt": "2026-06-10",
        "items": [
          { "id": "<lechuga.1>", "version": 0, "bedId": "<Norte>", "position": { "x": 20, "y": 20 } },
          { "id": "<lechuga.2>", "version": 0, "bedId": "<Norte>", "position": { "x": 60, "y": 20 } },
          { "id": "<lechuga.3>", "version": 0, "bedId": "<Norte>", "position": { "x": 500, "y": 20 } }
        ]
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored crops "lechuga.1, lechuga.2, lechuga.3" should still be in bed "Bandeja1" at version 0
    And the log of "lucia" should hold no transplant entry

  Scenario Outline: The log filtered by <crop> gives <entries>
    Given the bed "Norte" has 3 growing crops of the plant "Lechuga" called "lechuga"
    And the bed "Norte" has 1 growing crop of the plant "Lechuga" called "otra"
    And the cultivation log of the gardener "lucia" holds:
      | name     | type       | crops                           | from     | bed   | author |
      | traslado | transplant | lechuga.1, lechuga.2, lechuga.3 | Bandeja1 | Norte | lucia  |
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][eq]=<<crop>>"
    Then the response status code should be 200
    And the listed ids should be exactly those of "<entries>"
    And response matches OpenAPI contract

    Examples:
      | crop      | entries  |
      | lechuga.1 | traslado |
      | lechuga.3 | traslado |
      | otra.1    |          |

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
