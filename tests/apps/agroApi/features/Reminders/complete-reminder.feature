@reminders
Feature: Complete a reminder and record its work
  As a gardener
  I want to say once that the work is done
  So that my log has it and my agenda goes on without writing it twice

  Background:
    Given a family exists
    And the following named plants exist:
      | key    | name   | knowledge.watering.frequency |
      | tomato | Tomato | weekly                       |
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-10"

  Scenario: Completing the watering of a bed records it and plans the next one
    Given the gardener "lucia" has these reminders:
      | name  | bed   | day        |
      | watering | North | 2026-12-10 |
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the response body should contain
      """
      {
        "reminder": { "id": "<watering>", "status": "completed", "resolvedAt": "2026-12-10T12:00:00.000Z", "version": 1 },
        "entries": [{ "type": "watering", "scope": "bed", "bedId": "<North>", "date": "2026-12-10", "recordedAt": "2026-12-10T12:00:00.000Z" }],
        "nextReminders": [{ "type": "watering", "scope": "bed", "bedId": "<North>", "scheduledDate": "2026-12-17", "status": "pending", "origin": "system" }]
      }
      """
    And the completion should have recorded 1 entry and planned 1 next reminder
    And the response body should not have the fields "reminder.recordedEntryIds,entries[0].details,entries[0].userId"
    And the cultivation log of "lucia" should hold 1 entry
    And the only stored cultivation log entry should belong to "lucia" and name "lucia" as its author
    And the next watering after "watering" should be due on "2026-12-17" for the bed "North"
    And exactly 2 reminders should be stored
    And the stored reminder "watering" should hold no null
    And the gardener "lucia" should read from "/api/v1/cultivation-log-entries?filter[bedId][eq]=<North>" a body containing
      """
      { "data": [{ "type": "watering", "scope": "bed", "date": "2026-12-10" }] }
      """
    And the gardener "lucia" should read from "/api/v1/reminders?filter[status][eq]=pending" a body containing
      """
      { "data": [{ "type": "watering", "bedId": "<North>", "scheduledDate": "2026-12-17" }] }
      """

  Scenario: Completing the watering of 14 plants records one entry that names them all
    Given the bed "North" has 14 growing crops of the plant "tomato" called "row"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000008001" due on "2026-12-10" exists for the crops "row"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000008001/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "entries": [{ "type": "watering", "scope": "crops", "bedId": "<North>" }] }
      """
    And the completion should have recorded 1 entry and planned 1 next reminder
    And the only entry of the completion should hold the crops "row" in order
    And the cultivation log of "lucia" should hold 1 entry
    And the next watering after "5e000000-0000-4000-8000-000000008001" should be due on "2026-12-17" for the crops "row" of the bed "North"

  Scenario Outline: Repeating the request with the version <version> records nothing again
    Given the gardener "lucia" has these reminders:
      | name  | bed   | day        | status    | version |
      | watering | North | 2026-12-10 | completed | 1       |
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And the cultivation log of the gardener "lucia" holds:
      | name     | bed   | type     | date       |
      | recorded | North | watering | 2026-12-10 |
    And I use If-Match '"<version>"'
    When I send a POST user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be <status>
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log should be unchanged since it was seeded

    Examples:
      | version | status |
      | 0       | 412    |
      | 1       | 409    |

  Scenario: Completing needs the current version
    Given the gardener "lucia" has these reminders:
      | name  | bed   | day        |
      | watering | North | 2026-12-10 |
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    When I send a POST user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 428
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log of "lucia" should hold 0 entries

  Scenario: The recorded watering completes no other reminder when the system reacts
    Given the gardener "lucia" has these reminders:
      | name     | bed   | day        |
      | watering    | North | 2026-12-10 |
      | overdue | North | 2026-12-01 |
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And I use If-Match '"0"'
    When I send a POST user request to "/api/v1/reminders/<watering>/completion" with body
      """
      { "type": "watering", "date": "2026-12-10" }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And no outbox records should be staged
    When the reminders consumer processes staged events
    Then the next watering after "watering" should be due on "2026-12-17" for the bed "North"
    And the reminder "overdue" should be stored as it was seeded
    And exactly 3 reminders should be stored
