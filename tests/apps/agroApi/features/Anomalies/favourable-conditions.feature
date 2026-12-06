@anomalies @favourableConditions
Feature: Maintainers record the weather that favours a disease or a pest
  In order to warn a grower when the weather suits a disease or a pest
  As a catalog maintainer
  I want to record, revise and remove the favourable conditions of disease and pest sheets

  Scenario: A disease is created with complete conditions and every read returns them
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "0b6f3a1e-7c2d-4e5f-9a8b-1c2d3e4f5a6b",
        "slug": "mildiu-de-prueba",
        "name": "Mildiu de prueba",
        "category": "disease",
        "favourableConditions": {
          "temperature": { "min": 10, "max": 25 },
          "humidity": { "min": 90 },
          "wetLeaves": { "minHours": 6 },
          "consecutiveDays": 2,
          "approximate": true,
          "sources": ["  Extension bulletin, 2024, table 2  "]
        }
      }
      """
    Then the response status code should be 201
    And the response favourable conditions should be
      """
      {
        "temperature": { "min": 10, "max": 25 },
        "humidity": { "min": 90 },
        "wetLeaves": { "minHours": 6 },
        "consecutiveDays": 2,
        "approximate": true,
        "sources": ["Extension bulletin, 2024, table 2"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Reading one sheet returns its conditions as stored
    Given a seeded disease "mildiu" with favourable conditions
    When I send a GET request to "/api/v1/anomalies/mildiu"
    Then the response status code should be 200
    And the response favourable conditions should be
      """
      {
        "temperature": { "min": 15, "max": 25 },
        "consecutiveDays": 2,
        "sources": ["UC IPM, Late blight of tomato, 2024, Pest Notes, Management"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Listing the sheets returns their conditions
    Given a seeded disease "mildiu" with favourable conditions
    When I send a GET request to "/api/v1/anomalies"
    Then the response status code should be 200
    And every item should match:
      | field                                | operator | value |
      | favourableConditions.consecutiveDays | eq       | 2     |
    And response matches OpenAPI contract

  Scenario: The conditions can be selected among the requested fields
    Given a seeded disease "mildiu" with favourable conditions
    When I send a GET request to "/api/v1/anomalies" with query string "fields[anomalies]=slug,favourableConditions"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,slug,favourableConditions"
    And response matches OpenAPI contract

  Scenario: Conditions are added to a pest that had none
    Given a seeded anomaly "arana-roja" in category "pest" without favourable conditions
    And the anomaly was last updated by another user
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "favourableConditions": {
          "temperature": { "min": 20, "max": 35 },
          "humidity": { "max": 50 },
          "consecutiveDays": 3
        }
      }
      """
    Then the response status code should be 200
    And the response body matches "1" for field "version"
    And the response audit data should show the admin as last editor
    And the stored anomaly "arana-roja" should hold the favourable conditions
      """
      {
        "temperature": { "min": 20, "max": 35 },
        "humidity": { "max": 50 },
        "consecutiveDays": 3
      }
      """
    And response matches OpenAPI contract

  Scenario: Sending only a new humidity range keeps the rest of the conditions
    Given a seeded disease "mildiu" with the favourable conditions
      """
      {
        "temperature": { "min": 10, "max": 25 },
        "humidity": { "min": 90 },
        "wetLeaves": { "minHours": 6 },
        "consecutiveDays": 2,
        "approximate": true,
        "sources": ["Extension bulletin, 2024, table 2"]
      }
      """
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "favourableConditions": { "humidity": { "max": 95 } } }
      """
    Then the response status code should be 200
    And the response favourable conditions should be
      """
      {
        "temperature": { "min": 10, "max": 25 },
        "humidity": { "max": 95 },
        "wetLeaves": { "minHours": 6 },
        "consecutiveDays": 2,
        "approximate": true,
        "sources": ["Extension bulletin, 2024, table 2"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Null removes the conditions and leaves nothing stored
    Given a seeded disease "mildiu" with favourable conditions
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "favourableConditions": null }
      """
    Then the response status code should be 200
    And the response body should not have the fields "favourableConditions"
    And the stored anomaly "mildiu" has no "favourableConditions" field
    And response matches OpenAPI contract

  Scenario Outline: Null removes only the <part> of the conditions
    Given a seeded disease "mildiu" with the favourable conditions
      """
      {
        "temperature": { "min": 10, "max": 25 },
        "humidity": { "min": 90 },
        "wetLeaves": { "minHours": 6 },
        "consecutiveDays": 2
      }
      """
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "favourableConditions": { "<part>": null } }
      """
    Then the response status code should be 200
    And the stored anomaly "mildiu" should hold the favourable conditions
      """
      <kept>
      """
    And response matches OpenAPI contract

    Examples:
      | part      | kept                                                                                             |
      | humidity  | { "temperature": { "min": 10, "max": 25 }, "wetLeaves": { "minHours": 6 }, "consecutiveDays": 2 } |
      | wetLeaves | { "temperature": { "min": 10, "max": 25 }, "humidity": { "min": 90 }, "consecutiveDays": 2 }      |

  Scenario Outline: Incomplete new conditions are refused naming the missing field
    Given a seeded anomaly "mildiu" in category "disease" without favourable conditions
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "favourableConditions": <conditions> }
      """
    Then the response status code should be 400
    And the response errors should include "<field>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | conditions                                      | field                                |
      | { "consecutiveDays": 2 }                        | favourableConditions.temperature     |
      | { "temperature": { "min": 10, "max": 25 } }     | favourableConditions.consecutiveDays |
      | {}                                              | favourableConditions.temperature     |

  Scenario: A new disorder cannot hold conditions
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "2e4a6c8e-1b3d-4f5a-8c7e-9d0f1a2b3c4d",
        "slug": "carencia-de-calcio",
        "name": "Carencia de calcio",
        "category": "disorder",
        "favourableConditions": {
          "temperature": { "min": 10, "max": 25 },
          "consecutiveDays": 2
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "favourableConditions"
    And response matches OpenAPI contract

  Scenario: Conditions sent to a disorder are refused even without a category
    Given a seeded anomaly "carencia-de-calcio" in category "disorder" without favourable conditions
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "favourableConditions": {
          "temperature": { "min": 10, "max": 25 },
          "consecutiveDays": 2
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "favourableConditions"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: A disease with conditions becomes a pest and keeps them
    Given a seeded disease "mildiu" with favourable conditions
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "category": "pest" }
      """
    Then the response status code should be 200
    And the response body matches "pest" for field "category"
    And the stored anomaly "mildiu" should hold the favourable conditions
      """
      {
        "temperature": { "min": 15, "max": 25 },
        "consecutiveDays": 2,
        "sources": ["UC IPM, Late blight of tomato, 2024, Pest Notes, Management"]
      }
      """
    And response matches OpenAPI contract

  Scenario: A disease with conditions cannot become a disorder while keeping them
    Given a seeded disease "mildiu" with favourable conditions
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "category": "disorder" }
      """
    Then the response status code should be 400
    And the response errors should include "category"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: A disease becomes a disorder when the same request removes the conditions
    Given a seeded disease "mildiu" with favourable conditions
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "category": "disorder", "favourableConditions": null }
      """
    Then the response status code should be 200
    And the response body matches "disorder" for field "category"
    And the stored anomaly "mildiu" has no "favourableConditions" field
    And response matches OpenAPI contract

  Scenario Outline: Invalid conditions are refused naming the offending field
    Given a seeded anomaly "mildiu" in category "disease" without favourable conditions
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "favourableConditions": {
          "temperature": <temperature>,
          "humidity": <humidity>,
          "wetLeaves": <wetLeaves>,
          "consecutiveDays": <days>,
          "sources": <sources>
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "<field>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | temperature              | humidity                 | wetLeaves          | days | sources    | field                                   |
      | { "min": -6, "max": 20 } | { "min": 80 }            | { "minHours": 6 }  | 2    | ["A"]      | favourableConditions.temperature.min    |
      | { "min": 10, "max": 51 } | { "min": 80 }            | { "minHours": 6 }  | 2    | ["A"]      | favourableConditions.temperature.max    |
      | { "min": 20, "max": 20 } | { "min": 80 }            | { "minHours": 6 }  | 2    | ["A"]      | favourableConditions.temperature.max    |
      | { "min": 10, "max": 20 } | {}                       | { "minHours": 6 }  | 2    | ["A"]      | favourableConditions.humidity           |
      | { "min": 10, "max": 20 } | { "max": 101 }           | { "minHours": 6 }  | 2    | ["A"]      | favourableConditions.humidity.max       |
      | { "min": 10, "max": 20 } | { "min": 90, "max": 60 } | { "minHours": 6 }  | 2    | ["A"]      | favourableConditions.humidity.max       |
      | { "min": 10, "max": 20 } | { "min": 80 }            | { "minHours": 0 }  | 2    | ["A"]      | favourableConditions.wetLeaves.minHours |
      | { "min": 10, "max": 20 } | { "min": 80 }            | { "minHours": 25 } | 2    | ["A"]      | favourableConditions.wetLeaves.minHours |
      | { "min": 10, "max": 20 } | { "min": 80 }            | { "minHours": 6 }  | 8    | ["A"]      | favourableConditions.consecutiveDays    |
      | { "min": 10, "max": 20 } | { "min": 80 }            | { "minHours": 6 }  | 2.5  | ["A"]      | favourableConditions.consecutiveDays    |
      | { "min": 10, "max": 20 } | { "min": 80 }            | { "minHours": 6 }  | 2    | ["A", "a"] | favourableConditions.sources            |

  Scenario: A false approximate mark and an empty source list are stored as absent
    Given a seeded anomaly "mildiu" in category "disease" without favourable conditions
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "favourableConditions": {
          "temperature": { "min": 10, "max": 25 },
          "consecutiveDays": 2,
          "approximate": false,
          "sources": []
        }
      }
      """
    Then the response status code should be 200
    And the response favourable conditions should be
      """
      { "temperature": { "min": 10, "max": 25 }, "consecutiveDays": 2 }
      """
    And the stored anomaly "mildiu" should hold the favourable conditions
      """
      { "temperature": { "min": 10, "max": 25 }, "consecutiveDays": 2 }
      """
    And response matches OpenAPI contract

  Scenario: A pest with an emergence model gains conditions and keeps both
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "favourableConditions": {
          "temperature": { "min": 15, "max": 25 },
          "consecutiveDays": 2
        }
      }
      """
    Then the response status code should be 200
    And the response emergence should be
      """
      {
        "baseTemperature": 5,
        "countFrom": { "month": 1, "day": 1 },
        "flights": [{ "thresholds": [{ "point": "start", "degreeDays": 260 }, { "point": "peak", "degreeDays": 360 }, { "point": "end", "degreeDays": 560 }] }],
        "sources": ["NIBIO VIPS, carrot fly model, 2026, model description"]
      }
      """
    And the response favourable conditions should be
      """
      { "temperature": { "min": 15, "max": 25 }, "consecutiveDays": 2 }
      """
    And response matches OpenAPI contract

  Scenario: A pest with a model and conditions still cannot become a disease
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model and favourable conditions
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "category": "disease" }
      """
    Then the response status code should be 400
    And the response errors should include "category"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

  Scenario: A sheet without conditions reads exactly as before
    Given a seeded anomaly "pulgon" in category "pest" without favourable conditions
    When I send a GET request to "/api/v1/anomalies/pulgon"
    Then the response status code should be 200
    And the response body should hold exactly the fields "id,version,slug,name,category,status,metadata"
    And response matches OpenAPI contract
