@cultivation-log
Feature: Read the history of the garden
  As a gardener
  I want to read my log from the newest work back to the oldest
  So that I know what I did and when

  Scenario: The log comes newest day first and holds only my entries
    Given the cultivation log of another user holds:
      | name    | date       |
      | foreign | 2026-12-03 |
    And the cultivation log of the user holds:
      | name   | type    | scope    | date       |
      | middle | pruning | instance | 2026-12-02 |
      | newest | harvest | bed      | 2026-12-04 |
      | oldest | pruning | bed      | 2026-12-01 |
    When I send a GET user request to "/api/v1/cultivation-log-entries"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should not have an ETag
    And the listed cultivation log entries should be "newest,middle,oldest"
    And the page of the log should hold exactly the pagination fields "limit"
    And the response body matches "25" for field "pagination.limit"

  Scenario: Work of one day comes in the order it was recorded, and then by id
    Given the cultivation log of the user holds:
      | name   | id                                   | date       | recordedAt               |
      | low    | 7c000000-0000-4000-8000-00000000000a | 2026-12-10 | 2026-12-11T08:00:00.000Z |
      | high   | 7c000000-0000-4000-8000-00000000000b | 2026-12-10 | 2026-12-11T08:00:00.000Z |
      | latest | 7c000000-0000-4000-8000-000000000001 | 2026-12-10 | 2026-12-11T09:00:00.000Z |
    When I send a GET user request to "/api/v1/cultivation-log-entries"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed cultivation log entries should be "latest,high,low"

  Scenario: Work written down late stands on the day it was done
    Given the cultivation log of the user holds:
      | name      | date       | recordedAt               |
      | yesterday | 2026-12-18 | 2026-12-18T20:00:00.000Z |
      | late      | 2026-12-11 | 2026-12-19T09:00:00.000Z |
      | last week | 2026-12-10 | 2026-12-10T20:00:00.000Z |
    When I send a GET user request to "/api/v1/cultivation-log-entries"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed cultivation log entries should be "yesterday,late,last week"

  Scenario: The log can come oldest day first
    Given the cultivation log of the user holds:
      | name   | date       |
      | middle | 2026-12-02 |
      | newest | 2026-12-04 |
      | oldest | 2026-12-01 |
    When I send a GET user request to "/api/v1/cultivation-log-entries?sort[date]=asc"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed cultivation log entries should be "oldest,middle,newest"

  Scenario Outline: Following the next page to the end gives every entry once, <order> day first
    Given the cultivation log of the user holds 30 entries over 7 days
    When I list the cultivation log <order> day first in pages of 10 until there is no next page
    Then response matches OpenAPI contract
    And the 3 pages should list each seeded cultivation log entry exactly once, <order> day first

    Examples:
      | order  |
      | newest |
      | oldest |

  Scenario: The entry for a set of crops comes once, with all its crops
    Given the cultivation log of the user holds:
      | name    | type     | scope    | date       | bed   | crop | crops      |
      | bed     | watering | bed      | 2026-12-01 | North |      |            |
      | set     | harvest  | crops    | 2026-12-02 | North |      | T2, T1, T3 |
      | crop    | pruning  | instance | 2026-12-03 | North | T1   |            |
      | one set | watering | crops    | 2026-12-04 | North |      | T3         |
    When I send a GET user request to "/api/v1/cultivation-log-entries"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed cultivation log entries should be "one set,crop,set,bed"
    And the response body should contain
      """
      {
        "data": [
          { "scope": "crops", "plantInstanceIds": ["<T3>"], "permission": "owner" },
          { "scope": "instance", "plantInstanceId": "<T1>" },
          {
            "scope": "crops",
            "bedId": "<North>",
            "plantInstanceIds": ["<T2>", "<T1>", "<T3>"],
            "cropsSnapshot": [
              { "plantInstanceId": "<T2>" },
              { "plantInstanceId": "<T1>" },
              { "plantInstanceId": "<T3>" }
            ]
          },
          { "scope": "bed" }
        ]
      }
      """

  Scenario Outline: Following the pages gives sets, single crops and beds once, <order> day first
    Given the cultivation log of the user holds:
      | name   | type     | scope    | date       | recordedAt               | bed   | crop | crops  |
      | first  | watering | crops    | 2026-12-01 | 2026-12-20T08:00:00.000Z | North |      | T1, T2 |
      | second | watering | bed      | 2026-12-02 | 2026-12-20T08:00:00.000Z | North |      |        |
      | third  | pruning  | crops    | 2026-12-02 | 2026-12-20T09:00:00.000Z | North |      | T1, T2 |
      | fourth | pruning  | instance | 2026-12-02 | 2026-12-20T10:00:00.000Z | North | T1   |        |
      | fifth  | harvest  | crops    | 2026-12-03 | 2026-12-20T08:00:00.000Z | North |      | T2     |
    When I list the cultivation log <order> day first in pages of 2 until there is no next page
    Then response matches OpenAPI contract
    And the 3 pages should list exactly the cultivation log entries "<entries>"

    Examples:
      | order  | entries                         |
      | newest | fifth,fourth,third,second,first |
      | oldest | first,second,third,fourth,fifth |

  Scenario: A page that others follow gives the cursor of the next one and no totals
    Given the cultivation log of the user holds 3 entries over 3 days
    When I send a GET user request to "/api/v1/cultivation-log-entries?pagination[limit]=2"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the page of the log should hold exactly the pagination fields "limit,nextCursor"
    And the response body matches "2" for field "pagination.limit"

  Scenario: An empty log
    When I send a GET user request to "/api/v1/cultivation-log-entries"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the list should be empty
    And the page of the log should hold exactly the pagination fields "limit"

  Scenario Outline: <refusal> is refused
    When I send a GET user request to "/api/v1/cultivation-log-entries?<query>"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<key>"

    Examples:
      | refusal                   | query                           | key               |
      | A page over the limit     | pagination[limit]=101           | pagination.limit  |
      | A page number             | pagination[page]=2              | pagination.page   |
      | A cursor that is not one  | pagination[cursor]=not-a-cursor | pagination.cursor |
      | A sort by another field   | sort[recordedAt]=asc            | sort.recordedAt   |

  Scenario: A cursor does not serve the other direction
    Given the cultivation log of the user holds:
      | name  | date       |
      | entry | 2026-12-02 |
    And a cursor of direction "desc" is made by hand at the entry "entry"
    When I send a GET user request to "/api/v1/cultivation-log-entries?sort[date]=asc&pagination[cursor]=<cursor>"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "pagination.cursor"

  Scenario: A cursor made by hand at the entry of another gardener gives only my entries
    Given the cultivation log of the user holds:
      | name   | date       |
      | before | 2026-12-01 |
      | after  | 2026-12-03 |
    And the cultivation log of another user holds:
      | name          | date       |
      | foreign       | 2026-12-02 |
      | older foreign | 2026-12-01 |
    And a cursor of direction "desc" is made by hand at the entry "foreign"
    When I send a GET user request to "/api/v1/cultivation-log-entries?pagination[cursor]=<cursor>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the listed cultivation log entries should be "before"

  Scenario Outline: Read the <type> of a <scope> by its id
    Given the cultivation log of the user holds:
      | name  | type   | scope   | recordedAt               |
      | entry | <type> | <scope> | 2026-12-11T08:00:00.123Z |
    When I send a GET user request to "/api/v1/cultivation-log-entries/<entry>"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"1796976000123"'
    And the stored cultivation log entry "<entry>" should be the one in the response

    Examples:
      | type          | scope    |
      | watering      | bed      |
      | fertilization | bed      |
      | pruning       | bed      |
      | harvest       | bed      |
      | treatment     | instance |
      | transplant    | instance |
      | recovery      | instance |
      | harvest       | crops    |
      | treatment     | crops    |

  Scenario: An entry already read is not sent again
    Given the cultivation log of the user holds:
      | name  | recordedAt               |
      | entry | 2026-12-11T08:00:00.123Z |
    And I use If-None-Match '"1796976000123"'
    When I send a GET user request to "/api/v1/cultivation-log-entries/<entry>"
    Then the response status code should be 304
    And the response body should be empty
    And response matches OpenAPI contract

  Scenario: The entry of another gardener is not found
    Given the cultivation log of another user holds:
      | name    |
      | foreign |
    When I send a GET user request to "/api/v1/cultivation-log-entries/<foreign>"
    Then the response status code should be 404
    And response matches OpenAPI contract

  Scenario Outline: Nobody reads <what> without signing in
    When I send a GET request to "/api/v1/cultivation-log-entries<item>"
    Then the response status code should be 401
    And response matches OpenAPI contract

    Examples:
      | what     | item                                  |
      | the log  |                                       |
      | an entry | /7c000000-0000-4000-8000-000000000001 |
