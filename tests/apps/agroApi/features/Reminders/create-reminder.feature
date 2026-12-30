@reminders
Feature: Plan a care reminder
  As a gardener
  I want to plan a care task for one of my beds or for some of the living crops of a bed
  So that I know what to do and on which day

  Background:
    Given a bed exists

  Scenario: Plan a bed reminder and read it back
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05",
        "notes": "  Use rain water  "
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "id": "5e000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05",
        "status": "pending",
        "notes": "Use rain water",
        "version": 0
      }
      """
    And the response body should not have the fields "plantInstanceIds,resolvedAt,dismissedReason"
    And the stored reminder "5e000000-0000-4000-8000-000000000001" should hold no null
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000001"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "id": "5e000000-0000-4000-8000-000000000001",
        "scope": "bed",
        "bedId": "<bedId>",
        "status": "pending",
        "notes": "Use rain water"
      }
      """

  Scenario: Plan a reminder for a single living crop as a set of one
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000002",
        "scope": "crops",
        "bedId": "<bedId>",
        "plantInstanceIds": ["<cropId>"],
        "type": "pruning",
        "scheduledDate": "2026-12-06"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "scope": "crops",
        "bedId": "<bedId>",
        "plantInstanceIds": ["<cropId>"],
        "type": "pruning",
        "status": "pending"
      }
      """
    And the response body should not have the fields "resolvedAt,notes"
    And the stored reminder "5e000000-0000-4000-8000-000000000002" should hold no null

  Scenario: Plan a reminder due on a day already past
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000003",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "rotation",
        "scheduledDate": "2020-01-15"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract

  Scenario Outline: Plan a reminder for a <type> bed kept <environment>
    Given a bed exists with environment "<environment>" and type "<type>"
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "<id>",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract

    Examples:
      | environment | type    | id                                   |
      | indoor      | seedbed | 5e000000-0000-4000-8000-000000000004 |
      | greenhouse  | seedbed | 5e000000-0000-4000-8000-000000000005 |

  Scenario Outline: Refuse a reminder whose shape is wrong (<case>)
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      <body>
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000010"

    Examples:
      | case                       | body                                                                                                                                                                              |
      | crop scope without crop    | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "crops", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-12-05" }                                     |
      | bed scope naming a crop    | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"], "type": "watering", "scheduledDate": "2026-12-05" }          |
      | unknown type               | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "mowing", "scheduledDate": "2026-12-05" }                                           |
      | blank notes                | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-12-05", "notes": "   " }                          |
      | day that does not exist    | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-02-30" }                                         |
      | server-owned status        | { "id": "5e000000-0000-4000-8000-000000000010", "scope": "bed", "bedId": "<bedId>", "type": "watering", "scheduledDate": "2026-12-05", "status": "completed" }                   |

  Scenario: Refuse a crop that lives in another bed, naming it by its position
    Given a crop exists in the bed
    And a bed exists
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000011",
        "scope": "crops",
        "bedId": "<bedId>",
        "plantInstanceIds": ["<cropId>"],
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "plantInstanceIds.0": "must live in the reminder bed" } }
      """
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000011"

  Scenario: A bed of another gardener is not found
    Given a bed exists for another user
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000012",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000012"

  Scenario: A soft-deleted bed is not found
    Given a soft-deleted bed exists for the current user
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000013",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000013"

  Scenario: A bed that does not exist is not found
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000014",
        "scope": "bed",
        "bedId": "5e0000be-0000-4000-8000-0000000000ff",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000014"

  Scenario: A removed crop is not found
    Given a removed crop with id "5e0000c0-0000-4000-8000-000000000001" exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000015",
        "scope": "crops",
        "bedId": "<bedId>",
        "plantInstanceIds": ["5e0000c0-0000-4000-8000-000000000001"],
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "plantInstanceIds.0": "not found" } }
      """
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000015"

  Scenario: A crop of another gardener is not found
    Given a crop with id "5e0000c0-0000-4000-8000-000000000002" exists for another user
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000016",
        "scope": "crops",
        "bedId": "<bedId>",
        "plantInstanceIds": ["5e0000c0-0000-4000-8000-000000000002"],
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "plantInstanceIds.0": "not found" } }
      """
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000016"

  Scenario Outline: A crop that no longer grows cannot get a reminder (<growth>)
    Given a <growth> crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000017",
        "scope": "crops",
        "bedId": "<bedId>",
        "plantInstanceIds": ["<cropId>"],
        "type": "harvest",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "plantInstanceIds.0": "no longer grows: it is harvested or dead" } }
      """
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000017"

    Examples:
      | growth    |
      | harvested |
      | dead      |

  Scenario: A reused id is a conflict
    Given a pending watering reminder with id "5e000000-0000-4000-8000-000000000018" exists for the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000018",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "pruning",
        "scheduledDate": "2026-12-09"
      }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the stored reminder "5e000000-0000-4000-8000-000000000018" should match:
      | field         | operator | value      |
      | type          | eq       | watering   |
      | scheduledDate | eq       | 2026-12-05 |

  Scenario: Planning needs an authenticated gardener
    When I send a POST request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000019",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "watering",
        "scheduledDate": "2026-12-05"
      }
      """
    Then the response status code should be 401
    And response matches OpenAPI contract

  Scenario: Plan one reminder for every carrot of a bed and read it back
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And 14 growing crops "carrots" sown on "2026-03-10" grow in bed "North"
    When I plan a watering reminder with id "5e000000-0000-4000-8000-000000000101" on "2026-12-15" for the crops "carrots" of bed "North"
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response body should contain
      """
      {
        "id": "5e000000-0000-4000-8000-000000000101",
        "scope": "crops",
        "bedId": "<North>",
        "type": "watering",
        "scheduledDate": "2026-12-15",
        "status": "pending",
        "origin": "user",
        "version": 0
      }
      """
    And the response reminder should hold the crops "carrots" in order
    And the stored reminder "5e000000-0000-4000-8000-000000000101" should match:
      | field              | operator | value       |
      | scope              | eq       | crops       |
      | bedId              | eq       | <North>     |
      | status             | eq       | pending     |
      | origin             | eq       | user        |
      | version            | eq       | 0           |
      | metadata.createdBy | exists   |             |
      | plantInstanceId    | absent   |             |
    And the stored reminder "5e000000-0000-4000-8000-000000000101" should hold the crops "carrots" in order
    And the stored reminder "5e000000-0000-4000-8000-000000000101" should hold no null
    When I send a GET user request to "/api/v1/reminders/5e000000-0000-4000-8000-000000000101"
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response should have ETag '"0"'
    And the response reminder should hold the crops "carrots" in order

  Scenario: Plan one reminder for crops of several species, kept in the order sent
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And 2 growing crops "carrots" sown on "2026-03-10" grow in bed "North"
    And a plant with min spacing 10 exists
    And a growing crop "lettuce" sown on "2026-03-10" grows in bed "North" at 70, 70
    When I plan a watering reminder with id "5e000000-0000-4000-8000-000000000102" on "2026-12-15" for the crops "carrots.2,lettuce,carrots.1" of bed "North"
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response reminder should hold the crops "carrots.2,lettuce,carrots.1" in order

  Scenario: Plan a treatment for crops linked to an active anomaly
    Given a seeded anomaly "aphid" exists
    And a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And 2 growing crops "tomatoes" sown on "2026-03-10" grow in bed "North"
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000103",
        "scope": "crops",
        "bedId": "<North>",
        "plantInstanceIds": ["<tomatoes.1>", "<tomatoes.2>"],
        "type": "treatment",
        "scheduledDate": "2026-12-15",
        "anomalySlug": "aphid"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "scope": "crops", "type": "treatment", "anomalySlug": "aphid" }
      """
    And the response reminder should hold the crops "tomatoes" in order

  Scenario Outline: Refuse a crop set whose shape is wrong (<case>)
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      <body>
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<key>"
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000110"

    Examples:
      | case                     | key                | body                                                                                                                                                                                                         |
      | empty set                | plantInstanceIds   | { "id": "5e000000-0000-4000-8000-000000000110", "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": [], "type": "watering", "scheduledDate": "2026-12-05" }                                         |
      | repeated crop            | plantInstanceIds.1 | { "id": "5e000000-0000-4000-8000-000000000110", "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>", "<cropId>"], "type": "watering", "scheduledDate": "2026-12-05" }                   |
      | entry that is not a UUID | plantInstanceIds.1 | { "id": "5e000000-0000-4000-8000-000000000110", "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>", "nope"], "type": "watering", "scheduledDate": "2026-12-05" }                       |
      | retired single scope     | scope              | { "id": "5e000000-0000-4000-8000-000000000110", "scope": "instance", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"], "type": "watering", "scheduledDate": "2026-12-05" }                            |
      | retired single field     | plantInstanceId    | { "id": "5e000000-0000-4000-8000-000000000110", "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"], "plantInstanceId": "<cropId>", "type": "watering", "scheduledDate": "2026-12-05" } |

  Scenario: Refuse a set larger than the limit
    When I plan a watering reminder with id "5e000000-0000-4000-8000-000000000111" for 1001 unknown crops of the bed
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "plantInstanceIds"
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000111"

  Scenario: A missing bed is refused before any crop is checked
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      { "id": "5e000000-0000-4000-8000-000000000112", "scope": "crops", "bedId": "5e0000be-0000-4000-8000-0000000000fe", "plantInstanceIds": ["5e0000c0-0000-4000-8000-0000000000fe"], "type": "watering", "scheduledDate": "2026-12-05" }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "message": "Bed not found: 5e0000be-0000-4000-8000-0000000000fe" }
      """
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000112"

  Scenario: A set with crops of several faults names only the missing ones first
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And a growing crop "kept" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "elsewhere" sown on "2026-03-10" grows in bed "South" at 20, 20
    And a harvested crop "picked" sown on "2026-03-10" grows in bed "North" at 50, 50
    When I send a POST user request to "/api/v1/reminders" with body
      """
      { "id": "5e000000-0000-4000-8000-000000000113", "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<kept>", "<elsewhere>", "5e0000c0-0000-4000-8000-0000000000fd", "<picked>"], "type": "watering", "scheduledDate": "2026-12-05" }
      """
    Then the response status code should be 404
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "plantInstanceIds.2": "not found" } }
      """
    And the response errors should not include "plantInstanceIds.1"
    And the response errors should not include "plantInstanceIds.3"
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000113"

  Scenario: Without missing crops, crops in another bed are named before harvested ones
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a raised_bed bed "South" of 100 by 100 cm exists in location "Garden"
    And a growing crop "kept" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a growing crop "elsewhere" sown on "2026-03-10" grows in bed "South" at 20, 20
    And a harvested crop "picked" sown on "2026-03-10" grows in bed "North" at 50, 50
    When I send a POST user request to "/api/v1/reminders" with body
      """
      { "id": "5e000000-0000-4000-8000-000000000114", "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<kept>", "<picked>", "<elsewhere>"], "type": "watering", "scheduledDate": "2026-12-05" }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "plantInstanceIds.2": "must live in the reminder bed" } }
      """
    And the response errors should not include "plantInstanceIds.1"
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000114"

  Scenario: With every crop in the bed, each harvested or dead crop is named
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And a growing crop "kept" sown on "2026-03-10" grows in bed "North" at 20, 20
    And a harvested crop "picked" sown on "2026-03-10" grows in bed "North" at 50, 50
    And a dead crop "lost" sown on "2026-03-10" grows in bed "North" at 80, 80
    When I send a POST user request to "/api/v1/reminders" with body
      """
      { "id": "5e000000-0000-4000-8000-000000000115", "scope": "crops", "bedId": "<North>", "plantInstanceIds": ["<picked>", "<kept>", "<lost>"], "type": "watering", "scheduledDate": "2026-12-05" }
      """
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "errors": {
          "plantInstanceIds.0": "no longer grows: it is harvested or dead",
          "plantInstanceIds.2": "no longer grows: it is harvested or dead"
        }
      }
      """
    And the response errors should not include "plantInstanceIds.1"
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000115"

  Scenario Outline: Plan the <type> of <target>
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      { "id": "5e000000-0000-4000-8000-000000000121", <on>, "type": "<type>", "scheduledDate": "2026-12-20" }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      { <on>, "type": "<type>", "status": "pending" }
      """
    And the stored reminder "5e000000-0000-4000-8000-000000000121" should hold no null

    Examples:
      | type            | target            | on                                                                     |
      | weeding         | a whole bed       | "scope": "bed", "bedId": "<bedId>"                                     |
      | weeding         | one crop as a set | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |
      | mulching        | a whole bed       | "scope": "bed", "bedId": "<bedId>"                                     |
      | mulching        | one crop as a set | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |
      | staking         | a whole bed       | "scope": "bed", "bedId": "<bedId>"                                     |
      | staking         | one crop as a set | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |
      | soilPreparation | a whole bed       | "scope": "bed", "bedId": "<bedId>"                                     |
      | soilPreparation | one crop as a set | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |
      | thinning        | a whole bed       | "scope": "bed", "bedId": "<bedId>"                                     |
      | thinning        | one crop as a set | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |

  Scenario: Plan a thinning for several crops
    Given a family exists
    And a plant with min spacing 10 exists
    And a location named "Garden" exists
    And a raised_bed bed "North" of 100 by 100 cm exists in location "Garden"
    And 2 growing crops "carrots" sown on "2026-03-10" grow in bed "North"
    When I plan a thinning reminder with id "5e000000-0000-4000-8000-000000000125" on "2026-12-20" for the crops "carrots" of bed "North"
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response reminder should hold the crops "carrots" in order

  Scenario: Plan a sowing for a bed without crops
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000122",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "sowing",
        "scheduledDate": "2026-12-20"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "sowing",
        "status": "pending"
      }
      """
    And the stored reminder "5e000000-0000-4000-8000-000000000122" should hold no null

  Scenario: Plan a sowing for a bed with crops
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000123",
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "sowing",
        "scheduledDate": "2026-12-20"
      }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response body should contain
      """
      {
        "scope": "bed",
        "bedId": "<bedId>",
        "type": "sowing",
        "status": "pending"
      }
      """
    And the stored reminder "5e000000-0000-4000-8000-000000000123" should hold no null

  Scenario: Refuse planning a sowing for crops
    Given a crop exists in the bed
    When I send a POST user request to "/api/v1/reminders" with body
      """
      {
        "id": "5e000000-0000-4000-8000-000000000124",
        "scope": "crops",
        "bedId": "<bedId>",
        "plantInstanceIds": ["<cropId>"],
        "type": "sowing",
        "scheduledDate": "2026-12-20"
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "errors": { "scope": "does not fit: a sowing needs the scope bed" } }
      """
    And no reminder should be stored with id "5e000000-0000-4000-8000-000000000124"

