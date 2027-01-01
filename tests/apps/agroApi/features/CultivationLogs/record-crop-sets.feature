@cultivation-log
Feature: Write down once the work done on some crops of a bed
  As a gardener
  I want one entry to say which crops of a bed I worked on
  So that I do not write the same work once per crop

  Background:
    Given a family exists
    And the following named plants exist:
      | key    | name   |
      | tomato | Tomato |
      | basil  | Basil  |
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And today is "2026-12-19"
    And a growing crop "c1" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c2" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "b1" of the plant "basil" sown on "2026-03-10" grows in bed "North"
    And a growing crop "s1" of the plant "tomato" sown on "2026-03-10" grows in bed "South"

  Scenario Outline: Record the <type> of two tomatoes of a mixed bed
    Given a seeded anomaly "aphid" exists
    When I log this work:
      | name  | type   | bed   | crops  | anomaly   | date       |
      | entry | <type> | North | c2, c1 | <anomaly> | 2026-12-19 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"1797681600000"'
    And the response body should contain
      """
      {
        "id": "<entry>",
        "scope": "crops",
        "bedId": "<North>",
        "bedName": "North",
        "locationName": "Garden",
        "plantInstanceIds": ["<c2>", "<c1>"],
        "cropsSnapshot": [
          { "plantInstanceId": "<c2>", "plantId": "<tomato>" },
          { "plantInstanceId": "<c1>", "plantId": "<tomato>" }
        ],
        "type": "<type>",
        "date": "2026-12-19",
        "recordedAt": "2026-12-19T12:00:00.000Z"
      }
      """
    And the response body should not have the fields "plantInstanceId,plantId"
    And the stored cultivation log entry "<entry>" should be the one in the response
    And exactly 1 outbox records should be staged

    Examples:
      | type          | anomaly |
      | watering      |         |
      | fertilization |         |
      | pruning       |         |
      | harvest       |         |
      | treatment     | aphid   |
      | recovery      | aphid   |

  Scenario: One watering reaches crops of two species
    When I log this work:
      | name  | type     | bed   | crops  | date       |
      | entry | watering | North | b1, c1 | 2026-12-19 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "plantInstanceIds": ["<b1>", "<c1>"],
        "cropsSnapshot": [
          { "plantInstanceId": "<b1>", "plantId": "<basil>" },
          { "plantInstanceId": "<c1>", "plantId": "<tomato>" }
        ]
      }
      """
    And the stored cultivation log entry "<entry>" should be the one in the response

  Scenario: Work of three days ago names a crop removed yesterday
    Given the crop "c2" was harvested on "2026-12-18"
    When I log this work:
      | name  | type      | bed   | crops  | date       |
      | entry | treatment | North | c1, c2 | 2026-12-16 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the stored cultivation log entry "<entry>" should be the one in the response

  Scenario: Work done in a bed deleted since keeps the name of the bed
    Given bed "North" is soft-deleted
    When I log this work:
      | name  | type     | bed   | crops  | date       |
      | entry | watering | North | c1, c2 | 2026-12-16 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body matches "North" for field "bedName"
    And the stored cultivation log entry "<entry>" should be the one in the response

  Scenario: One harvest gives one weight for five crops, and one of them can have its own
    Given a growing crop "c3" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c4" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    And a growing crop "c5" of the plant "tomato" sown on "2026-03-10" grows in bed "North"
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000011",
        "scope": "crops",
        "bedId": "<North>",
        "plantInstanceIds": ["<c1>", "<c2>", "<c3>", "<c4>", "<c5>"],
        "type": "harvest",
        "date": "2026-12-19",
        "details": { "yieldGrams": 2400 }
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body matches "2400" for field "details.yieldGrams"
    And the stored cultivation log entry "7c000000-0000-4000-8000-000000000011" should be the one in the response
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000012",
        "scope": "instance",
        "plantInstanceId": "<c1>",
        "type": "harvest",
        "date": "2026-12-19",
        "details": { "yieldGrams": 700 }
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body matches "700" for field "details.yieldGrams"

  Scenario Outline: Work on a whole bed still accepts the species: <type> of <plant>
    When I log this work:
      | name  | type   | bed   | plant   | date       |
      | entry | <type> | North | <plant> | 2026-12-19 |
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body matches "bed" for field "scope"
    And the response body matches "<<plant>>" for field "plantId"
    And the response body should not have the fields "plantInstanceIds"

    Examples:
      | type    | plant  |
      | harvest | tomato |
      | pruning | basil  |

  Scenario Outline: <refusal> is refused and says where
    Given a crop with id "7c000000-0000-4000-8000-0000000000f9" exists for another user
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      {
        "id": "7c000000-0000-4000-8000-000000000013",
        "type": "<type>",
        "date": "2026-12-19",
        <fields>
      }
      """
    Then the response status code should be <status>
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "<keys>"
    And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000013"
    And no outbox records should be staged

    Examples: Faults of the request
      | refusal                                 | status | type       | keys                                   | fields |
      | An id that is not a UUID                | 400    | watering   | plantInstanceIds.1                     | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<c1>", "nope"] |
      | A set with the scope of a bed           | 400    | watering   | plantInstanceIds                       | "scope": "bed", "bedId": "<North>", "plantInstanceIds": ["<c1>"] |
      | A set with the scope of one crop        | 400    | watering   | plantInstanceIds                       | "scope": "instance", "plantInstanceId": "<c1>", "plantInstanceIds": ["<c1>"] |
      | A single crop with the scope of a set   | 400    | watering   | plantInstanceId                        | "scope": "crops", "bedId": "<North>", "plantInstanceId": "<c1>", "plantInstanceIds": ["<c1>"] |
      | A set without its bed                   | 400    | watering   | bedId                                  | "scope": "crops", "plantInstanceIds": ["<c1>"] |
      | A set that names no crops               | 400    | watering   | plantInstanceIds                       | "scope": "crops", "bedId": "<North>" |
      | An empty set                            | 400    | watering   | plantInstanceIds                       | "scope": "crops", "bedId": "<North>", "plantInstanceIds": [] |
      | An empty set without its bed            | 400    | watering   | bedId                                  | "scope": "crops", "plantInstanceIds": [] |
      | A set that repeats two crops            | 400    | watering   | plantInstanceIds.1, plantInstanceIds.3 | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<c1>", "<c1>", "<c2>", "<c2>"] |
      | The transplant of several crops         | 400    | transplant | scope                                  | "scope": "crops", "bedId": "<South>", "plantInstanceIds": ["<c1>", "<c2>"], "details": { "fromBedId": "<North>", "toBedId": "<South>" } |
      | The transplant of a set of one crop     | 400    | transplant | scope                                  | "scope": "crops", "bedId": "<South>", "plantInstanceIds": ["<c1>"], "details": { "fromBedId": "<North>", "toBedId": "<South>" } |
      | A set that names a species              | 400    | harvest    | plantId                                | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<c1>"], "plantId": "<tomato>" |

    Examples: Faults of the crops
      | refusal                                 | status | type       | keys                                   | fields |
      | A set with two crops that do not exist  | 404    | watering   | plantInstanceIds.0, plantInstanceIds.2 | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["7c000000-0000-4000-8000-0000000000f1", "<c1>", "7c000000-0000-4000-8000-0000000000f2"] |
      | A set with a crop of another gardener   | 404    | watering   | plantInstanceIds.1                     | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<c1>", "7c000000-0000-4000-8000-0000000000f9"] |
      | A set with a crop of another bed        | 400    | watering   | plantInstanceIds.1                     | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<c1>", "<s1>"] |
      | A set in a bed that does not exist      | 400    | watering   | plantInstanceIds.0, plantInstanceIds.1 | "scope": "crops", "bedId": "7c000000-0000-4000-8000-0000000000f3", "plantInstanceIds": ["<c1>", "<c2>"] |
      | The harvest of two species              | 400    | harvest    | plantInstanceIds                       | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<c1>", "<b1>"] |
      | The harvest of two species in two beds  | 400    | harvest    | plantInstanceIds.2                     | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<c1>", "<b1>", "<s1>"] |
      | A closed crop next to a misplaced one   | 404    | watering   | plantInstanceIds.1                     | "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<s1>", "7c000000-0000-4000-8000-0000000000f9"] |

  Scenario: A set over the limit of crops is refused
    When I log a watering of 1001 unknown crops of the bed "North"
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should have exactly the keys "plantInstanceIds"
    And no outbox records should be staged

  Scenario: A refused set changes neither the log nor the reminders of its crops
    Given the cultivation log of the user holds:
      | name    | type     | scope |
      | earlier | watering | bed   |
    And a pending watering reminder with id "5e000000-0000-4000-8000-000000007001" due on "2026-12-19" exists for the crops "c1"
    When I log this work:
      | type     | bed   | crops  | date       |
      | watering | North | c1, s1 | 2026-12-19 |
    Then the response status code should be 400
    And response matches OpenAPI contract
    When the reminders consumer processes staged events
    Then the cultivation log should be unchanged since it was seeded
    And the stored reminder "5e000000-0000-4000-8000-000000007001" should be unchanged since it was seeded
