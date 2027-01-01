@reminders
Feature: Undo a completed reminder and its work
  As a gardener
  I want to take back a completion made by mistake
  So that my agenda and my log tell the same story

  Background:
    Given a family exists
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-12"

  Scenario: Undoing a watering leaves it pending, without its entry or its next one
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    And I use If-Match '"1"'
    When I send a DELETE user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"2"'
    And the response body should contain
      """
      { "id": "<watering>", "status": "pending", "scheduledDate": "2026-12-10", "version": 2 }
      """
    And the response body should not have the fields "resolvedAt,recordedEntryIds,changedByPerson"
    And the stored reminder "watering" should match:
      | field   | operator | value   |
      | status  | eq       | pending |
      | version | eq       | 2       |
    And the stored reminder "watering" should not have the fields "resolvedAt,recordedEntryIds"
    And the stored reminder "watering" should hold no null
    And no cultivation log entry should be stored with id "<recorded>"
    And no reminder should be stored with id "follows"

  Scenario: A next watering that a person moved to another day stays
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | nextMovedTo |
      | watering | recorded | follows | North | 2026-12-10 | 2026-12-20  |
    And I use If-Match '"1"'
    When I send a DELETE user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the reminder "follows" should be stored as it was seeded
    And no cultivation log entry should be stored with id "<recorded>"

  Scenario: A watering completed by its status only has no work to undo
    Given the gardener "lucia" has these reminders:
      | name     | bed   | day        | status    |
      | watering | North | 2026-12-10 | completed |
    And I use If-Match '"0"'
    When I send a DELETE user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded

  Scenario: A watering closed by an entry written by hand has no work to undo
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy |
      | watering | recorded | follows | North | 2026-12-10 | entry    |
    And I use If-Match '"1"'
    When I send a DELETE user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log of "lucia" should hold 1 entry

  Scenario Outline: An undo with <case> is refused and changes nothing
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    And I use If-Match '<tag>'
    When I send a DELETE user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 412
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log of "lucia" should hold 1 entry

    Examples:
      | case              | tag |
      | an old version    | "0" |
      | a version to come | "2" |

  Scenario: An undo without If-Match is refused and changes nothing
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        |
      | watering | recorded | follows | North | 2026-12-10 |
    When I send a DELETE user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 428
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log of "lucia" should hold 1 entry

  Scenario: An undo repeated with the version of the completion changes nothing more
    Given the gardener "lucia" has these reminders:
      | name     | bed   | day        | version |
      | watering | North | 2026-12-10 | 2       |
    And I use If-Match '"1"'
    When I send a DELETE user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 412
    And response matches OpenAPI contract
    And the stored reminders should be unchanged since they were seeded

  Scenario: Reading a completion tells what an undo deletes
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | liters |
      | watering | recorded | follows | North | 2026-12-10 | 20     |
    When I send a GET user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the response body should contain
      """
      { "undo": "undoable", "entries": [{ "id": "<recorded>", "type": "watering", "date": "2026-12-10", "details": { "amountLiters": 20 } }] }
      """
    And the stored reminders should be unchanged since they were seeded

  Scenario: Reading a reminder completed by its status tells that it recorded nothing
    Given the gardener "lucia" has these reminders:
      | name     | bed   | day        | status    |
      | watering | North | 2026-12-10 | completed |
    When I send a GET user request to "/api/v1/reminders/<watering>/completion"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "undo": "notRecorded", "entries": [] }
      """
