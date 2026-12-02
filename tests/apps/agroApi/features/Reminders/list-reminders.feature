@reminders
Feature: See my care agenda
  As a gardener
  I want to list my reminders by state, type, bed, crop and due day
  So that I can see what needs doing and when

  Background:
    Given a bed exists

  Scenario: Only my reminders are listed, paginated, with no entity tag
    Given reminders exist on the days "2026-12-01,2026-12-02,2026-12-03"
    And a reminder with id "5e000000-0000-4000-8000-000000000101" exists for another user
    When I send a GET user request to "/api/v1/reminders?pagination[limit]=2"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the response body should contain
      """
      { "pagination": { "page": 1, "limit": 2, "totalItems": 3, "totalPages": 2 } }
      """
    And every item should match:
      | field  | operator | value   |
      | bedId  | eq       | <bedId> |
      | status | eq       | pending |

  Scenario: Without a sort the agenda comes by due day ascending
    Given reminders exist on the days "2026-12-07,2026-12-01,2026-12-04"
    When I send a GET user request to "/api/v1/reminders"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "scheduledDate" should be "2026-12-01,2026-12-04,2026-12-07"

  Scenario: The agenda can come by due day descending
    Given reminders exist on the days "2026-12-07,2026-12-01,2026-12-04"
    When I send a GET user request to "/api/v1/reminders?sort[scheduledDate]=desc"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "scheduledDate" should be "2026-12-07,2026-12-04,2026-12-01"

  Scenario: Filter by state
    Given a pending reminder of type watering exists on "2026-12-01" for the bed
    And a completed reminder of type watering exists on "2026-12-02" for the bed
    And a dismissed reminder of type watering exists on "2026-12-03" for the bed
    When I send a GET user request to "/api/v1/reminders?filter[status][eq]=pending"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field  | operator | value   |
      | status | eq       | pending |
    And the listed "scheduledDate" should be "2026-12-01"

  Scenario: Filter by type
    Given a pending reminder of type watering exists on "2026-12-01" for the bed
    And a pending reminder of type pruning exists on "2026-12-02" for the bed
    And a pending reminder of type treatment exists on "2026-12-03" for the bed
    When I send a GET user request to "/api/v1/reminders?filter[type][in]=pruning,treatment"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator | value              |
      | type  | in       | pruning,treatment  |
    And the listed "scheduledDate" should be "2026-12-02,2026-12-03"

  Scenario: Filter by bed
    Given reminders exist on the days "2026-12-01,2026-12-02"
    And a bed exists
    And reminders exist on the days "2026-12-03"
    When I send a GET user request to "/api/v1/reminders?filter[bedId][eq]=<bedId>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator | value   |
      | bedId | eq       | <bedId> |
    And the listed "scheduledDate" should be "2026-12-03"

  Scenario: Filter by crop
    Given a crop exists in the bed
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000102" exists for the crop
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000103" exists for the bed
    When I send a GET user request to "/api/v1/reminders?filter[plantInstanceId][eq]=<cropId>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field           | operator | value    |
      | plantInstanceId | eq       | <cropId> |
    And the listed "id" should be "5e000000-0000-4000-8000-000000000102"

  Scenario: Filter by a due-day range, both bounds included
    Given reminders exist on the days "2026-11-30,2026-12-01,2026-12-04,2026-12-07,2026-12-08"
    When I send a GET user request to "/api/v1/reminders?filter[scheduledDate][gte]=2026-12-01&filter[scheduledDate][lte]=2026-12-07"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "scheduledDate" should be "2026-12-01,2026-12-04,2026-12-07"

  Scenario: Filter by an open-ended due-day range
    Given reminders exist on the days "2026-11-30,2026-12-01,2026-12-04"
    When I send a GET user request to "/api/v1/reminders?filter[scheduledDate][lte]=2026-12-01"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "scheduledDate" should be "2026-11-30,2026-12-01"

  Scenario: A range that starts after it ends gives an empty page
    Given reminders exist on the days "2026-12-01,2026-12-04"
    When I send a GET user request to "/api/v1/reminders?filter[scheduledDate][gte]=2026-12-07&filter[scheduledDate][lte]=2026-12-01"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the list should be empty

  Scenario Outline: Refuse a listing query the agenda does not declare (<case>)
    When I send a GET user request to "/api/v1/reminders?<query>"
    Then the response status code should be 400
    And response matches OpenAPI contract

    Examples:
      | case                     | query                                  |
      | exact due day            | filter[scheduledDate][eq]=2026-12-01   |
      | due day that is no day   | filter[scheduledDate][gte]=2026-02-30  |
      | unknown state            | filter[status][eq]=done                |
      | undeclared filter        | filter[userId][eq]=<bedId>             |
      | undeclared sort key      | sort[createdAt]=asc                    |

  Scenario: A reminder of another gardener is not found
    Given a reminder with id "5e000000-0000-4000-8000-000000000104" exists for another user
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000104"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: The agenda needs an authenticated gardener
    When I send a GET request to "/api/v1/reminders"
    Then the response status code should be 401
    And response matches OpenAPI contract
