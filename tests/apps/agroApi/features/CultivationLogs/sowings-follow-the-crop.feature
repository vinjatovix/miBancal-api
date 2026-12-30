@cultivation-log
Feature: The log follows what a gardener corrects in a sowing
  As a gardener
  I want my log to change with the sowing of my crops
  So that both always say the same

  Background:
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And a plant named "Rabano" with min spacing 1 exists
    And a plant named "Zanahoria" with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has these beds:
      | name    | type       | x   | y | width | height |
      | Norte   | raised_bed | 0   | 0 | 200   | 200    |
      | Bandeja | seedbed    | 300 | 0 | 200   | 200    |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in

  Scenario: A crop that was there without a confirmation gets its sowing, and the bed does not change
    Given the bed "Norte" has these crops of the plant:
      | name | sownAt     |
      | haba | 2026-05-04 |
    And the gardener "lucia" holds the tag of the bed "Norte"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<haba>" with body
      """
      { "sownHere": true }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the response body should contain
      """
      { "sownAt": "2026-05-04", "sownHere": true, "version": 1 }
      """
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops |
      | Norte | 2026-05-04 | haba  |
    And the tag of the bed "Norte" should be the one that "lucia" held

  Scenario: A new sowing day takes the crop to that day, with its author
    Given the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-10 |
    And the gardener "marta" is signed in
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<haba>" with body
      """
      { "sownAt": "2026-06-08" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | author | crops |
      | Norte | 2026-06-08 | lucia  | haba  |

  Scenario Outline: One crop of a sowing leaves it when <case>
    Given the gardener "lucia" confirmed these sowings:
      | name  | count | bed   | plant     | sownAt     |
      | otras | 19    | Norte | Zanahoria | 2026-06-01 |
      | una   | 1     | Norte | Zanahoria | 2026-06-01 |
    And the sowing of the crop "una1" is called "siembra"
    And the gardener "lucia" holds the tag of the entry "siembra"
    When the signed-in gardener changes in one batch:
      | crops | changes   |
      | una   | <changes> |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the crops "una" should not be stored as sown in the garden
    And the crops "otras" should be stored as sown in the garden
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops |
      | Norte | 2026-06-01 | otras |
    And the tag of the entry "siembra" should not be the one that "lucia" held

    Examples:
      | case                        | changes                                          |
      | its confirmation goes       | { "sownHere": false }                            |
      | it was a bought seedling    | { "boughtSeedling": { "plantedAt": "2026-06-05" } } |

  Scenario Outline: The only crop of a sowing takes the entry with it when <case>
    Given the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    And the sowing of the crop "haba" is called "siembra"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<haba>" with body
      """
      <changes>
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold no sowing entry
    And the gardener "lucia" should get a 404 from "/api/v1/cultivation-log-entries/<siembra>"

    Examples:
      | case                     | changes                                             |
      | its confirmation goes    | { "sownHere": false }                               |
      | it was a bought seedling | { "boughtSeedling": { "plantedAt": "2026-06-05" } } |

  Scenario: Crops removed as a mistake leave their sowing, and the others keep it
    Given the gardener "lucia" confirmed these sowings:
      | name  | count | bed   | plant     | sownAt     |
      | otras | 19    | Norte | Zanahoria | 2026-06-01 |
      | una   | 1     | Norte | Zanahoria | 2026-06-01 |
      | sola  | 1     | Norte | Rabano    | 2026-06-02 |
    When the signed-in gardener removes in one batch:
      | crops     | reason  |
      | una, sola | mistake |
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops |
      | Norte | 2026-06-01 | otras |

  Scenario: One crop removed as a mistake takes its sowing away
    Given the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    And I use If-Match '"0"'
    When I send a DELETE logged-in request to "/api/v1/plant-instances/<haba>?reason=mistake"
    Then the response status code should be 204
    And the log of "lucia" should hold no sowing entry

  Scenario Outline: A crop removed as <reason> keeps its sowing
    Given the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    When the signed-in gardener removes in one batch:
      | crops | reason   |
      | haba  | <reason> |
    Then the response status code should be 204
    And the crops "haba" should be stored as sown in the garden
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops |
      | Norte | 2026-06-01 | haba  |

    Examples:
      | reason         |
      | harvested      |
      | dead           |
      | not_germinated |
      | thinned        |

  Scenario: The sowings of a deleted bed stay
    Given the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    And I use If-Match '"0"'
    When I send a DELETE logged-in request to "/api/v1/beds/<Norte>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    Then the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops |
      | Norte | 2026-06-01 | haba  |
    And the log of "lucia" should hold no thinning entry

  Scenario: The deletion of a sowing of two species takes back the confirmation of the active crops
    Given the gardener "lucia" confirmed these sowings:
      | name      | count | bed   | plant     | sownAt     |
      | zanahoria | 3     | Norte | Zanahoria | 2026-06-01 |
      | rabano    | 2     | Norte | Rabano    | 2026-06-01 |
    And the crop "rabano2" was harvested on "2026-06-09"
    And the sowing of the crop "zanahoria1" is called "siembra"
    And the gardener "lucia" holds the tag of the crop "zanahoria1"
    When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<siembra>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold no sowing entry
    And the crops "zanahoria, rabano1" should not be stored as sown in the garden
    And the crops "rabano2" should be stored as sown in the garden
    And the tag of the crop "zanahoria1" should not be the one that "lucia" held
    And the stored crops "zanahoria1, zanahoria2, zanahoria3, rabano1" should still be in bed "Norte" at version 1

  Scenario: The crops of a deleted sowing can be confirmed again
    Given the gardener "lucia" confirmed these sowings:
      | name      | count | bed   | plant     | sownAt     |
      | zanahoria | 3     | Norte | Zanahoria | 2026-06-01 |
    And the sowing of the crop "zanahoria1" was deleted from the log
    When the signed-in gardener changes in one batch:
      | crops     | changes              |
      | zanahoria | { "sownHere": true } |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops     |
      | Norte | 2026-06-01 | zanahoria |

  Scenario Outline: No reminder changes after <case>
    Given the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    And the gardener "lucia" has these reminders:
      | name    | type   | bed   | day        | status    |
      | sembrar | sowing | Norte | 2026-06-08 | pending   |
      | sembrada | sowing | Norte | 2026-06-01 | completed |
    When the signed-in gardener changes in one batch:
      | crops | changes   |
      | haba  | <changes> |
    Then the response status code should be 200
    When the reminders consumer processes staged events
    Then the stored reminders should be unchanged since they were seeded

    Examples:
      | case                          | changes                    |
      | a new sowing day              | { "sownAt": "2026-06-08" } |
      | the confirmation is taken back | { "sownHere": false }      |

  Scenario: Crops that one person confirms one at a time are one sowing
    Given the bed "Norte" has these crops of the plant:
      | name  | sownAt     |
      | haba1 | 2026-06-01 |
      | haba2 | 2026-06-01 |
      | haba3 | 2026-06-01 |
    And the gardener "lucia" confirmed the sowings of the crops "haba1"
    And the gardener "lucia" confirmed the sowings of the crops "haba2"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<haba3>" with body
      """
      { "sownHere": true }
      """
    Then the response status code should be 200
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops               |
      | Norte | 2026-06-01 | haba1, haba2, haba3 |

  Scenario: A corrected crop joins the sowing of its new day
    Given the gardener "lucia" confirmed these sowings:
      | name     | count | bed   | plant     | sownAt     |
      | diez     | 19    | Norte | Zanahoria | 2026-06-10 |
      | cambiada | 1     | Norte | Zanahoria | 2026-06-10 |
      | ocho     | 2     | Norte | Zanahoria | 2026-06-08 |
    When the signed-in gardener changes in one batch:
      | crops    | changes                    |
      | cambiada | { "sownAt": "2026-06-08" } |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops          |
      | Norte | 2026-06-10 | diez           |
      | Norte | 2026-06-08 | ocho, cambiada |

  Scenario: A corrected crop has a sowing of its own when its new day has none of its species
    Given the gardener "lucia" confirmed these sowings:
      | name     | count | bed   | plant     | sownAt     |
      | diez     | 19    | Norte | Zanahoria | 2026-06-10 |
      | cambiada | 1     | Norte | Zanahoria | 2026-06-10 |
      | rabano   | 2     | Norte | Rabano    | 2026-06-08 |
    When the signed-in gardener changes in one batch:
      | crops    | changes                    |
      | cambiada | { "sownAt": "2026-06-08" } |
    Then the response status code should be 200
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops    |
      | Norte | 2026-06-10 | diez     |
      | Norte | 2026-06-08 | rabano   |
      | Norte | 2026-06-08 | cambiada |

  Scenario: Two people who confirm crops of one bed and day have two sowings
    Given the gardener "lucia" confirmed these sowings:
      | name | count | bed   | plant     | sownAt     |
      | haba | 2     | Norte | Zanahoria | 2026-06-01 |
    And the bed "Norte" has these crops of the plant:
      | name | sownAt     |
      | otra | 2026-06-01 |
    And the gardener "marta" is signed in
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<otra>" with body
      """
      { "sownHere": true }
      """
    Then the response status code should be 200
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | author | crops |
      | Norte | 2026-06-01 | lucia  | haba  |
      | Norte | 2026-06-01 | marta  | otra  |

  Scenario: A confirmation repeated by another person changes neither the entry nor its author
    Given the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    And the sowing of the crop "haba" is called "siembra"
    And the gardener "lucia" holds the tag of the entry "siembra"
    And the gardener "marta" is signed in
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<haba>" with body
      """
      { "sownHere": true }
      """
    Then the response status code should be 200
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | author | crops |
      | Norte | 2026-06-01 | lucia  | haba  |
    And the tag of the entry "siembra" should be the one that "lucia" held

  Scenario Outline: The sowing of a crop that moved on <day> is in the bed where it was sown, <state>
    Given the crop "haba" of the plant stood in these beds:
      | bed     | since |
      | Bandeja |       |
      | Norte   | <day> |
    And <change>
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<haba>" with body
      """
      { "sownHere": true }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these sowing entries:
      | bed     | date       | crops |
      | Bandeja | 2026-03-01 | haba  |

    Examples:
      | day        | state         | change                         |
      | 2026-03-20 | in use        | today is "2026-06-10"          |
      | 2026-03-01 | in use        | today is "2026-06-10"          |
      | 2026-03-20 | since deleted | the bed "Bandeja" was discarded |

  Scenario Outline: One crop refuses <case>, and nothing changes
    Given the bed "Norte" has these crops of the plant:
      | name | sownAt   | boughtOn   | arrivedOn   |
      | mata | <sownAt> | <boughtOn> | <arrivedOn> |
    And the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    And the gardener "lucia" holds the tag of the crop "<crop>"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<<crop>>" with body
      """
      <changes>
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "<key>"
    And the tag of the crop "<crop>" should be the one that "lucia" held
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops |
      | Norte | 2026-06-01 | haba  |

    Examples:
      | case                                                | crop | sownAt     | boughtOn   | arrivedOn  | changes                                                              | key      |
      | the confirmation of a crop that becomes a seedling  | mata | 2026-05-01 |            |            | { "sownHere": true, "boughtSeedling": { "plantedAt": "2026-06-05" } } | sownHere |
      | the confirmation of a stored bought seedling        | mata | 2026-05-01 | 2026-05-20 |            | { "sownHere": true }                                                 | sownHere |
      | the confirmation of a crop that arrived             | mata | 2026-05-01 |            | 2026-05-20 | { "sownHere": true }                                                 | sownHere |
      | the confirmation of a sowing planned for later      | mata | 2026-06-20 |            |            | { "sownHere": true }                                                 | sownHere |
      | a later day for a confirmed sowing                  | haba | 2026-05-01 |            |            | { "sownAt": "2026-06-20" }                                           | sownAt   |
      | a repeated confirmation with a later day            | haba | 2026-05-01 |            |            | { "sownHere": true, "sownAt": "2026-06-20" }                         | sownHere |

  Scenario Outline: A batch refuses <case>, and nothing changes
    Given the bed "Norte" has these crops of the plant:
      | name  | sownAt     | boughtOn   | arrivedOn   |
      | buena | 2026-05-01 |            |             |
      | mata  | <sownAt>   | <boughtOn> | <arrivedOn> |
    And the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    When the signed-in gardener changes in one batch:
      | crops  | changes              |
      | buena  | { "sownHere": true } |
      | <crop> | <changes>            |
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "items.1.<key>"
    And the crops "buena" should not be stored as sown in the garden
    And the log of "lucia" should hold these sowing entries:
      | bed   | date       | crops |
      | Norte | 2026-06-01 | haba  |

    Examples:
      | case                                                | crop | sownAt     | boughtOn   | arrivedOn  | changes                                                              | key      |
      | the confirmation of a crop that becomes a seedling  | mata | 2026-05-01 |            |            | { "sownHere": true, "boughtSeedling": { "plantedAt": "2026-06-05" } } | sownHere |
      | the confirmation of a stored bought seedling        | mata | 2026-05-01 | 2026-05-20 |            | { "sownHere": true }                                                 | sownHere |
      | the confirmation of a crop that arrived             | mata | 2026-05-01 |            | 2026-05-20 | { "sownHere": true }                                                 | sownHere |
      | the confirmation of a sowing planned for later      | mata | 2026-06-20 |            |            | { "sownHere": true }                                                 | sownHere |
      | a later day for a confirmed sowing                  | haba | 2026-05-01 |            |            | { "sownAt": "2026-06-20" }                                           | sownAt   |
      | a repeated confirmation with a later day            | haba | 2026-05-01 |            |            | { "sownHere": true, "sownAt": "2026-06-20" }                         | sownHere |

  Scenario: A removed crop is not confirmed any more
    Given the bed "Norte" has these crops of the plant:
      | name | sownAt     |
      | mata | 2026-05-01 |
    And the crop "mata" was harvested on "2026-06-09"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<mata>" with body
      """
      { "sownHere": true }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the log of "lucia" should hold no sowing entry

  Scenario Outline: One crop accepts <case>
    Given the bed "Norte" has these crops of the plant:
      | name | sownAt     | boughtOn   |
      | mata | 2026-05-01 | 2026-05-20 |
    And the gardener "lucia" confirmed these sowings:
      | name | bed   | plant     | sownAt     |
      | haba | Norte | Zanahoria | 2026-06-01 |
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<<crop>>" with body
      """
      <changes>
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the crops "<crop>" <stored> be stored as sown in the garden

    Examples:
      | case                                                   | crop | changes                                        | stored     |
      | the confirmation of a crop that is no seedling after all | mata | { "sownHere": true, "boughtSeedling": null }   | should     |
      | a later day once the confirmation is taken back        | haba | { "sownHere": false, "sownAt": "2026-06-20" }  | should not |
