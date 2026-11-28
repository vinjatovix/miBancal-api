@anomalies @emergence
Feature: Maintainers record when a pest emerges in spring
  In order to tell a grower when to start watching for a pest
  As a catalog maintainer
  I want to record, revise and remove the spring emergence model of a pest

  Scenario: A pest is created with a complete model
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "5c9e0f3b-2a47-4d1c-8b6e-9f0a1c2d3e4f",
        "slug": "mosca-de-la-col",
        "name": "Mosca de la col",
        "category": "pest",
        "emergence": {
          "baseTemperature": 6,
          "upperCutoff": 30,
          "countFrom": { "month": 1, "day": 1 },
          "thresholds": [
            { "point": "start", "degreeDays": 160, "description": "  First adults  " },
            { "point": "peak", "degreeDays": 260, "approximate": true },
            { "point": "end", "degreeDays": 420.5 }
          ],
          "sources": ["  Extension bulletin, 2020, table 1  "]
        }
      }
      """
    Then the response status code should be 201
    And the response emergence should be
      """
      {
        "baseTemperature": 6,
        "upperCutoff": 30,
        "countFrom": { "month": 1, "day": 1 },
        "thresholds": [
          { "point": "start", "degreeDays": 160, "description": "First adults" },
          { "point": "peak", "degreeDays": 260, "approximate": true },
          { "point": "end", "degreeDays": 420.5 }
        ],
        "sources": ["Extension bulletin, 2020, table 1"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Reading one pest returns its model as stored
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model
    When I send a GET request to "/api/v1/anomalies/mosca-de-la-zanahoria"
    Then the response status code should be 200
    And the response emergence should be
      """
      {
        "baseTemperature": 5,
        "countFrom": { "month": 1, "day": 1 },
        "thresholds": [{ "point": "start", "degreeDays": 260 }],
        "sources": ["NIBIO VIPS, carrot fly model, 2026, model description"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Listing the pests returns their models
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model
    When I send a GET request to "/api/v1/anomalies"
    Then the response status code should be 200
    And every item should match:
      | field                     | operator | value |
      | emergence.baseTemperature | eq       | 5     |
    And response matches OpenAPI contract

  Scenario: The model can be selected among the requested fields
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model
    When I send a GET request to "/api/v1/anomalies" with query string "fields[anomalies]=slug,emergence"
    Then the response status code should be 200
    And each item should hold exactly the fields "id,slug,emergence"
    And response matches OpenAPI contract

  Scenario: A model is added to a pest that had none
    Given a seeded anomaly "mosca-de-la-zanahoria" in category "pest" without an emergence model
    And the anomaly was last updated by another user
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "emergence": {
          "baseTemperature": 5,
          "countFrom": { "month": 1, "day": 1 },
          "thresholds": [{ "point": "start", "degreeDays": 260 }]
        }
      }
      """
    Then the response status code should be 200
    And the response body matches "1" for field "version"
    And the response audit data should show the admin as last editor
    And the stored anomaly "mosca-de-la-zanahoria" should hold the emergence
      """
      {
        "baseTemperature": 5,
        "countFrom": { "month": 1, "day": 1 },
        "thresholds": [{ "point": "start", "degreeDays": 260 }]
      }
      """
    And response matches OpenAPI contract

  Scenario: Sending only new thresholds keeps the rest of the model
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model that has a cut-off
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "emergence": { "thresholds": [{ "point": "start", "degreeDays": 200 }] } }
      """
    Then the response status code should be 200
    And the response emergence should be
      """
      {
        "baseTemperature": 5,
        "upperCutoff": 30,
        "countFrom": { "month": 1, "day": 1 },
        "thresholds": [{ "point": "start", "degreeDays": 200 }],
        "sources": ["NIBIO VIPS, carrot fly model, 2026, model description"]
      }
      """
    And response matches OpenAPI contract

  Scenario: Null removes the model and leaves nothing stored
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "emergence": null }
      """
    Then the response status code should be 200
    And the response body should not have the fields "emergence"
    And the stored anomaly "mosca-de-la-zanahoria" has no "emergence" field
    And response matches OpenAPI contract

  Scenario: Null removes only the cut-off
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model that has a cut-off
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "emergence": { "upperCutoff": null } }
      """
    Then the response status code should be 200
    And the stored anomaly "mosca-de-la-zanahoria" should hold the emergence
      """
      {
        "baseTemperature": 5,
        "countFrom": { "month": 1, "day": 1 },
        "thresholds": [{ "point": "start", "degreeDays": 260 }],
        "sources": ["NIBIO VIPS, carrot fly model, 2026, model description"]
      }
      """
    And response matches OpenAPI contract

  Scenario Outline: An incomplete new model is refused naming the missing field
    Given a seeded anomaly "mosca-de-la-zanahoria" in category "pest" without an emergence model
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "emergence": <model> }
      """
    Then the response status code should be 400
    And the response errors should include "<field>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | model                                                                                      | field                     |
      | { "countFrom": { "month": 1, "day": 1 }, "thresholds": [{ "point": "start", "degreeDays": 1 }] } | emergence.baseTemperature |
      | { "baseTemperature": 5, "thresholds": [{ "point": "start", "degreeDays": 1 }] }                  | emergence.countFrom       |
      | { "baseTemperature": 5, "countFrom": { "month": 1, "day": 1 } }                                  | emergence.thresholds      |

  Scenario Outline: A new <category> cannot hold a model
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "8d1f6a2c-4b3e-4c5d-9a7f-0e1b2c3d4e5f",
        "slug": "mildiu",
        "name": "Mildiu",
        "category": "<category>",
        "emergence": {
          "baseTemperature": 5,
          "countFrom": { "month": 1, "day": 1 },
          "thresholds": [{ "point": "start", "degreeDays": 260 }]
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "emergence"
    And response matches OpenAPI contract

    Examples:
      | category |
      | disease  |
      | disorder |

  Scenario Outline: A model sent to a <category> is refused even without a category
    Given a seeded anomaly "mildiu" in category "<category>" without an emergence model
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "emergence": {
          "baseTemperature": 5,
          "countFrom": { "month": 1, "day": 1 },
          "thresholds": [{ "point": "start", "degreeDays": 260 }]
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "emergence"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | category |
      | disease  |
      | disorder |

  Scenario: A pest with a model cannot change category while keeping it
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model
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

  Scenario: A pest changes category when the same request removes the model
    Given a seeded pest "mosca-de-la-zanahoria" with an emergence model
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "category": "disease", "emergence": null }
      """
    Then the response status code should be 200
    And the response body matches "disease" for field "category"
    And the stored anomaly "mosca-de-la-zanahoria" has no "emergence" field
    And response matches OpenAPI contract

  Scenario Outline: An invalid model is refused naming the offending field
    Given a seeded anomaly "mosca-de-la-zanahoria" in category "pest" without an emergence model
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "emergence": {
          "baseTemperature": <base>,
          "upperCutoff": <cutoff>,
          "countFrom": <countFrom>,
          "thresholds": <thresholds>,
          "sources": <sources>
        }
      }
      """
    Then the response status code should be 400
    And the response errors should include "<field>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | base | cutoff | countFrom                  | thresholds                                                                                                                           | sources    | field                                 |
      | -6   | 30     | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }]                                                                                            | ["A"]      | emergence.baseTemperature             |
      | 36   | 40     | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }]                                                                                            | ["A"]      | emergence.baseTemperature             |
      | 5    | 5      | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }]                                                                                            | ["A"]      | emergence.upperCutoff                 |
      | 5    | 51     | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }]                                                                                            | ["A"]      | emergence.upperCutoff                 |
      | 5    | 30     | { "month": 2, "day": 29 }  | [{ "point": "start", "degreeDays": 100 }]                                                                                            | ["A"]      | emergence.countFrom.day               |
      | 5    | 30     | { "month": 4, "day": 31 }  | [{ "point": "start", "degreeDays": 100 }]                                                                                            | ["A"]      | emergence.countFrom.day               |
      | 5    | 30     | { "month": 1, "day": 1 }   | [{ "point": "peak", "degreeDays": 100 }]                                                                                             | ["A"]      | emergence.thresholds.0.point          |
      | 5    | 30     | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }, { "point": "start", "degreeDays": 200 }]                                                   | ["A"]      | emergence.thresholds.1.point          |
      | 5    | 30     | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }, { "point": "end", "degreeDays": 200 }, { "point": "peak", "degreeDays": 300 }]             | ["A"]      | emergence.thresholds.2.point          |
      | 5    | 30     | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }, { "point": "peak", "degreeDays": 100 }]                                                    | ["A"]      | emergence.thresholds.1.degreeDays     |
      | 5    | 30     | { "month": 1, "day": 1 }   | [{ "point": "start", "degreeDays": 100 }]                                                                                            | ["A", "a"] | emergence.sources                     |

  Scenario: A false approximate mark and an empty source list are stored as absent
    Given a seeded anomaly "mosca-de-la-zanahoria" in category "pest" without an emergence model
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "emergence": {
          "baseTemperature": 5,
          "countFrom": { "month": 1, "day": 1 },
          "thresholds": [{ "point": "start", "degreeDays": 260, "approximate": false }],
          "sources": []
        }
      }
      """
    Then the response status code should be 200
    And the response emergence should be
      """
      {
        "baseTemperature": 5,
        "countFrom": { "month": 1, "day": 1 },
        "thresholds": [{ "point": "start", "degreeDays": 260 }]
      }
      """
    And the stored anomaly "mosca-de-la-zanahoria" should hold the emergence
      """
      {
        "baseTemperature": 5,
        "countFrom": { "month": 1, "day": 1 },
        "thresholds": [{ "point": "start", "degreeDays": 260 }]
      }
      """
    And response matches OpenAPI contract

  Scenario: A sheet without a model reads without it
    Given a seeded anomaly "pulgon" in category "pest" without an emergence model
    When I send a GET request to "/api/v1/anomalies/pulgon"
    Then the response status code should be 200
    And the response body should hold exactly the fields "id,version,slug,name,category,status,metadata"
    And response matches OpenAPI contract
