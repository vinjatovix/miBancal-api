@reminders
Feature: Reschedule or correct a pending care task
  As a gardener
  I want to move a reminder to another day, change its type or its notes
  So that my agenda follows the season without planning the task again

  Background:
    Given a bed exists
    And today is "2026-12-02"

  Scenario: Move a pending reminder to another day
    Given a pending reminder with id "5e000000-0000-4000-8000-000000000301" and notes "Use rain water" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000301" with body
      """
      { "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1"'
    And the stored reminder "5e000000-0000-4000-8000-000000000301" should match:
      | field         | operator | value          |
      | scheduledDate | eq       | 2026-12-09     |
      | type          | eq       | watering       |
      | notes         | eq       | Use rain water |
      | status        | eq       | pending        |

  Scenario: Change the type of a pending reminder
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000302" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000302" with body
      """
      { "type": "fertilization" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000302" should match:
      | field         | operator | value         |
      | type          | eq       | fertilization |
      | scheduledDate | eq       | 2026-12-05    |

  Scenario: Clear the notes of a pending reminder
    Given a pending reminder with id "5e000000-0000-4000-8000-000000000303" and notes "Use rain water" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000303" with body
      """
      { "notes": null }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should not have the fields "notes"
    And the stored reminder "5e000000-0000-4000-8000-000000000303" should match:
      | field | operator | value |
      | notes | absent   |       |
    And the stored reminder "5e000000-0000-4000-8000-000000000303" should hold no null

  Scenario: Omitted notes stay as they were
    Given a pending reminder with id "5e000000-0000-4000-8000-000000000304" and notes "Use rain water" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000304" with body
      """
      { "type": "pruning" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000304" should match:
      | field | operator | value          |
      | notes | eq       | Use rain water |
      | type  | eq       | pruning        |

  Scenario: A resolved reminder keeps its details
    Given a completed reminder with id "5e000000-0000-4000-8000-000000000305" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000305" with body
      """
      { "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000305" should match:
      | field         | operator | value      |
      | scheduledDate | eq       | 2026-12-05 |
      | version       | eq       | 0          |

  Scenario: Reopen and reschedule in one request
    Given a completed reminder with id "5e000000-0000-4000-8000-000000000306" exists
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000306" with body
      """
      { "status": "pending", "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000306" should match:
      | field         | operator | value      |
      | status        | eq       | pending    |
      | scheduledDate | eq       | 2026-12-09 |
      | resolvedAt    | absent   |            |

  Scenario: Reschedule and complete in one request
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000307" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000307" with body
      """
      { "scheduledDate": "2026-12-01", "status": "completed" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000307" should match:
      | field         | operator | value                    |
      | status        | eq       | completed                |
      | scheduledDate | eq       | 2026-12-01               |
      | resolvedAt    | eq       | 2026-12-02T12:00:00.000Z |

  Scenario Outline: The target of a reminder never changes (<field>)
    Given a crop exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000308" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000308" with body
      """
      { "<field>": "<value>" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000308" should match:
      | field   | operator | value |
      | scope   | eq       | bed   |
      | version | eq       | 0     |

    Examples:
      | field           | value    |
      | scope           | crops    |
      | bedId           | <bedId>  |
      | plantInstanceId | <cropId> |

  Scenario: Blank notes are refused
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000309" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000309" with body
      """
      { "notes": "   " }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract

  Scenario: A correction needs the current version
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000310" exists for the bed
    When I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000310" with body
      """
      { "scheduledDate": "2026-12-09" }
      """
    Then the response status code should be 428
    And response matches OpenAPI contract

  Scenario: The set of a crop reminder never changes through an edit
    Given a crop exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000320" exists for the crop
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000320" with body
      """
      { "plantInstanceIds": ["<cropId>"] }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "plantInstanceIds"
    And the stored reminder "5e000000-0000-4000-8000-000000000320" should match:
      | field              | operator | value    |
      | scope              | eq       | crops    |
      | plantInstanceIds.0 | eq       | <cropId> |
      | version            | eq       | 0        |

  Scenario: An edit made with the version read before the system shrank the set is refused
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-02"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000321" exists for the crops "c1,c2"
    And the crop "c1" was removed as harvested with its removal staged
    And the reminders consumer has processed staged events
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000321" with body
      """
      { "notes": "Water at dawn" }
      """
    Then the response status code should be 412
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000321" should match:
      | field   | operator | value |
      | version | eq       | 1     |
      | notes   | absent   |       |
    And the stored reminder "5e000000-0000-4000-8000-000000000321" should hold the crops "c2" in order

  Scenario Outline: Change a reminder of <target> into a <type>
    Given a crop exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000321" exists for the <target>
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000321" with body
      """
      { "type": "<type>" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000321" should match:
      | field  | operator | value   |
      | type   | eq       | <type>  |
      | status | eq       | pending |

    Examples:
      | type            | target |
      | weeding         | bed    |
      | weeding         | crop   |
      | mulching        | bed    |
      | mulching        | crop   |
      | staking         | bed    |
      | staking         | crop   |
      | soilPreparation | bed    |
      | soilPreparation | crop   |
      | thinning        | bed    |
      | thinning        | crop   |

  Scenario: Refuse changing the type of a crop reminder to sowing
    Given a crop exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000322" exists for the crop
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000322" with body
      """
      { "type": "sowing" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "type": "does not fit: a sowing needs the scope bed" } }
      """
    And the stored reminder "5e000000-0000-4000-8000-000000000322" should match:
      | field | operator | value    |
      | type  | eq       | watering |

  Scenario: Change a reminder for several crops into a thinning
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-02"
    And a growing crop "c1" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "c2" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000323" exists for the crops "c1,c2"
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000323" with body
      """
      { "type": "thinning" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000323" should match:
      | field  | operator | value    |
      | type   | eq       | thinning |
      | status | eq       | pending  |

  Scenario: Change a bed reminder into a sowing
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000324" exists for the bed
    When I use If-Match '"0"'
    And I send a PATCH user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000324" with body
      """
      { "type": "sowing" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000324" should match:
      | field  | operator | value   |
      | type   | eq       | sowing  |
      | status | eq       | pending |
