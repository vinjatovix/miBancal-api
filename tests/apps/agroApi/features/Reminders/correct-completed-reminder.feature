@reminders
Feature: Correct the work of a completed reminder
  As a gardener
  I want to add what I forgot after completing a reminder
  So that my log is right and the work is never lost on the way

  Background:
    Given a family exists
    And the following named plants exist:
      | key    | name   | knowledge.watering.frequency |
      | tomato | Tomato | weekly                       |
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And today is "2026-12-12"

  Scenario: Adding the litres replaces the entry and leaves the next watering as it is
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    And I use If-Match '"1"'
    When I send a PUT user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-10", "details": { "amountLiters": 20 } }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the response body should contain
      """
      {
        "reminder": { "id": "<watering>", "status": "completed", "version": 2 },
        "entries": [{ "type": "watering", "bedId": "<North>", "date": "2026-12-10", "details": { "amountLiters": 20 } }],
        "nextReminders": []
      }
      """
    And the cultivation log of "lucia" should hold 1 entry
    And no cultivation log entry should be stored with id "<recorded>"
    And the gardener "lucia" should read from "/api/v1/cultivation-log-entries?filter[bedId][eq]=<North>" a body containing
      """
      { "data": [{ "type": "watering", "date": "2026-12-10", "details": { "amountLiters": 20 } }] }
      """
    And the stored reminder "watering" should match:
      | field   | operator | value     |
      | status  | eq       | completed |
      | version | eq       | 2         |
    And the stored reminder "watering" should hold no null
    And the reminder "follows" should be stored as it was seeded
    And exactly 2 reminders should be stored

  Scenario: Changing the day plans the next watering again
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    And I use If-Match '"1"'
    When I send a PUT user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-09" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "entries": [{ "type": "watering", "date": "2026-12-09" }],
        "nextReminders": [{ "type": "watering", "bedId": "<North>", "scheduledDate": "2026-12-16", "status": "pending", "origin": "system" }]
      }
      """
    And the completion should have recorded 1 entry and planned 1 next reminder
    And the cultivation log of "lucia" should hold 1 entry
    And no cultivation log entry should be stored with id "<recorded>"
    And no reminder should be stored with id "follows"
    And the next watering after "watering" should be due on "2026-12-16" for the bed "North"
    And exactly 2 reminders should be stored

  Scenario: A watering completed by its status only has no work to correct
    Given the gardener "lucia" has these reminders:
      | name     | bed   | day        | status    |
      | watering | North | 2026-12-10 | completed |
    And I use If-Match '"0"'
    When I send a PUT user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log of "lucia" should hold 0 entries

  Scenario: A watering closed by an entry written by hand has no work to correct
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy |
      | watering | recorded | follows | North | 2026-12-10 | entry    |
    And I use If-Match '"1"'
    When I send a PUT user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the only stored cultivation log entry should belong to "lucia" and name "lucia" as its author
    And the stored cultivation log entry "<recorded>" should belong to "lucia" and name "lucia" as its author

  Scenario: A feeding without its product is refused and keeps what it had
    Given the gardener "lucia" has these feedings completed with their work:
      | name    | entry    | bed   | day        |
      | feeding | recorded | North | 2026-12-10 |
    And I use If-Match '"1"'
    When I send a PUT user request to "/api/v1/reminders/<feeding>/completion" with body
      """
      { "type": "fertilization", "date": "2026-12-10", "details": { "method": "soil" } }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the only stored cultivation log entry should belong to "lucia" and name "lucia" as its author
    And the stored cultivation log entry "<recorded>" should belong to "lucia" and name "lucia" as its author

  Scenario: A correction with an old version is refused and changes nothing
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    And I use If-Match '"0"'
    When I send a PUT user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-09" }
      """
    Then the response status code should be 412
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the only stored cultivation log entry should belong to "lucia" and name "lucia" as its author
    And the stored cultivation log entry "<recorded>" should belong to "lucia" and name "lucia" as its author

  Scenario: A correction without If-Match is refused and changes nothing
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    When I send a PUT user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-09" }
      """
    Then the response status code should be 428
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the stored cultivation log entry "<recorded>" should belong to "lucia" and name "lucia" as its author
