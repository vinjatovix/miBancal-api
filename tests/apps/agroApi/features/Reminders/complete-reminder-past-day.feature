@reminders
Feature: Complete a reminder with the day when the work was done
  As a gardener
  I want to complete today the watering of another day
  So that the next one is counted from the day when the plants got their water

  Background:
    Given a family exists
    And the following named plants exist:
      | key    | name   | knowledge.watering.frequency |
      | tomato | Tomato | weekly                       |
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"

  Scenario: The next watering is counted from the day of the work
    Given today is "2026-12-12"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000008201" due on "2026-12-09" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008201/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "resolvedAt": "2026-12-12T12:00:00.000Z" }, "entries": [{ "date": "2026-12-10" }] }
      """
    And the completion should have recorded 1 entry and planned 1 next reminder
    And the cultivation log of "lucia" should hold 1 entry
    And the next watering after "5e000000-0000-4000-8000-000000008201" should be due on "2026-12-17" for the bed "North"

  Scenario: A day before the last watering in the log does not move the agenda back
    Given today is "2026-12-07"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000008201" due on "2026-12-07" exists for the bed "North"
    And this work was logged with its event staged:
      | type     | bed   | date       |
      | watering | North | 2026-12-07 |
    And the reminders consumer has processed staged events
    And the next watering after "5e000000-0000-4000-8000-000000008201" is called "monday"
    And today is "2026-12-14"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/<monday>/completion" with body
      """
      { "type": "watering", "date": "2026-12-06" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "id": "<monday>", "scheduledDate": "2026-12-14" }, "entries": [{ "date": "2026-12-06" }] }
      """
    And the completion should have recorded 1 entry and planned 1 next reminder
    And the cultivation log of "lucia" should hold 2 entries
    And the next watering after "monday" should be due on "2026-12-14" for the bed "North"
    And 1 pending reminder should exist for the bed "North"

  Scenario: A day that has not started anywhere is refused
    Given today is "2026-12-10"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000008201" due on "2026-12-10" exists for the bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008201/completion" with body
      """
      { "type": "watering", "date": "2026-12-12" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "date"
    And the stored reminder "5e000000-0000-4000-8000-000000008201" should be unchanged since it was seeded
    And the cultivation log of "lucia" should hold 0 entries
    And exactly 1 reminder should be stored

  Scenario: Work done before a move is recorded in the bed where the crops were
    Given today is "2026-12-09"
    And a growing crop "moved" of the plant "tomato" sown on "2026-03-10" grows in bed "South" after a move from bed "North" on "2026-12-08"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000008201" due on "2026-12-09" exists for the crops "moved"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008201/completion" with body
      """
      { "type": "watering", "date": "2026-12-07" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "reminder": { "bedId": "<South>" }, "entries": [{ "scope": "instance", "plantInstanceId": "<moved>", "bedId": "<North>", "date": "2026-12-07" }] }
      """
    And the completion should have recorded 1 entry and planned 1 next reminder
    And the cultivation log of "lucia" should hold 1 entry
    And the next watering after "5e000000-0000-4000-8000-000000008201" should be due on "2026-12-14" for the crops "moved" of the bed "South"

  Scenario: A day when the crops were in two beds is refused
    Given today is "2026-12-09"
    And a growing crop "moved" of the plant "tomato" sown on "2026-03-10" grows in bed "South" after a move from bed "North" on "2026-12-08"
    And a growing crop "stayed" of the plant "tomato" sown on "2026-03-10" grows in bed "South"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000008201" due on "2026-12-09" exists for the crops "moved, stayed"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008201/completion" with body
      """
      { "type": "watering", "date": "2026-12-07" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "date"
    And the stored reminder "5e000000-0000-4000-8000-000000008201" should be unchanged since it was seeded
    And the cultivation log of "lucia" should hold 0 entries
    And exactly 1 reminder should be stored
