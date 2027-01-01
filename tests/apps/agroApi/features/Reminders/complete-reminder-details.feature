@reminders
Feature: Give the details of the work when completing a reminder
  As a gardener
  I want to say what I used or how much I picked when I complete a reminder
  So that my log tells as much as when I write it by hand

  Background:
    Given a family exists
    And the following named plants exist:
      | key    | name   | knowledge.watering.frequency |
      | tomato | Tomato | weekly                       |
      | basil  | Basil  | daily                        |
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-10"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c3" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "b1" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a growing crop "b2" of the plant "basil" sown on "2026-03-10" grows in bed "North"

  Scenario: A feeding keeps its product and how it was applied
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "fertilization", "date": "2026-12-10", "notes": "After the rain", "details": { "product": { "name": "Nettle slurry" }, "method": "soil" } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "status": "completed" }, "entries": [{ "type": "fertilization", "notes": "After the rain", "details": { "product": { "name": "Nettle slurry" }, "method": "soil" } }] }
      """
    And the completion should have recorded 1 entry and planned 0 next reminders
    And the cultivation log of "lucia" should hold 1 entry
    And exactly 1 reminder should be stored

  Scenario: A feeding without its product is refused
    Given a pending fertilization reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "fertilization", "date": "2026-12-10", "details": { "method": "soil" } }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "details.product"
    And the stored reminder "5e000000-0000-4000-8000-000000008101" should be unchanged since it was seeded
    And the cultivation log of "lucia" should hold 0 entries

  Scenario: A treatment names the anomaly of its reminder by itself
    Given a seeded anomaly "aphid" exists
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000008101" against "aphid" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "treatment", "date": "2026-12-10", "details": { "target": "pest", "product": { "name": "Potassium soap" } } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "status": "completed" }, "entries": [{ "type": "treatment", "details": { "target": "pest", "anomalySlug": "aphid" } }] }
      """
    And the completion should have recorded 1 entry and planned 0 next reminders
    And the cultivation log of "lucia" should hold 1 entry
    And exactly 1 reminder should be stored

  Scenario: A treatment can be completed after its anomaly left the catalog
    Given a seeded anomaly "aphid" exists
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000008101" against "aphid" due on "2026-12-10" exists for the bed "North"
    And the seeded anomaly "aphid" is soft-deleted
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "treatment", "date": "2026-12-10", "details": { "target": "pest", "product": { "name": "Potassium soap" } } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "status": "completed" }, "entries": [{ "type": "treatment", "details": { "target": "pest", "anomalySlug": "aphid" } }] }
      """
    And the completion should have recorded 1 entry and planned 0 next reminders
    And the cultivation log of "lucia" should hold 1 entry
    And exactly 1 reminder should be stored

  Scenario: A treatment against another anomaly is refused
    Given a seeded anomaly "aphid" exists
    And a seeded anomaly "whitefly" exists
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000008101" against "aphid" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "treatment", "date": "2026-12-10", "details": { "target": "pest", "product": { "name": "Potassium soap" }, "anomalySlug": "whitefly" } }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "details.anomalySlug"
    And the stored reminder "5e000000-0000-4000-8000-000000008101" should be unchanged since it was seeded
    And the cultivation log of "lucia" should hold 0 entries

  Scenario: The harvest of a bed with two species gives one entry for each
    Given a pending harvest reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "harvest", "date": "2026-12-10", "harvests": [{ "plantId": "<tomato>", "yieldGrams": 2000 }, { "plantId": "<basil>" }] }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "reminder": { "status": "completed" },
        "entries": [
          { "type": "harvest", "scope": "bed", "plantId": "<tomato>", "details": { "yieldGrams": 2000 } },
          { "type": "harvest", "scope": "bed", "plantId": "<basil>" }
        ]
      }
      """
    And the response body should not have the fields "entries[1].details"
    And the completion should have recorded 2 entries and planned 0 next reminders
    And the cultivation log of "lucia" should hold 2 entries
    And exactly 1 reminder should be stored

  Scenario: The harvest of one plant needs no weight
    Given a pending harvest reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the crops "c1"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "harvest", "date": "2026-12-10", "harvests": [{ "plantId": "<tomato>" }] }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "status": "completed" }, "entries": [{ "type": "harvest", "scope": "instance", "plantInstanceId": "<c1>" }] }
      """
    And the response body should not have the fields "entries[0].details"
    And the completion should have recorded 1 entry and planned 0 next reminders
    And the cultivation log of "lucia" should hold 1 entry
    And exactly 1 reminder should be stored

  Scenario: The harvest of one species of a mixed set names its plants and closes the reminder
    Given a pending harvest reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the crops "c1, b1, c2, b2, c3"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "harvest", "date": "2026-12-10", "harvests": [{ "plantId": "<tomato>" }] }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "status": "completed" }, "entries": [{ "type": "harvest", "scope": "crops" }] }
      """
    And the only entry of the completion should hold the crops "c1, c2, c3" in order
    And the completion should have recorded 1 entry and planned 0 next reminders
    And the cultivation log of "lucia" should hold 1 entry
    And exactly 1 reminder should be stored

  Scenario: A weeding needs only its day
    Given a pending weeding reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "weeding", "date": "2026-12-10" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "status": "completed" }, "entries": [{ "type": "weeding", "scope": "bed", "bedId": "<North>", "date": "2026-12-10" }] }
      """
    And the completion should have recorded 1 entry and planned 0 next reminders
    And the cultivation log of "lucia" should hold 1 entry
    And exactly 1 reminder should be stored

  Scenario: Work of another type than the reminder is refused
    Given a pending pruning reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000008101" should be unchanged since it was seeded
    And the cultivation log of "lucia" should hold 0 entries

  Scenario: A transplant records nothing when its reminder is completed
    Given a pending transplant reminder with id "5e000000-0000-4000-8000-000000008101" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008101/completion" with body
      """
      { "type": "transplant", "date": "2026-12-10" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "type"
    And the stored reminder "5e000000-0000-4000-8000-000000008101" should be unchanged since it was seeded
    And the cultivation log of "lucia" should hold 0 entries
