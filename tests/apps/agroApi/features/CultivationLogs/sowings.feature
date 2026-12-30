@cultivation-log
Feature: A confirmed sowing writes itself in the log
  As a gardener
  I want the crops that I say I sowed to be in my log
  So that I do not write the same sowing twice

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

  Scenario: Twenty carrots sown today and confirmed are one line of the log
    When the signed-in gardener places in the bed "Norte":
      | name      | count | plant     | sownAt     | sownHere |
      | zanahoria | 20    | Zanahoria | 2026-06-10 | yes      |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the crops "zanahoria" should be stored as sown in the garden
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops     |
      | Norte | 2026-06-10 | zanahoria |

  Scenario: The sowing is found from any of its crops
    Given the gardener "lucia" confirmed these sowings:
      | name      | count | bed   | plant     | sownAt     |
      | zanahoria | 20    | Norte | Zanahoria | 2026-06-10 |
    And the sowing of the crop "zanahoria7" is called "siembra"
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][eq]=<zanahoria20>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed ids should be exactly those of "siembra"

  Scenario: One crop is confirmed as it is placed
    When I send a POST logged-in request to "/api/v1/plant-instances" with body
      """
      {
        "id": "7d000000-0000-4000-8000-000000000001", "bedId": "<Norte>", "plantId": "<Zanahoria>",
        "sownAt": "2026-06-08", "sownHere": true, "position": { "x": 50, "y": 50 }
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "sownAt": "2026-06-08", "sownHere": true }
      """
    And the crop of the response is called "zanahoria"
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops     |
      | Norte | 2026-06-08 | zanahoria |

  Scenario Outline: A crop that nobody says they sowed writes nothing, with sownHere <sownHere>
    When the signed-in gardener places in the bed "Norte":
      | name    | plant     | sownAt     | sownHere   |
      | manzano | Zanahoria | 2010-03-01 | <sownHere> |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the crops "manzano" should not be stored as sown in the garden
    And the log of "lucia" should hold no sowing entry

    Examples:
      | sownHere |
      |          |
      | no       |

  Scenario: Crops of two sowing days are one line for each day
    When the signed-in gardener places in the bed "Norte":
      | name     | count | plant     | sownAt     | sownHere |
      | temprana | 3     | Zanahoria | 2026-06-01 | yes      |
      | tardia   | 2     | Zanahoria | 2026-06-10 | yes      |
    Then the response status code should be 201
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops    |
      | Norte | 2026-06-01 | temprana |
      | Norte | 2026-06-10 | tardia   |

  Scenario Outline: The confirmation of <case> is refused and nothing is written
    When the signed-in gardener places in the bed "Norte":
      | name      | plant     | sownAt     | sownHere | boughtOn   |
      | zanahoria | Zanahoria | 2026-06-10 | yes      |            |
      | otra      | Zanahoria | <sownAt>   | yes      | <boughtOn> |
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "items.1.sownHere"
    And none of the crops "zanahoria, otra" should be stored
    And the log of "lucia" should hold no sowing entry

    Examples:
      | case                         | sownAt     | boughtOn   |
      | a bought seedling            | 2026-06-01 | 2026-06-05 |
      | a day that has not come yet  | 2026-06-12 |            |

  Scenario Outline: The confirmation of one crop, <case>, is refused
    When I send a POST logged-in request to "/api/v1/plant-instances" with body
      """
      {
        "id": "7d000000-0000-4000-8000-000000000001", "bedId": "<Norte>", "plantId": "<Zanahoria>",
        "sownHere": true, <fields>
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "sownHere"
    And no crop should be stored with id "7d000000-0000-4000-8000-000000000001"
    And the log of "lucia" should hold no sowing entry

    Examples:
      | case                        | fields                                                                        |
      | a bought seedling           | "sownAt": "2026-06-01", "boughtSeedling": { "plantedAt": "2026-06-05" } |
      | a day that has not come yet | "sownAt": "2026-06-12"                                                        |

  Scenario: A sowing planned for later is placed without the confirmation
    When the signed-in gardener places in the bed "Norte":
      | name  | plant     | sownAt     |
      | judia | Zanahoria | 2026-06-20 |
    Then the response status code should be 201
    And the crops "judia" should not be stored as sown in the garden
    And the log of "lucia" should hold no sowing entry

  Scenario: A placement refused for another reason writes no sowing
    When I send a POST logged-in request to "/api/v1/plant-instances" with body
      """
      {
        "id": "7d000000-0000-4000-8000-000000000001", "bedId": "<Norte>", "plantId": "<Zanahoria>",
        "sownAt": "2026-06-08", "sownHere": true, "position": { "x": 5000, "y": 50 }
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the log of "lucia" should hold no sowing entry

  Scenario: Two species sown together are one line
    When the signed-in gardener places in the bed "Norte":
      | name      | count | plant     | sownAt     | sownHere |
      | zanahoria | 20    | Zanahoria | 2026-06-10 | yes      |
      | rabano    | 10    | Rabano    | 2026-06-10 | yes      |
    Then the response status code should be 201
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops             |
      | Norte | 2026-06-10 | zanahoria, rabano |

  Scenario: A later carrot of the same day joins that line
    Given the gardener "lucia" confirmed these sowings:
      | name      | count | bed   | plant     | sownAt     |
      | zanahoria | 20    | Norte | Zanahoria | 2026-06-10 |
      | rabano    | 10    | Norte | Rabano    | 2026-06-10 |
    When the signed-in gardener places in the bed "Norte":
      | name  | plant     | sownAt     | sownHere | y   |
      | nueva | Zanahoria | 2026-06-10 | yes      | 100 |
    Then the response status code should be 201
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops                    |
      | Norte | 2026-06-10 | zanahoria, rabano, nueva |

  Scenario: A later radish of the same day has its own line
    Given the gardener "lucia" confirmed these sowings:
      | name      | count | bed   | plant     | sownAt     |
      | zanahoria | 20    | Norte | Zanahoria | 2026-06-10 |
    When the signed-in gardener places in the bed "Norte":
      | name   | plant  | sownAt     | sownHere | y   |
      | rabano | Rabano | 2026-06-10 | yes      | 100 |
    Then the response status code should be 201
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops     |
      | Norte | 2026-06-10 | zanahoria |
      | Norte | 2026-06-10 | rabano    |

  Scenario: The sowing of an editor is in the log of the owner, with its own author
    Given the gardener "marta" is signed in
    When the signed-in gardener places in the bed "Norte":
      | name      | count | plant     | sownAt     | sownHere |
      | zanahoria | 2     | Zanahoria | 2026-06-10 | yes      |
    Then the response status code should be 201
    And the log of "marta" should hold no sowing entry
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | author | crops     |
      | Norte | 2026-06-10 | marta  | zanahoria |

  Scenario: The reminder to sow stays pending when the sowing is confirmed
    Given the gardener "lucia" has these reminders:
      | name    | type   | bed   | day        |
      | sembrar | sowing | Norte | 2026-06-10 |
    When the signed-in gardener places in the bed "Norte":
      | name      | plant     | sownAt     | sownHere |
      | zanahoria | Zanahoria | 2026-06-10 | yes      |
    Then the response status code should be 201
    When the reminders consumer processes staged events
    Then the stored reminders should be unchanged since they were seeded
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops     |
      | Norte | 2026-06-10 | zanahoria |
