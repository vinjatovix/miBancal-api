@anomalies @weatherRisks
Feature: Maintainers record the risk season and the infection criteria of a disease or a pest
  In order to tell a grower when a disease or a pest is in season and when an infection period comes
  As a catalog maintainer
  I want to record, revise and remove the risk season and the infection criteria of disease and pest sheets

  Scenario: A disease is created with a season and criteria and every read returns them
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "0b6f3a1e-7c2d-4e5f-9a8b-1c2d3e4f5a6b",
        "slug": "mildiu-de-prueba",
        "name": "Mildiu de prueba",
        "category": "disease",
        "riskSeason": {
          "months": [9, 5, 6, 7, 8],
          "meanTemperature": { "min": 10, "max": 30 },
          "approximate": true,
          "sources": ["  Estación Fitopatolóxica do Areeiro, 2023  "]
        },
        "infectionCriteria": {
          "minimumTemperature": 10,
          "humidHours": 6,
          "consecutiveDays": 2,
          "sources": ["Hutton criteria, AHDB, 2017"]
        }
      }
      """
    Then the response status code should be 201
    And the response risk season should be
      """
      {
        "months": [5, 6, 7, 8, 9],
        "meanTemperature": { "min": 10, "max": 30 },
        "approximate": true,
        "sources": ["Estación Fitopatolóxica do Areeiro, 2023"]
      }
      """
    And the response infection criteria should be
      """
      {
        "minimumTemperature": 10,
        "humidHours": 6,
        "consecutiveDays": 2,
        "sources": ["Hutton criteria, AHDB, 2017"]
      }
      """
    And response matches OpenAPI contract

  Scenario: A season is added to a pest that had none and read back
    Given a seeded anomaly "arana-roja" in category "pest" without a weather risk
    And the anomaly was last updated by another user
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": { "months": [6, 7, 8], "meanTemperature": { "min": 20, "max": 35 } } }
      """
    Then the response status code should be 200
    And the response body matches "1" for field "version"
    And the response audit data should show the admin as last editor
    And the stored anomaly "arana-roja" should hold the risk season
      """
      { "months": [6, 7, 8], "meanTemperature": { "min": 20, "max": 35 } }
      """
    And response matches OpenAPI contract

  Scenario: Reading one sheet returns both blocks as stored
    Given a seeded disease "mildiu" with a weather risk
    When I send a GET request to "/api/v1/anomalies/mildiu"
    Then the response status code should be 200
    And the response risk season should be
      """
      {
        "months": [5, 6, 7, 8, 9],
        "meanTemperature": { "min": 12, "max": 30 },
        "sources": ["MAPA, Guía de Gestión Integrada de Plagas: Hortícolas, 2015"]
      }
      """
    And the response infection criteria should be
      """
      {
        "minimumTemperature": 10,
        "humidHours": 6,
        "consecutiveDays": 2,
        "sources": ["Hutton criteria, AHDB, Blight forecasting, 2017"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Listing the sheets returns their season
    Given a seeded pest "arana-roja" with a weather risk
    When I send a GET request to "/api/v1/anomalies"
    Then the response status code should be 200
    And every item should match:
      | field                          | operator | value |
      | riskSeason.meanTemperature.min | eq       | 12    |
    And response matches OpenAPI contract

  Scenario: Both blocks can be selected among the requested fields
    Given a seeded disease "mildiu" with a weather risk
    When I send a GET request to "/api/v1/anomalies" with query string "fields[anomalies]=slug,riskSeason,infectionCriteria"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,slug,riskSeason,infectionCriteria"
    And response matches OpenAPI contract

  Scenario: Sending only new months keeps the rest of the season
    Given a seeded pest "arana-roja" with the weather risk
      """
      {
        "riskSeason": {
          "months": [6, 7, 8],
          "meanTemperature": { "min": 20, "max": 35 },
          "approximate": true,
          "sources": ["RAIF Andalucía, 2022"]
        }
      }
      """
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": { "months": [9, 5] } }
      """
    Then the response status code should be 200
    And the response risk season should be
      """
      {
        "months": [5, 9],
        "meanTemperature": { "min": 20, "max": 35 },
        "approximate": true,
        "sources": ["RAIF Andalucía, 2022"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Null removes both blocks and leaves nothing stored
    Given a seeded disease "mildiu" with a weather risk
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": null, "infectionCriteria": null }
      """
    Then the response status code should be 200
    And the response body should not have the fields "riskSeason,infectionCriteria"
    And the stored anomaly "mildiu" has no "riskSeason" field
    And the stored anomaly "mildiu" has no "infectionCriteria" field
    And response matches OpenAPI contract

  Scenario: A false approximate mark and an empty source list are stored as absent
    Given a seeded pest "arana-roja" with a weather risk
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": { "approximate": false, "sources": [] } }
      """
    Then the response status code should be 200
    And the stored anomaly "arana-roja" should hold the risk season
      """
      { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 12, "max": 30 } }
      """
    And response matches OpenAPI contract

  Scenario: The Hutton criteria are added to a disease with a season
    Given a seeded disease "mildiu" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } } }
      """
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 } }
      """
    Then the response status code should be 200
    And the stored anomaly "mildiu" should hold the infection criteria
      """
      { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 }
      """
    And response matches OpenAPI contract

  # Category rules and the season the criteria need

  Scenario: Criteria sent to a pest are refused
    Given a seeded pest "arana-roja" with a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 } }
      """
    Then the response status code should be 400
    And the response errors should include "infectionCriteria"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: Criteria sent to a disease without a season are refused
    Given a seeded anomaly "mildiu" in category "disease" without a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "consecutiveDays": 2 } }
      """
    Then the response status code should be 400
    And the response errors should include "infectionCriteria"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: A season sent to a disorder is refused
    Given a seeded anomaly "clorosis" in category "disorder" without a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": { "months": [5], "meanTemperature": { "min": 10, "max": 20 } } }
      """
    Then the response status code should be 400
    And the response errors should include "riskSeason"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: Removing the season while criteria remain is refused at the season
    Given a seeded disease "mildiu" with a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": null }
      """
    Then the response status code should be 400
    And the response errors should include "riskSeason"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: A disease with criteria cannot become a pest while keeping them
    Given a seeded disease "mildiu" with a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "category": "pest" }
      """
    Then the response status code should be 400
    And the response errors should include "category"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: A disease becomes a pest when the same request removes the criteria
    Given a seeded disease "mildiu" with a weather risk
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "category": "pest", "infectionCriteria": null }
      """
    Then the response status code should be 200
    And the response body matches "pest" for field "category"
    And the response body should not have the fields "infectionCriteria"
    And response matches OpenAPI contract

  Scenario: The former favourable conditions are refused as an unknown field
    Given a seeded disease "mildiu" with a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "favourableConditions": { "temperature": { "min": 10, "max": 20 }, "consecutiveDays": 2 } }
      """
    Then the response status code should be 400
    And the response errors should include "favourableConditions"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  # Every invalid variant names its field

  Scenario Outline: An invalid season is refused naming the offending field
    Given a seeded anomaly "arana-roja" in category "pest" without a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": { "months": <months>, "meanTemperature": <band> } }
      """
    Then the response status code should be 400
    And the response errors should include "<field>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | months    | band                     | field                          |
      | []        | { "min": 10, "max": 20 } | riskSeason.months              |
      | [5, 13]   | { "min": 10, "max": 20 } | riskSeason.months.1            |
      | [5, 6, 5] | { "min": 10, "max": 20 } | riskSeason.months.2            |
      | [5]       | { "min": -6, "max": 20 } | riskSeason.meanTemperature.min |
      | [5]       | { "min": 10, "max": 51 } | riskSeason.meanTemperature.max |
      | [5]       | { "min": 20, "max": 20 } | riskSeason.meanTemperature.max |
      | [5]       | {}                       | riskSeason.meanTemperature     |
      | [5]       | { "min": 12, "max": null } | riskSeason.meanTemperature.max |
      | [5]       | { "min": 60 }            | riskSeason.meanTemperature.min |

  Scenario Outline: An invalid criteria band is refused naming the offending field
    Given a seeded disease "mildiu" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } } }
      """
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "meanTemperature": <band>, "humidHours": 6, "consecutiveDays": 2 } }
      """
    Then the response status code should be 400
    And the response errors should include "<field>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | band                       | field                                 |
      | {}                         | infectionCriteria.meanTemperature     |
      | { "max": null, "min": 12 } | infectionCriteria.meanTemperature.max |

  Scenario Outline: Invalid criteria are refused naming the offending field
    Given a seeded disease "mildiu" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } } }
      """
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "infectionCriteria": {
          "minimumTemperature": <minimum>,
          "humidHours": <hours>,
          "minimumPrecipitation": <rain>,
          "consecutiveDays": <days>
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "<field>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | minimum | hours | rain  | days | field                                  |
      | 51      | 6     | 2     | 2    | infectionCriteria.minimumTemperature   |
      | 10      | 6     | 0     | 2    | infectionCriteria.minimumPrecipitation |
      | 10      | 6     | 100.5 | 2    | infectionCriteria.minimumPrecipitation |
      | 10      | 0     | 2     | 2    | infectionCriteria.humidHours           |
      | 10      | 25    | 2     | 2    | infectionCriteria.humidHours           |
      | 10      | 6     | 2     | 4    | infectionCriteria.consecutiveDays      |
      | 10      | 6     | 2     | 1.5  | infectionCriteria.consecutiveDays      |

  Scenario: Criteria without a temperature requirement are refused at the block
    Given a seeded disease "mildiu" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } } }
      """
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "humidHours": 6, "consecutiveDays": 2 } }
      """
    Then the response status code should be 400
    And the response errors should include "infectionCriteria"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  # Rules on rain alone

  Scenario: A rule on rain alone is added to a disease with a season and returned without humid hours
    Given a seeded disease "mildiu" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } } }
      """
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "minimumTemperature": 10, "minimumPrecipitation": 10, "consecutiveDays": 1 } }
      """
    Then the response status code should be 200
    And the response infection criteria should be
      """
      { "minimumTemperature": 10, "minimumPrecipitation": 10, "consecutiveDays": 1 }
      """
    And the stored anomaly "mildiu" should hold the infection criteria
      """
      { "minimumTemperature": 10, "minimumPrecipitation": 10, "consecutiveDays": 1 }
      """
    And response matches OpenAPI contract

  Scenario: Reading one sheet returns a rule on rain alone as stored
    Given a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "meanTemperature": { "min": 10 }, "minimumPrecipitation": 10, "consecutiveDays": 1 }
      }
      """
    When I send a GET request to "/api/v1/anomalies/mildiu"
    Then the response status code should be 200
    And the response infection criteria should be
      """
      { "meanTemperature": { "min": 10 }, "minimumPrecipitation": 10, "consecutiveDays": 1 }
      """
    And response matches OpenAPI contract

  Scenario: A rule on rain alone can be selected among the requested fields
    Given a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "minimumPrecipitation": 10, "consecutiveDays": 1 }
      }
      """
    When I send a GET request to "/api/v1/anomalies" with query string "fields[anomalies]=riskSeason,infectionCriteria"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,riskSeason,infectionCriteria"
    And every item should match:
      | field                                  | operator | value |
      | infectionCriteria.minimumPrecipitation | eq       | 10    |
    And response matches OpenAPI contract

  Scenario: Criteria with neither humid hours nor a minimum precipitation are refused at the block
    Given a seeded disease "mildiu" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } } }
      """
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "minimumTemperature": 10, "consecutiveDays": 2 } }
      """
    Then the response status code should be 400
    And the response errors should include "infectionCriteria"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: Null removes the humid hours of criteria that keep the rain
    Given a seeded disease "mildiu" with the weather risk
      """
      {
        "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 30 } },
        "infectionCriteria": { "minimumTemperature": 10, "humidHours": 6, "minimumPrecipitation": 2, "consecutiveDays": 2 }
      }
      """
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "humidHours": null } }
      """
    Then the response status code should be 200
    And the response infection criteria should be
      """
      { "minimumTemperature": 10, "minimumPrecipitation": 2, "consecutiveDays": 2 }
      """
    And the stored anomaly "mildiu" should hold the infection criteria
      """
      { "minimumTemperature": 10, "minimumPrecipitation": 2, "consecutiveDays": 2 }
      """
    And response matches OpenAPI contract

  Scenario: Removing the humid hours is refused when they are the only moisture requirement
    Given a seeded disease "mildiu" with a weather risk
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "humidHours": null } }
      """
    Then the response status code should be 400
    And the response errors should include "infectionCriteria"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: The humid hours are swapped for a minimum precipitation in one request
    Given a seeded disease "mildiu" with a weather risk
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "infectionCriteria": { "humidHours": null, "minimumPrecipitation": 10 } }
      """
    Then the response status code should be 200
    And the response infection criteria should be
      """
      {
        "minimumTemperature": 10,
        "minimumPrecipitation": 10,
        "consecutiveDays": 2,
        "sources": ["Hutton criteria, AHDB, Blight forecasting, 2017"]
      }
      """
    And response matches OpenAPI contract

  # Bands with one bound

  Scenario: A season with a minimum only is stored and returned without a maximum
    Given a seeded anomaly "septoriosis" in category "disease" without a weather risk
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": { "months": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "meanTemperature": { "min": 12.8 } } }
      """
    Then the response status code should be 200
    And the response risk season should be
      """
      { "months": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "meanTemperature": { "min": 12.8 } }
      """
    And the stored anomaly "septoriosis" should hold the risk season
      """
      { "months": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], "meanTemperature": { "min": 12.8 } }
      """
    And response matches OpenAPI contract

  Scenario: Reading the sheets returns a season with a minimum only as stored
    Given a seeded pest "arana-roja" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 12.8 } } }
      """
    When I send a GET request to "/api/v1/anomalies" with query string "fields[anomalies]=riskSeason"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,riskSeason"
    And every item should match:
      | field                          | operator | value |
      | riskSeason.meanTemperature.min | eq       | 12.8  |
    And response matches OpenAPI contract

  Scenario: Reading one sheet returns a season with a minimum only as stored
    Given a seeded pest "arana-roja" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 12.8 } } }
      """
    When I send a GET request to "/api/v1/anomalies/arana-roja"
    Then the response status code should be 200
    And the response risk season should be
      """
      { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 12.8 } }
      """
    And response matches OpenAPI contract

  Scenario: A closed band is replaced whole by a band with one bound
    Given a seeded pest "arana-roja" with the weather risk
      """
      { "riskSeason": { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 10, "max": 25 } } }
      """
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "riskSeason": { "meanTemperature": { "min": 12 } } }
      """
    Then the response status code should be 200
    And the response risk season should be
      """
      { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 12 } }
      """
    And the stored anomaly "arana-roja" should hold the risk season
      """
      { "months": [5, 6, 7, 8, 9], "meanTemperature": { "min": 12 } }
      """
    And response matches OpenAPI contract

  Scenario: A sheet without a season reads exactly as before
    Given a seeded anomaly "pulgon" in category "pest" without a weather risk
    When I send a GET request to "/api/v1/anomalies/pulgon"
    Then the response status code should be 200
    And the response body should hold exactly the fields "id,version,slug,name,category,status,metadata"
    And response matches OpenAPI contract
