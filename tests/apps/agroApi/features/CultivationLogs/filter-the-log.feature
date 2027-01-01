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

  Scenario Outline: Filter by new work kinds (<what>)
    Given the cultivation log of the user holds:
      | name            | type            | scope    | date       | bed   | crop | crops  |
      | bed weeding     | weeding         | bed      | 2026-12-07 | North |      |        |
      | bed mulching    | mulching        | bed      | 2026-12-08 | North |      |        |
      | tomato staking  | staking         | instance | 2026-12-09 | North | T1   |        |
      | soil prep       | soilPreparation | bed      | 2026-12-10 | North |      |        |
      | tomato thinning | thinning        | crops    | 2026-12-11 | North |      | T1, T2 |
      | tomato pricking | prickingOut     | crops    | 2026-12-12 | North |      | T1, T2 |
      | tomato sowing   | sowing          | crops    | 2026-12-13 | North |      | T1, T2 |
      | tomato planting | seedlingPlanting | crops   | 2026-12-14 | North |      | T1, T2 |
      | tomato move     | transplant      | instance | 2026-12-15 | North | T1   |        |
    When I send a GET user request to "/api/v1/cultivation-log-entries?<filter>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed cultivation log entries should be "<entries>"

    Examples:
      | what                  | filter                                                                               | entries                                                                                         |
      | weeding alone         | filter[type][eq]=weeding                                                             | bed weeding                                                                                     |
      | mulching alone        | filter[type][eq]=mulching                                                            | bed mulching                                                                                    |
      | staking alone         | filter[type][eq]=staking                                                             | tomato staking                                                                                  |
      | soilPreparation alone | filter[type][eq]=soilPreparation                                                     | soil prep                                                                                       |
      | thinning alone        | filter[type][eq]=thinning                                                            | tomato thinning                                                                                 |
      | prickingOut alone     | filter[type][eq]=prickingOut                                                         | tomato pricking                                                                                 |
      | sowing alone          | filter[type][eq]=sowing                                                              | tomato sowing                                                                                   |
      | seedlings alone       | filter[type][eq]=seedlingPlanting | tomato planting |
      | every planting out    | filter[type][in]=transplant,seedlingPlanting | tomato move,tomato planting |
      | new kinds together    | filter[type][in]=weeding,mulching,staking,soilPreparation,thinning,prickingOut,sowing | tomato sowing,tomato pricking,tomato thinning,soil prep,tomato staking,bed mulching,bed weeding |
      | old and new together  | filter[type][in]=watering,weeding,sowing                                             | tomato sowing,bed weeding,north watering                                                        |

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

  Scenario Outline: Filter by <what> finds the sets that hold them, each one once
    Given the cultivation log of the user holds:
      | name         | type     | scope | date       | bed   | crops      |
      | tomato soak  | watering | crops | 2026-12-07 | North | T1, T2     |
      | tomato crop  | harvest  | crops | 2026-12-08 | North | T2, T1, T3 |
      | pepper soak  | watering | crops | 2026-12-09 | South | P1, P2     |
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][<operator>]=<crops>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed cultivation log entries should be "<entries>"

    Examples:
      | what                                    | operator | crops     | entries                                            |
      | the crop of a set, with entries alone   | eq       | <T1>      | tomato crop,tomato soak,tomato cure,tomato pruning |
      | the first crop of a set                 | eq       | <T2>      | tomato crop,tomato soak                            |
      | the last crop of a set                  | eq       | <T3>      | tomato crop                                        |
      | two crops of the same sets              | in       | <T2>,<T3> | tomato crop,tomato soak                            |
      | crops of sets in two beds               | in       | <T3>,<P2> | pepper soak,tomato crop                            |

  Scenario: The filter by crop finds neither the work on its bed, the sets of its neighbours nor the container handed over with it
    Given the cultivation log of the user holds:
      | name        | type     | scope | date       | bed   | crops  | held |
      | whole bed   | watering | bed   | 2026-12-07 | North |        |      |
      | tomato soak | watering | crops | 2026-12-08 | North | T1, T2 |      |
      | handed over | handover | bed   | 2026-12-09 | North |        | T9   |
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][eq]=<T9>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the list should be empty

  Scenario: Filter by the scope of the sets
    Given the cultivation log of the user holds:
      | name        | type     | scope | date       | bed   | crops  |
      | tomato soak | watering | crops | 2026-12-07 | North | T1, T2 |
      | pepper soak | watering | crops | 2026-12-09 | South | P1     |
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[scope][eq]=crops"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator | value |
      | scope | eq       | crops |
    And the listed cultivation log entries should be "pepper soak,tomato soak"

  Scenario Outline: Filter by a crop of a set and by <what>
    Given the cultivation log of the user holds:
      | name          | type     | scope | date       | bed   | crops  |
      | first soak    | watering | crops | 2026-12-07 | North | T1, T2 |
      | tomato crop   | harvest  | crops | 2026-12-08 | North | T1, T2 |
      | south soak    | watering | crops | 2026-12-08 | South | T1, T2 |
      | later soak    | watering | crops | 2026-12-10 | North | T1, T2 |
      | another soak  | watering | crops | 2026-12-08 | North | T2     |
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][eq]=<T1>&<filter>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field   | operator   | value   |
      | <field> | <operator> | <value> |
    And the listed cultivation log entries should be "<entries>"

    Examples:
      | what         | filter                            | field      | operator | value      | entries                                           |
      | a type       | filter[type][eq]=watering         | type       | eq       | watering   | later soak,south soak,first soak                  |
      | the scope    | filter[scope][eq]=crops           | scope      | eq       | crops      | later soak,south soak,tomato crop,first soak      |
      | the bed      | filter[bedId][eq]=<South>         | bedId      | eq       | <South>    | south soak                                        |
      | a first day  | filter[date][gte]=2026-12-08      | date       | gte      | 2026-12-08 | later soak,south soak,tomato crop                 |
      | a last day   | filter[date][lte]=2026-12-07      | date       | lte      | 2026-12-07 | first soak,tomato cure,tomato pruning             |
      | a permission | filter[permission][eq]=owner      | permission | eq       | owner      | later soak,south soak,tomato crop,first soak,tomato cure,tomato pruning |

  Scenario: Filter by a crop of a set and by everything else together
    Given the cultivation log of the user holds:
      | name         | type     | scope | date       | bed   | crops  |
      | wanted       | watering | crops | 2026-12-08 | North | T1, T2 |
      | other type   | harvest  | crops | 2026-12-08 | North | T1, T2 |
      | other bed    | watering | crops | 2026-12-08 | South | T1, T2 |
      | other day    | watering | crops | 2026-12-10 | North | T1, T2 |
      | other crop   | watering | crops | 2026-12-08 | North | T2     |
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[plantInstanceId][eq]=<T1>&filter[type][eq]=watering&filter[scope][eq]=crops&filter[bedId][eq]=<North>&filter[date][gte]=2026-12-07&filter[date][lte]=2026-12-09&filter[permission][eq]=owner"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field      | operator | value      |
      | type       | eq       | watering   |
      | scope      | eq       | crops      |
      | bedId      | eq       | <North>    |
      | date       | gte      | 2026-12-07 |
      | date       | lte      | 2026-12-09 |
      | permission | eq       | owner      |
    And the listed cultivation log entries should be "wanted"

  Scenario Outline: Following the pages of a crop in a range of days gives its work once, <order> day first
    Given the cultivation log of the user holds:
      | name    | type     | scope | date       | recordedAt               | bed   | crops  |
      | early   | watering | crops | 2026-12-02 | 2026-12-20T08:00:00.000Z | North | T1, T2 |
      | morning | watering | crops | 2026-12-04 | 2026-12-20T09:00:00.000Z | North | T2, T1 |
      | others  | watering | crops | 2026-12-04 | 2026-12-20T10:00:00.000Z | North | T2     |
      | evening | harvest  | crops | 2026-12-05 | 2026-12-20T19:00:00.000Z | North | T1     |
      | late    | watering | crops | 2026-12-09 | 2026-12-20T20:00:00.000Z | North | T1, T2 |
    When I list the cultivation log with "filter[plantInstanceId][eq]=<T1>&filter[date][gte]=2026-12-03&filter[date][lte]=2026-12-06" <order> day first in pages of 2 until there is no next page
    Then response matches OpenAPI contract
    And the 2 pages should list exactly the cultivation log entries "<entries>"

    Examples:
      | order  | entries                                    |
      | newest | evening,morning,tomato cure,tomato pruning |
      | oldest | tomato pruning,tomato cure,morning,evening |

  Scenario: Filter by a first and a last day, both included
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-12-02&filter[date][lte]=2026-12-05"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator | value      |
      | date  | gte      | 2026-12-02 |
      | date  | lte      | 2026-12-05 |
    And the listed cultivation log entries should be "south treatment,tomato cure,tomato pruning,north feeding"

  Scenario Outline: Filter by the day of the work with <what>
    When I send a GET user request to "/api/v1/cultivation-log-entries?<filter>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator   | value |
      | date  | <operator> | <day> |
    And the listed cultivation log entries should be "<entries>"

    Examples:
      | what             | filter                                                    | operator | day        | entries                                    |
      | a first day only | filter[date][gte]=2026-12-04                              | gte      | 2026-12-04 | pepper pruning,south treatment,tomato cure |
      | a last day only  | filter[date][lte]=2026-12-02                              | lte      | 2026-12-02 | north feeding,north watering               |
      | one single day   | filter[date][gte]=2026-12-03&filter[date][lte]=2026-12-03 | eq       | 2026-12-03 | tomato pruning                             |

  Scenario Outline: Work written down late is found by the day it was done (<when>)
    Given the cultivation log of the user holds:
      | name          | type     | scope | date       | recordedAt               | bed   |
      | late watering | watering | bed   | 2026-12-15 | 2026-12-22T18:00:00.000Z | North |
      | todays work   | watering | bed   | 2026-12-22 | 2026-12-22T18:05:00.000Z | North |
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[date][gte]=<first>&filter[date][lte]=<last>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator | value   |
      | date  | gte      | <first> |
      | date  | lte      | <last>  |
    And the listed cultivation log entries should be "<entry>"

    Examples:
      | when                   | first      | last       | entry         |
      | the week of the work   | 2026-12-14 | 2026-12-20 | late watering |
      | the day of the writing | 2026-12-22 | 2026-12-22 | todays work   |

  Scenario Outline: Days without work give an empty list (<when>)
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[date][gte]=<first>&filter[date][lte]=<last>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the list should be empty

    Examples:
      | when          | first      | last       |
      | in the past   | 2026-11-01 | 2026-11-30 |
      | in the future | 2090-01-01 | 2090-01-31 |

  Scenario Outline: Filter by a range of days and by <what>
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[date][gte]=<first>&filter[date][lte]=<last>&<filter>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field   | operator | value   |
      | date    | gte      | <first> |
      | date    | lte      | <last>  |
      | <field> | eq       | <value> |
    And the listed cultivation log entries should be "<entries>"

    Examples:
      | what       | first      | last       | filter                           | field           | value     | entries                                  |
      | type       | 2026-12-02 | 2026-12-04 | filter[type][eq]=treatment       | type            | treatment | tomato cure                              |
      | scope      | 2026-12-02 | 2026-12-04 | filter[scope][eq]=bed            | scope           | bed       | north feeding                            |
      | bed        | 2026-12-02 | 2026-12-05 | filter[bedId][eq]=<North>        | bedId           | <North>   | tomato cure,tomato pruning,north feeding |
      | crop       | 2026-12-04 | 2026-12-06 | filter[plantInstanceId][eq]=<T1> | plantInstanceId | <T1>      | tomato cure                              |
      | permission | 2026-12-02 | 2026-12-03 | filter[permission][eq]=owner     | permission      | owner     | tomato pruning,north feeding             |

  Scenario: Filter by a range of days and by everything else together
    Given the cultivation log of the user holds:
      | name             | type     | scope    | date       | bed   | crop |
      | earlier pruning  | pruning  | instance | 2026-12-01 | North | T1   |
      | later pruning    | pruning  | instance | 2026-12-06 | North | T1   |
      | tomato watering  | watering | instance | 2026-12-03 | North | T1   |
      | pruning in South | pruning  | instance | 2026-12-03 | South | T1   |
      | other crop       | pruning  | instance | 2026-12-03 | North | P2   |
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-12-02&filter[date][lte]=2026-12-05&filter[type][in]=pruning,treatment&filter[scope][eq]=instance&filter[bedId][eq]=<North>&filter[plantInstanceId][eq]=<T1>&filter[permission][eq]=owner"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field           | operator | value             |
      | date            | gte      | 2026-12-02        |
      | date            | lte      | 2026-12-05        |
      | type            | in       | pruning,treatment |
      | scope           | eq       | instance          |
      | bedId           | eq       | <North>           |
      | plantInstanceId | eq       | <T1>              |
      | permission      | eq       | owner             |
    And the listed cultivation log entries should be "tomato cure,tomato pruning"

  Scenario Outline: Following the pages of a range gives its work once, <order> day first
    Given the cultivation log of the user holds:
      | name    | type     | scope | date       | recordedAt               | bed   |
      | midday  | watering | bed   | 2026-12-03 | 2026-12-20T12:00:00.000Z | South |
      | evening | watering | bed   | 2026-12-03 | 2026-12-20T19:00:00.000Z | South |
    When I list the cultivation log with "filter[date][gte]=2026-12-02&filter[date][lte]=2026-12-05" <order> day first in pages of 2 until there is no next page
    Then response matches OpenAPI contract
    And the 3 pages should list exactly the cultivation log entries "<entries>"

    Examples:
      | order  | entries                                                                 |
      | newest | south treatment,tomato cure,evening,midday,tomato pruning,north feeding |
      | oldest | north feeding,tomato pruning,midday,evening,tomato cure,south treatment |

  Scenario: A cursor later than the new range gives the whole range
    Given a cursor of direction "desc" is made by hand at the entry "pepper pruning"
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-12-02&filter[date][lte]=2026-12-03&pagination[cursor]=<cursor>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And every item should match:
      | field | operator | value      |
      | date  | gte      | 2026-12-02 |
      | date  | lte      | 2026-12-03 |
    And the listed cultivation log entries should be "tomato pruning,north feeding"

  Scenario: A cursor earlier than the new range gives an empty list
    Given a cursor of direction "desc" is made by hand at the entry "north watering"
    When I send a GET user request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-12-02&filter[date][lte]=2026-12-05&pagination[cursor]=<cursor>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the list should be empty

  Scenario Outline: A filter by <what> is refused
    When I send a GET user request to "/api/v1/cultivation-log-entries?<filter>"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<key>"

    Examples:
      | what                              | filter                                                    | key               |
      | an undeclared field               | filter[recordedAt][gte]=2026-12-01                        | filter.recordedAt |
      | a bed without a UUID              | filter[bedId][eq]=nope                                    | filter.bedId.eq   |
      | a day that is not in the calendar | filter[date][gte]=2026-02-30                              | filter.date.gte   |
      | an empty day                      | filter[date][gte]=                                        | filter.date.gte   |
      | a day in another format           | filter[date][lte]=01/12/2026                              | filter.date.lte   |
      | an unknown operator               | filter[date][eq]=2026-12-01                               | filter.date.eq    |
      | a day without operator            | filter[date]=2026-12-01                                   | filter.date       |
      | an empty value without operator   | filter[date]=                                             | filter.date       |
      | days in the wrong order           | filter[date][gte]=2026-12-07&filter[date][lte]=2026-12-01 | filter.date       |
