@cultivation-log
Feature: Find the work done on one bed, on one crop or of one kind
  As a gardener
  I want to narrow my log down
  So that I can follow one bed, one crop or one kind of work

  Background:
    Given the cultivation log of the user holds:
      | name            | type          | scope    | date       | bed   | crop |
      | north watering  | watering      | bed      | 2026-12-01 | North |      |
      | north feeding   | fertilization | bed      | 2026-12-02 | North |      |
      | tomato pruning  | pruning       | instance | 2026-12-03 | North | T1   |
      | tomato cure     | treatment     | instance | 2026-12-04 | North | T1   |
      | south treatment | treatment     | bed      | 2026-12-05 | South |      |
      | pepper pruning  | pruning       | instance | 2026-12-06 | South | P1   |

  Scenario Outline: Filter by <what>
    When I send a GET user request to "/api/v1/cultivation-log-entries?<filter>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field   | operator   | value   |
      | <field> | <operator> | <value> |
    And the listed cultivation log entries should be "<entries>"

    Examples:
      | what          | filter                                 | field | operator | value                  | entries                        |
      | one type      | filter[type][eq]=treatment             | type  | eq       | treatment              | south treatment,tomato cure    |
      | several types | filter[type][in]=watering,fertilization | type  | in       | watering,fertilization | north feeding,north watering   |
      | scope         | filter[scope][eq]=bed                  | scope | eq       | bed                    | south treatment,north feeding,north watering |

  Scenario: Filter by bed gives the work on the bed and on its crops
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[bedId][eq]=<North>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator | value   |
      | bedId | eq       | <North> |
    And the listed cultivation log entries should be "tomato cure,tomato pruning,north feeding,north watering"

  Scenario: Filter by crop
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][eq]=<T1>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field           | operator | value |
      | plantInstanceId | eq       | <T1>  |
    And the listed cultivation log entries should be "tomato cure,tomato pruning"

  Scenario Outline: A filter by <what> is refused
    When I send a GET user request to "/api/v1/cultivation-log-entries?<filter>"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<key>"

    Examples:
      | what                  | filter                       | key             |
      | an undeclared field   | filter[date][gte]=2026-12-01 | filter.date     |
      | a bed without a UUID  | filter[bedId][eq]=nope       | filter.bedId.eq |
