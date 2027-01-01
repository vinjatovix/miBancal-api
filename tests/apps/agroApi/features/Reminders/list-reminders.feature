@reminders
Feature: See my care agenda
  As a gardener
  I want to list my reminders by state, type, bed, crops and due day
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

  Scenario Outline: Filter reminders by new kinds (<what>)
    Given a pending reminder of type watering exists on "2026-12-01" for the bed
    And a pending reminder of type weeding exists on "2026-12-02" for the bed
    And a pending reminder of type mulching exists on "2026-12-03" for the bed
    And a pending reminder of type staking exists on "2026-12-04" for the bed
    And a pending reminder of type soilPreparation exists on "2026-12-05" for the bed
    And a pending reminder of type thinning exists on "2026-12-06" for the bed
    And a pending reminder of type prickingOut exists on "2026-12-07" for the bed
    And a pending reminder of type sowing exists on "2026-12-08" for the bed
    When I send a GET user request to "/api/v1/reminders?<filter>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "scheduledDate" should be "<dates>"

    Examples:
      | what                  | filter                                                                                                  | dates                                                                          |
      | weeding alone         | filter[type][eq]=weeding                                                                                | 2026-12-02                                                                     |
      | mulching alone        | filter[type][eq]=mulching                                                                               | 2026-12-03                                                                     |
      | staking alone         | filter[type][eq]=staking                                                                                | 2026-12-04                                                                     |
      | soilPreparation alone | filter[type][eq]=soilPreparation                                                                        | 2026-12-05                                                                     |
      | thinning alone        | filter[type][eq]=thinning                                                                               | 2026-12-06                                                                     |
      | prickingOut alone     | filter[type][eq]=prickingOut                                                                            | 2026-12-07                                                                     |
      | sowing alone          | filter[type][eq]=sowing                                                                                 | 2026-12-08                                                                     |
      | new kinds together    | filter[type][in]=weeding,mulching,staking,soilPreparation,thinning,prickingOut,sowing                    | 2026-12-02,2026-12-03,2026-12-04,2026-12-05,2026-12-06,2026-12-07,2026-12-08 |
      | old and new together  | filter[type][in]=watering,weeding,sowing                                                                | 2026-12-01,2026-12-02,2026-12-08                                              |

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

  Scenario: Filter by one crop lists every set that holds it
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "C" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "D" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000120" exists for the crops "C,D"
    And a pending pruning reminder with id "5e000000-0000-4000-8000-000000000121" exists for the crops "C"
    And a pending harvest reminder with id "5e000000-0000-4000-8000-000000000122" exists for the crops "D"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000123" exists for the bed "North"
    When I send a GET user request to "/api/v1/reminders?filter[plantInstanceIds][has]=<C>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field            | operator | value |
      | scope            | eq       | crops |
      | plantInstanceIds | hasAny   | <C>   |
    And the listed "id" should be exactly "5e000000-0000-4000-8000-000000000120,5e000000-0000-4000-8000-000000000121" in any order

  Scenario: Filter by several crops lists a set holding more than one of them once
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "C" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "D" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a growing crop "E" sown on "2026-03-10" grows in bed "North" at 80, 80
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000130" exists for the crops "C,D"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000131" exists for the crops "E"
    When I send a GET user request to "/api/v1/reminders?filter[plantInstanceIds][hasAny]=<C>,<D>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "id" should be "5e000000-0000-4000-8000-000000000130"

  Scenario: Filter by bed lists the crop reminders among the bed's reminders
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "C" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000140" exists for the crops "C"
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000000141" exists for the bed "North"
    When I send a GET user request to "/api/v1/reminders?filter[bedId][eq]=<North>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed "id" should be exactly "5e000000-0000-4000-8000-000000000140,5e000000-0000-4000-8000-000000000141" in any order

  Scenario Outline: The retired crop filters are refused (<filter>)
    Given a crop exists in the bed
    When I send a GET user request to "/api/v1/reminders?<filter>=<cropId>"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<key>"

    Examples:
      | filter                       | key                          |
      | filter[plantInstanceId][eq]  | filter.plantInstanceId       |
      | filter[plantInstanceIds][in] | filter.plantInstanceIds.in   |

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

  Scenario: Filter by a single due day
    Given reminders exist on the days "2026-11-30,2026-12-01,2026-12-02"
    When I send a GET user request to "/api/v1/reminders?filter[scheduledDate][gte]=2026-12-01&filter[scheduledDate][lte]=2026-12-01"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field         | operator | value      |
      | scheduledDate | eq       | 2026-12-01 |
    And the listed "scheduledDate" should be "2026-12-01"

  Scenario: A range that starts after it ends is refused
    Given reminders exist on the days "2026-12-01,2026-12-04"
    When I send a GET user request to "/api/v1/reminders?filter[scheduledDate][gte]=2026-12-07&filter[scheduledDate][lte]=2026-12-01"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "filter.scheduledDate"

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

  Scenario: A reminder already read is not sent again
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000105" exists for the bed
    And I use If-None-Match '"0"'
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000105"
    Then the response status code should be 304
    And the response body should be empty
    And response matches OpenAPI contract

  Scenario: A reminder of another gardener is not found
    Given a reminder with id "5e000000-0000-4000-8000-000000000104" exists for another user
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000104"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario: The agenda needs an authenticated gardener
    When I send a GET request to "/api/v1/reminders"
    Then the response status code should be 401
    And response matches OpenAPI contract
