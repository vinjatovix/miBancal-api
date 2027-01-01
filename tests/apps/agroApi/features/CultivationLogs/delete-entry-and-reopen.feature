@cultivation-log @reminders
Feature: Delete an entry and choose what happens to the agenda
  As a gardener
  I want to say if the reminders that a mistaken entry closed go back to pending
  So that my agenda and my log tell the same story

  Background:
    Given a family exists
    And the gardener "lucia" is the user of the shared tests
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-12"

  Scenario: The preview tells only the reminder that the entry closed
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy |
      | watering | recorded | follows | North | 2026-12-10 | entry    |
      | another  | other    | later   | South | 2026-12-10 | entry    |
    When I send a GET user request to "/api/v1/cultivation-log-entries/<recorded>/deletion-preview"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the response body should contain
      """
      { "reopenableReminders": [{ "id": "<watering>", "status": "completed" }] }
      """
    And the response body should not hold the id of "another"
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log of "lucia" should hold 2 entries

  Scenario Outline: The preview of an entry tells none when <case>
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy   |
      | watering | recorded | follows | North | 2026-12-10 | <closedBy> |
    When I send a GET user request to "/api/v1/cultivation-log-entries/<recorded>/deletion-preview"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should be
      """
      { "reopenableReminders": [] }
      """

    Examples:
      | case                                        | closedBy         |
      | a previous version closed it without a link | entryWithoutLink |
      | a person closed it in another way since     | statusAfterEntry |

  Scenario: The preview of an entry that closed nothing is empty
    Given the cultivation log of the user holds:
      | name     | bed   |
      | recorded | North |
    When I send a GET user request to "/api/v1/cultivation-log-entries/<recorded>/deletion-preview"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should be
      """
      { "reopenableReminders": [] }
      """

  Scenario Outline: Choosing to reopen leaves pending the watering closed by <case>
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy   |
      | watering | recorded | follows | North | 2026-12-10 | <closedBy> |
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<recorded>?reopenReminders=true"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no cultivation log entry should be stored with id "<recorded>"
    And no reminder should be stored with id "follows"
    And the stored reminder "watering" should match:
      | field         | operator | value      |
      | status        | eq       | pending    |
      | scheduledDate | eq       | 2026-12-10 |
      | version       | eq       | 2          |
    And the stored reminder "watering" should not have the fields "resolvedAt,resolutionCode,recordedEntryIds,resolvedByEntry"
    And the stored reminder "watering" should hold no null

    Examples:
      | case                     | closedBy |
      | an entry written by hand | entry    |
      | its own work             | ownWork  |

  Scenario Outline: Deleting with <query> changes no reminder
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy |
      | watering | recorded | follows | North | 2026-12-10 | entry    |
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<recorded><suffix>"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no cultivation log entry should be stored with id "<recorded>"
    And the stored reminders should be unchanged since they were seeded

    Examples:
      | query                     | suffix                 |
      | no choice                 |                        |
      | the choice not to reopen  | ?reopenReminders=false |

  Scenario: A reminder that a person reopened and completed since does not change
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy         |
      | watering | recorded | follows | North | 2026-12-10 | statusAfterEntry |
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<recorded>?reopenReminders=true"
    Then the response status code should be 204
    And response matches OpenAPI contract
    And no cultivation log entry should be stored with id "<recorded>"
    And the stored reminders should be unchanged since they were seeded

  Scenario: A choice that is neither true nor false is refused and deletes nothing
    Given the gardener "lucia" has these waterings completed with their work:
      | name     | entry    | next    | bed   | day        | closedBy |
      | watering | recorded | follows | North | 2026-12-10 | entry    |
    When I send a DELETE user request to "/api/v1/cultivation-log-entries/<recorded>?reopenReminders=yes"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "reopenReminders"
    And the stored reminders should be unchanged since they were seeded
    And the cultivation log of "lucia" should hold 1 entry
