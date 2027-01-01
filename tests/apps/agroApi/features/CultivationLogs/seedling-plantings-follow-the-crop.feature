@cultivation-log
Feature: The log follows what a gardener corrects in a bought seedling
  As a gardener who buys seedlings
  I want my log to change with the day, the nursery and the origin of my crops
  So that both always say the same

  Background:
    Given today is "2026-06-10"
    And a family exists
    And a plant with min spacing 1 exists
    And a plant named "Fresa" with min spacing 1 exists
    And the gardener "lucia" has an activated account
    And the gardener "marta" has an activated account
    And the gardener "lucia" has a location named "Huerta"
    And the location "Huerta" has these beds:
      | name    | type       | x   | y | width | height |
      | Norte   | raised_bed | 0   | 0 | 200   | 200    |
      | Bandeja | seedbed    | 300 | 0 | 200   | 200    |
    And the gardener "marta" edits the location "Huerta"
    And the gardener "lucia" is signed in

  Scenario: The new day of one strawberry takes it to another line, with its author
    Given the gardener "marta" planted these bought seedlings:
      | name  | count | bed   | plant | plantedAt  | nursery           |
      | otras | 5     | Norte | Fresa | 2026-06-08 | Vivero del barrio |
      | una   | 1     | Norte | Fresa | 2026-06-08 | Vivero del barrio |
    And the gardener "lucia" holds the tag of the bed "Norte"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<una1>" with body
      """
      { "boughtSeedling": { "plantedAt": "2026-06-05" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | author | nursery           | crops |
      | Norte | 2026-06-08 | marta  | Vivero del barrio | otras |
      | Norte | 2026-06-05 | marta  | Vivero del barrio | una   |
    And the tag of the bed "Norte" should be the one that "lucia" held

  Scenario: The nursery of one strawberry takes it to the line of that nursery
    Given the gardener "lucia" planted these bought seedlings:
      | name    | count | bed   | plant | plantedAt  | nursery           |
      | otras   | 4     | Norte | Fresa | 2026-06-08 | Vivero del barrio |
      | una     | 1     | Norte | Fresa | 2026-06-08 | Vivero del barrio |
      | mercado | 2     | Norte | Fresa | 2026-06-08 | Mercado           |
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<una1>" with body
      """
      { "boughtSeedling": { "nursery": "Mercado" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | nursery           | crops        |
      | Norte | 2026-06-08 | Vivero del barrio | otras        |
      | Norte | 2026-06-08 | Mercado           | mercado, una |

  Scenario: The owner names the nursery of what an editor planted, and the editor is still the author
    Given the gardener "marta" planted these bought seedlings:
      | name  | count | bed   | plant | plantedAt  |
      | fresa | 6     | Norte | Fresa | 2026-06-08 |
    When the signed-in gardener changes in one batch:
      | crops | changes                                                |
      | fresa | { "boughtSeedling": { "nursery": "Vivero del barrio" } } |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | author | nursery           | crops |
      | Norte | 2026-06-08 | marta  | Vivero del barrio | fresa |

  Scenario: A nursery taken back leaves the crop and its line without one
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  | nursery           |
      | fresa | Norte | Fresa | 2026-06-08 | Vivero del barrio |
    When the signed-in gardener changes in one batch:
      | crops | changes                                |
      | fresa | { "boughtSeedling": { "nursery": null } } |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the crops "fresa" should be stored as bought on "2026-06-08" at version 1
    And the planting of the crop "fresa" is called "plantacion"
    When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<plantacion>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should not have the fields "details"

  Scenario: The only crop of a planting takes the line with it when it was not bought after all
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  |
      | fresa | Norte | Fresa | 2026-06-08 |
    And the planting of the crop "fresa" is called "plantacion"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "boughtSeedling": null }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold no seedlingPlanting entry
    And the gardener "lucia" should get a 404 from "/api/v1/cultivation-log-entries/<plantacion>"

  Scenario: The only crop of a planting takes the line with it when it is removed as a mistake
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  |
      | fresa | Norte | Fresa | 2026-06-08 |
    And the planting of the crop "fresa" is called "plantacion"
    And I use If-Match '"0"'
    When I send a DELETE logged-in request to "/api/v1/plant-instances/<fresa>?reason=mistake"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold no seedlingPlanting entry
    And the gardener "lucia" should get a 404 from "/api/v1/cultivation-log-entries/<plantacion>"

  Scenario: One strawberry removed as a mistake leaves the others in their line
    Given the gardener "lucia" planted these bought seedlings:
      | name  | count | bed   | plant | plantedAt  |
      | otras | 5     | Norte | Fresa | 2026-06-08 |
      | una   | 1     | Norte | Fresa | 2026-06-08 |
    When the signed-in gardener removes in one batch:
      | crops | reason  |
      | una   | mistake |
    Then the response status code should be 204
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | crops |
      | Norte | 2026-06-08 | otras |

  Scenario: A confirmed sowing that was a bought seedling changes its line, with the author of the change
    Given the gardener "marta" confirmed these sowings:
      | name  | bed   | plant | sownAt     |
      | fresa | Norte | Fresa | 2026-06-01 |
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "boughtSeedling": { "plantedAt": "2026-06-08" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the crops "fresa" should not be stored as sown in the garden
    And the log of "lucia" should hold no sowing entry
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | author | crops |
      | Norte | 2026-06-08 | lucia  | fresa |

  Scenario Outline: A planned planting whose day has come is confirmed by sending <what> again
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  | nursery           |
      | fresa | Norte | Fresa | 2026-06-20 | Vivero del barrio |
    And today is "2026-06-20"
    And the gardener "lucia" is signed in
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "boughtSeedling": <record> }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the crops "fresa" should be stored as bought on "2026-06-20" from "Vivero del barrio" at version 0
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | nursery           | crops |
      | Norte | 2026-06-20 | Vivero del barrio | fresa |

    Examples:
      | what                 | record                          |
      | its day              | { "plantedAt": "2026-06-20" }   |
      | its nursery          | { "nursery": "Vivero del barrio" } |
      | a record of no field | {}                              |

  Scenario: The notes of a planned planting whose day has come do not confirm it
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  |
      | fresa | Norte | Fresa | 2026-06-20 |
    And today is "2026-06-20"
    And the gardener "lucia" is signed in
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "notes": "Needs shade" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold no seedlingPlanting entry

  Scenario: A planting put off to a later day leaves the log
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  |
      | fresa | Norte | Fresa | 2026-06-08 |
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "boughtSeedling": { "plantedAt": "2026-06-20" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the crops "fresa" should be stored as bought on "2026-06-20" at version 1
    And the log of "lucia" should hold no seedlingPlanting entry

  Scenario: A seedling that was there without a line gets it, with its real day, when its nursery is written
    Given the bed "Norte" has these crops of the plant:
      | name  | sownAt     | boughtOn   |
      | vieja | 2026-03-01 | 2026-04-15 |
    And the log of "lucia" should hold no seedlingPlanting entry
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<vieja>" with body
      """
      { "boughtSeedling": { "nursery": "Vivero del barrio" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | nursery           | crops |
      | Norte | 2026-04-15 | Vivero del barrio | vieja |

  Scenario Outline: A seedling removed as <reason> keeps its line
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  | nursery           |
      | fresa | Norte | Fresa | 2026-06-08 | Vivero del barrio |
    And the planting of the crop "fresa" is called "plantacion"
    And the gardener "lucia" holds the tag of the entry "plantacion"
    When the signed-in gardener removes in one batch:
      | crops | reason   |
      | fresa | <reason> |
    Then the response status code should be 204
    And the tag of the entry "plantacion" should be the one that "lucia" held
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | nursery           | crops |
      | Norte | 2026-06-08 | Vivero del barrio | fresa |

    Examples:
      | reason    |
      | harvested |
      | dead      |

  Scenario: A seedling that moves from the seedbed keeps its line, and the move has its own
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed     | plant | plantedAt  |
      | fresa | Bandeja | Fresa | 2026-06-01 |
    When the signed-in gardener transplants on "2026-06-10":
      | crops | bed   |
      | fresa | Norte |
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed     | date       | crops |
      | Bandeja | 2026-06-01 | fresa |
    And the log of "lucia" should hold these transplant entries:
      | bed   | date       | crops |
      | Norte | 2026-06-10 | fresa |

  Scenario: The plantings of a deleted bed stay
    Given the gardener "lucia" planted these bought seedlings:
      | name  | bed   | plant | plantedAt  |
      | fresa | Norte | Fresa | 2026-06-08 |
    And I use If-Match '"0"'
    When I send a DELETE logged-in request to "/api/v1/beds/<Norte>"
    Then the response status code should be 204
    When the crop cascade consumer processes staged events
    Then the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | crops |
      | Norte | 2026-06-08 | fresa |

  Scenario: The new day of a seedling that moved is in the bed where it was first planted
    Given the crop "fresa" of the plant stood in these beds:
      | bed     | since      |
      | Bandeja |            |
      | Norte   | 2026-03-20 |
    And the gardener "lucia" had bought the crop "fresa" and planted it on "2026-03-05"
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "boughtSeedling": { "plantedAt": "2026-03-10" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed     | date       | crops |
      | Bandeja | 2026-03-10 | fresa |

  Scenario: The reminder to transplant one seedling stays pending when its planting is confirmed
    Given the bed "Norte" has these crops of the plant:
      | name  | sownAt     | boughtOn   |
      | fresa | 2026-03-01 | 2026-06-08 |
    And the gardener "lucia" has these reminders:
      | name       | type       | bed   | crop  | day        |
      | trasplante | transplant | Norte | fresa | 2026-06-08 |
    And I use If-Match '"0"'
    When I send a PATCH logged-in request to "/api/v1/plant-instances/<fresa>" with body
      """
      { "boughtSeedling": { "plantedAt": "2026-06-08" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the stored reminders should be unchanged since they were seeded
    And the log of "lucia" should hold these seedlingPlanting entries:
      | bed   | date       | crops |
      | Norte | 2026-06-08 | fresa |
