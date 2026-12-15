@reminders
Feature: See why the system made, moved or closed a reminder
  As a gardener
  I want each reminder the system touched to say what it did and why
  So that I can trust the agenda the app keeps for me

  Background:
    Given a bed exists

  Scenario Outline: A treatment raised by the anomaly outlook from <outlookEntry>
    Given a pending system treatment with id "5e000000-0000-4000-8000-000000000801" for anomaly "aphid" raised by <outlookEntry> exists for the bed
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000801"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "origin": "system",
        "type": "treatment",
        "anomalySlug": "aphid",
        "cause": { "kind": "anomalyRisk", "outlookEntry": "<outlookEntry>" }
      }
      """

    Examples:
      | outlookEntry         |
      | emergenceWindow      |
      | weatherRisk          |

  Scenario: A follow-up names the reminder it follows
    Given a pending system follow-up reminder with id "5e000000-0000-4000-8000-000000000802" after "5e000000-0000-4000-8000-000000000899" exists for the bed
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000802"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "origin": "system",
        "cause": {
          "kind": "followUp",
          "previousReminderId": "5e000000-0000-4000-8000-000000000899"
        }
      }
      """

  Scenario: A reminder moved by rain keeps the day it was first due
    Given a reminder with id "5e000000-0000-4000-8000-000000000803" first due on "2026-12-05" deferred to "2026-12-07" for rain exists for the bed
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000803"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "origin": "user",
        "scheduledDate": "2026-12-07",
        "deferral": { "originalDate": "2026-12-05", "reason": "rain" }
      }
      """

  Scenario: A reminder moved twice keeps the day it was first due
    Given a reminder with id "5e000000-0000-4000-8000-000000000804" first due on "2026-12-05" deferred twice to "2026-12-09" exists for the bed
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000804"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "scheduledDate": "2026-12-09",
        "deferral": { "originalDate": "2026-12-05", "reason": "rain" }
      }
      """

  Scenario: A reminder the system completed says the action was logged
    Given a reminder with id "5e000000-0000-4000-8000-000000000805" completed by the system exists for the bed
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000805"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "status": "completed",
        "resolvedAt": "2026-12-03T06:00:00.000Z",
        "resolutionCode": "actionLogged"
      }
      """

  Scenario Outline: A reminder the system dismissed as <code> carries no reason of mine
    Given a reminder with id "5e000000-0000-4000-8000-000000000806" dismissed by the system as <code> exists for the bed
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000806"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "status": "dismissed", "resolutionCode": "<code>" }
      """
    And the response body should not have the fields "dismissedReason"

    Examples:
      | code             |
      | anomalyRecovered |
      | instanceRemoved  |
      | bedRemoved       |
      | bedEmptied       |
      | riskSubsided     |
