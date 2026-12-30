@cultivation-log
Feature: A thinning records itself in the log
  As a gardener
  I want a removal of crops as thinned to write itself in my log
  So that I do not write the same thinning twice

  Background:
    Given today is "2026-06-10"
    And a family exists
    And a plant named "Zanahoria" with min spacing 1 exists
    And a plant named "Rabano" with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has these beds:
      | name    | type       | x   | y | width | height |
      | Norte   | raised_bed | 0   | 0 | 200   | 200    |
      | Bandeja | seedbed    | 300 | 0 | 200   | 200    |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in

  Scenario: Twenty carrots in a bed, eight removed together as thinned
    When the signed-in gardener places in the bed "Norte":
      | name  | count | plant     | sownAt     |
      | ralea | 8     | Zanahoria | 2026-06-01 |
      | resto | 12    | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  |
      | ralea | thinned |
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold these thinning entries:
      | bed   | date       | crops |
      | Norte | 2026-06-10 | ralea |

  Scenario: Crops removed as thinned with a past day
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  | endedAt    |
      | mata  | thinned | 2026-06-05 |
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold these thinning entries:
      | bed   | date       | crops |
      | Norte | 2026-06-05 | mata  |

  Scenario: Crops removed as thinned without a day
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  |
      | mata  | thinned |
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold these thinning entries:
      | bed   | date       | crops |
      | Norte | 2026-06-10 | mata  |

  Scenario Outline: Removal carrying <case> is refused and nothing changes
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-05 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  | endedAt   |
      | mata  | thinned | <endedAt> |
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "items.0.endedAt"
    And the log of "lucia" should hold no thinning entry
    And the bed "Norte" should hold 1 active crops

    Examples:
      | case                            | endedAt    |
      | a day that has not started      | 2026-06-20 |
      | a day before the crop was there | 2026-06-01 |

  Scenario Outline: A crop removed as <reason> writes no thinning
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason   |
      | mata  | <reason> |
    Then the response status code should be 204
    And the log of "lucia" should hold no thinning entry

    Examples:
      | reason         |
      | harvested      |
      | dead           |
      | not_germinated |
      | mistake        |

  Scenario: A thinning deleted from the log leaves its crops removed
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  |
      | mata  | thinned |
    Then the response status code should be 204
    Given the thinning of the crop "mata" is called "raleo"
    When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<raleo>"
    Then the response status code should be 204
    And no cultivation log entry should be stored with id "<raleo>"
    And the bed "Norte" should hold 0 active crops

  Scenario: A crop thinned on a past day appears in bed history as having left on that day
    Given today is "2026-06-08"
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  | endedAt    |
      | mata  | thinned | 2026-06-06 |
    Then the response status code should be 204
    When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][eq]=<Norte>&filter[endReason][eq]=thinned"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the history should hold the stays:
      | crop | bed   | enteredAt  | endedAt    | endReason |
      | mata | Norte | 2026-06-01 | 2026-06-06 | thinned   |

  Scenario: Batch removal with two thinning days and other reasons
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | t1   | Zanahoria | 2026-06-01 |
      | t2   | Zanahoria | 2026-06-01 |
      | h1   | Zanahoria | 2026-06-01 |
      | d1   | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason    | endedAt    |
      | t1    | thinned   | 2026-06-05 |
      | t2    | thinned   | 2026-06-06 |
      | h1    | harvested | 2026-06-07 |
      | d1    | dead      | 2026-06-08 |
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold these thinning entries:
      | bed   | date       | crops |
      | Norte | 2026-06-05 | t1    |
      | Norte | 2026-06-06 | t2    |

  Scenario: A gardener ahead of UTC thins without a day a crop sown on a day that UTC has not reached
    Given today is "2026-06-09"
    And 600 minutes pass
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-10 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  |
      | mata  | thinned |
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold these thinning entries:
      | bed   | date       | crops |
      | Norte | 2026-06-10 | mata  |

  Scenario: A pending thinning of a bed stays pending after thinning 8 of 20
    Given a pending thinning reminder with id "5e000000-0000-4000-8000-000000003211" exists for the bed "Norte"
    When the signed-in gardener places in the bed "Norte":
      | name  | count | plant     | sownAt     |
      | ralea | 8     | Zanahoria | 2026-06-01 |
      | resto | 12    | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    When the signed-in gardener removes in one batch:
      | crops | reason  |
      | ralea | thinned |
    Then the response status code should be 204
    When the reminders consumer processes staged events
    Then the stored reminder "5e000000-0000-4000-8000-000000003211" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 0       |

  Scenario: The deletion of a bed writes no thinning
    When the signed-in gardener places in the bed "Norte":
      | name | plant     | sownAt     |
      | mata | Zanahoria | 2026-06-01 |
    Then the response status code should be 201
    And I use If-Match '"1"'
    When I send a DELETE logged-in request to "/api/v1/beds/<Norte>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    Then the log of "lucia" should hold no thinning entry
