@cultivation-log
Feature: Write down weeding, mulching, staking and soil preparation
  As a gardener
  I want to record that I weeded, mulched, staked or prepared the soil
  So that my log tells all the work of the season, not only the watering and the harvests

  Background:
    Given today is "2026-12-19"

  Scenario Outline: Record the <type> of <target>
    Given a bed exists
    And a crop sown on "2026-03-01" exists in the bed at 50, 50
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      { "id": "7c000000-0000-4000-8000-000000000301", <on>, "type": "<type>", "date": "2026-12-18" }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"1797681600000"'
    And the response body matches "<type>" for field "type"
    And the response body matches "<bedId>" for field "bedId"
    And the response body should not have the fields "details,notes,plantId"
    And the stored cultivation log entry "7c000000-0000-4000-8000-000000000301" should be the one in the response

    Examples:
      | type            | target         | on                                                                     |
      | weeding         | a whole bed    | "scope": "bed", "bedId": "<bedId>"                                     |
      | weeding         | one crop       | "scope": "instance", "plantInstanceId": "<cropId>"                     |
      | weeding         | a set of crops | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |
      | mulching        | a whole bed    | "scope": "bed", "bedId": "<bedId>"                                     |
      | mulching        | one crop       | "scope": "instance", "plantInstanceId": "<cropId>"                     |
      | mulching        | a set of crops | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |
      | staking         | a whole bed    | "scope": "bed", "bedId": "<bedId>"                                     |
      | staking         | one crop       | "scope": "instance", "plantInstanceId": "<cropId>"                     |
      | staking         | a set of crops | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |
      | soilPreparation | a whole bed    | "scope": "bed", "bedId": "<bedId>"                                     |
      | soilPreparation | one crop       | "scope": "instance", "plantInstanceId": "<cropId>"                     |
      | soilPreparation | a set of crops | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] |

  Scenario Outline: The <type> of a bed keeps its <key>
    Given a bed exists
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      { "id": "7c000000-0000-4000-8000-000000000301", "scope": "bed", "bedId": "<bedId>", "type": "<type>", "date": "2026-12-19", "details": { "<key>": "<value>" } }
      """
    Then the response status code should be 201
    And response matches OpenAPI contract
    And the response should have ETag '"1797681600000"'
    And the response body should contain
      """
      { "type": "<type>", "details": { "<key>": "<value>" } }
      """
    And the stored cultivation log entry "7c000000-0000-4000-8000-000000000301" should be the one in the response

    Examples:
      | type            | key      | value     |
      | mulching        | material | straw     |
      | soilPreparation | method   | loosening |

  Scenario Outline: <refusal> is refused and nothing is stored
    Given a bed exists
    And a crop sown on "2026-03-01" exists in the bed at 50, 50
    When I send a POST user request to "/api/v1/cultivation-log-entries" with body
      """
      { "id": "7c000000-0000-4000-8000-000000000301", <on>, "type": "<type>", "date": "<date>"<fields> }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the response errors should include "<key>"
    And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000301"

    Examples:
      | refusal                                   | type            | on                                                                     | date       | fields                                                         | key              |
      | A mulching with empty details             | mulching        | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-19 | , "details": {}                                                | details          |
      | A soil preparation with empty details     | soilPreparation | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-19 | , "details": {}                                                | details          |
      | A material out of the list                | mulching        | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-19 | , "details": { "material": "gravel" }                          | details.material |
      | A method out of the list                  | soilPreparation | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-19 | , "details": { "method": "sweeping" }                          | details.method   |
      | A weeding with details                    | weeding         | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-19 | , "details": { "material": "straw" }                           | details          |
      | A staking with details                    | staking         | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-19 | , "details": { "material": "cane" }                            | details          |
      | A bed weeding that names a plant          | weeding         | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-19 | , "plantId": "<cropId>"                                        | plantId          |
      | A crop staking that names a plant         | staking         | "scope": "instance", "plantInstanceId": "<cropId>"                     | 2026-12-19 | , "plantId": "<cropId>"                                        | plantId          |
      | A set mulching that names a plant         | mulching        | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] | 2026-12-19 | , "plantId": "<cropId>"                                        | plantId          |
      | A weeding of a day not started            | weeding         | "scope": "bed", "bedId": "<bedId>"                                     | 2026-12-21 |                                                                | date             |
      | A sowing, which only the API writes       | sowing          | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] | 2026-12-19 |                                                                | type             |
      | A thinning, which only the API writes     | thinning        | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] | 2026-12-19 |                                                                | type             |
      | A pricking out, which only the API writes | prickingOut     | "scope": "crops", "bedId": "<bedId>", "plantInstanceIds": ["<cropId>"] | 2026-12-19 | , "details": { "fromBedId": "<bedId>", "toBedId": "<cropId>" } | type             |
