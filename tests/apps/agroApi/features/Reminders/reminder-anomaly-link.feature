@reminders
Feature: Link a treatment to the pest or disease it fights
  As a gardener
  I want to link a treatment to an anomaly and find it from the anomaly outlook
  So that I can see at a glance whether a risk already has a treatment planned

  Background:
    Given a bed exists

  Scenario: A treatment linked to an active anomaly is planned with its link
    Given a seeded anomaly "aphid" exists
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000701",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "treatment",
        "scheduledDate": "2026-12-05",
        "anomalySlug": "  aphid "
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "origin": "user", "type": "treatment", "anomalySlug": "aphid" }
      """
    And the stored reminder "5e000000-0000-4000-8000-000000000701" should match:
      | field       | operator | value |
      | anomalySlug | eq       | aphid |
      | origin      | eq       | user  |

  Scenario Outline: A reminder cannot be linked to <case>
    Given a seeded anomaly "aphid" exists
    And a seeded look-alike anomaly "whitefly" exists
    And the seeded anomaly "whitefly" is soft-deleted
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000702",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "<type>",
        "scheduledDate": "2026-12-05",
        "anomalySlug": <anomalySlug>
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000702"

    Examples:
      | case                              | type      | anomalySlug      |
      | an anomaly when it is a watering  | watering  | "aphid"          |
      | a slug that names no anomaly      | treatment | "thrips"         |
      | a retired anomaly                 | treatment | "whitefly"       |
      | a blank slug                      | treatment | "   "            |
      | a malformed slug                  | treatment | "Powdery Mildew" |
      | a null slug                       | treatment | null             |

  Scenario: The agenda lists my pending treatments for one anomaly
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000000703" linked to anomaly "aphid" exists for the bed
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000000704" linked to anomaly "whitefly" exists for the bed
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000000705" linked to anomaly "aphid" exists for another user
    And a pending reminder of type treatment exists on "2026-12-06" for the bed
    When I send a GET user request to "/api/v1/reminders?filter[anomaly][eq]=aphid&filter[status][eq]=pending"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field       | operator | value   |
      | anomalySlug | eq       | aphid   |
      | status      | eq       | pending |
      | bedId       | eq       | <bedId> |
    And the listed "id" should be "5e000000-0000-4000-8000-000000000703"

  Scenario: The agenda lists my treatments for several anomalies by due day with pages
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000000706" linked to anomaly "aphid" due on "2026-12-03" exists for the bed
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000000707" linked to anomaly "whitefly" due on "2026-12-09" exists for the bed
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000000708" linked to anomaly "powdery-mildew" due on "2026-12-20" exists for the bed
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000000711" linked to anomaly "aphid" due on "2027-01-04" exists for the bed
    When I send a GET user request to "/api/v1/reminders?filter[anomaly][in]=aphid,whitefly&filter[status][eq]=pending&filter[scheduledDate][gte]=2026-12-01&filter[scheduledDate][lte]=2026-12-31&sort[scheduledDate]=desc&pagination[limit]=1"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "pagination": { "page": 1, "limit": 1, "totalItems": 2, "totalPages": 2 } }
      """
    And the listed "id" should be "5e000000-0000-4000-8000-000000000707"

  Scenario: An anomaly no reminder names returns an empty page
    Given a pending treatment reminder with id "5e000000-0000-4000-8000-000000000709" linked to anomaly "aphid" exists for the bed
    When I send a GET user request to "/api/v1/reminders?filter[anomaly][eq]=thrips"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "data": [], "pagination": { "totalItems": 0 } }
      """

  Scenario: Retiring the anomaly keeps the link and the agenda still finds it
    Given a seeded anomaly "aphid" exists
    And a pending treatment reminder with id "5e000000-0000-4000-8000-000000000710" linked to anomaly "aphid" exists for the bed
    And I use If-Match '"0"'
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalyId>"
    Then the response status code should be 204
    And the stored anomaly "aphid" has status "DELETED"
    And the stored reminder "5e000000-0000-4000-8000-000000000710" should match:
      | field       | operator | value |
      | anomalySlug | eq       | aphid |
    And a GET user request to "/api/v1/reminders?filter[anomaly][eq]=aphid" should list the ids "5e000000-0000-4000-8000-000000000710"
