@anomalies @remedies
Feature: Curators link an anomaly to its catalog remedies
  In order to send a grower from a diagnosis to a product they can apply
  As a catalog curator
  I want to link each anomaly to the active garden inputs that treat it

  Scenario: An anomaly is created with its remedies in priority order
    Given active garden inputs "caldo-bordeles,cola-caballo,infusion-manzanilla" exist
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "6f4c2a8e-1b3d-4e5f-9a7b-2c8d0e1f3a5b",
        "slug": "mildiu",
        "name": "Mildiu",
        "category": "disease",
        "remedies": [
          { "input": "caldo-bordeles", "purposes": ["curative"] },
          { "input": "cola-caballo", "purposes": ["curative"] },
          { "input": "infusion-manzanilla", "purposes": ["curative", "preventive"] }
        ]
      }
      """
    Then the response status code should be 201
    And the response remedies should be:
      | input               | purposes             |
      | caldo-bordeles      | curative             |
      | cola-caballo        | curative             |
      | infusion-manzanilla | preventive, curative |
    And the stored anomaly "mildiu" should hold remedies:
      | input               | purposes             |
      | caldo-bordeles      | curative             |
      | cola-caballo        | curative             |
      | infusion-manzanilla | preventive, curative |
    And response matches OpenAPI contract

  Scenario: Each remedy link keeps the sources that back it
    Given active garden inputs "caolin,jabon-potasico" exist
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "0b7e2c4d-5a6f-4b8c-9d1e-3f2a4b6c8d0e",
        "slug": "mosca-del-olivo",
        "name": "Mosca del olivo",
        "category": "pest",
        "remedies": [
          {
            "input": "caolin",
            "purposes": ["preventive"],
            "resources": [
              { "type": "article", "url": "https://eur-lex.europa.eu/eli/reg_impl/2021/1165/oj", "title": "  Reglamento (UE) 2021/1165, anexo I " },
              { "type": "article", "url": "https://edis.ifas.ufl.edu/publication/IN1187" }
            ]
          },
          { "input": "jabon-potasico" }
        ]
      }
      """
    Then the response status code should be 201
    And the response remedy 1 should cite:
      | type    | url                                                  | title                                |
      | article | https://eur-lex.europa.eu/eli/reg_impl/2021/1165/oj  | Reglamento (UE) 2021/1165, anexo I   |
      | article | https://edis.ifas.ufl.edu/publication/IN1187         |                                      |
    And the stored anomaly "mosca-del-olivo" remedy 1 should cite:
      | type    | url                                                  | title                                |
      | article | https://eur-lex.europa.eu/eli/reg_impl/2021/1165/oj  | Reglamento (UE) 2021/1165, anexo I   |
      | article | https://edis.ifas.ufl.edu/publication/IN1187         |                                      |
    And the response remedy 2 should be the plain slug "jabon-potasico"
    And the response remedy 2 should have the purposes ""
    And response matches OpenAPI contract

  Scenario: Sending another list replaces the whole list
    Given active garden inputs "caldo-bordeles,jabon-potasico" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "remedies": [{ "input": "jabon-potasico", "purposes": ["preventive"] }] }
      """
    Then the response status code should be 200
    And the response remedies should be:
      | input          | purposes   |
      | jabon-potasico | preventive |
    And the response body matches "1" for field "version"
    And the stored anomaly "mildiu" should hold remedies:
      | input          | purposes   |
      | jabon-potasico | preventive |
    And response matches OpenAPI contract

  Scenario: Null clears the remedies and leaves the free-text treatment
    Given active garden inputs "caldo-bordeles" exist
    And a seeded anomaly "mildiu" with treatment "Remove infected leaves" and remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "remedies": null }
      """
    Then the response status code should be 200
    And the response body should not have the fields "remedies"
    And the response body should contain
      """
      { "treatment": ["Remove infected leaves"] }
      """
    And the stored anomaly "mildiu" has no "remedies" field
    And response matches OpenAPI contract

  Scenario: Changing another field keeps the remedies
    Given active garden inputs "caldo-bordeles,cola-caballo" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
      | cola-caballo   |          |
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "name": "Mildiu velloso" }
      """
    Then the response status code should be 200
    And the response remedies should be:
      | input          | purposes |
      | caldo-bordeles | curative |
      | cola-caballo   |          |
    And the stored anomaly "mildiu" should hold remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
      | cola-caballo   |          |
    And response matches OpenAPI contract

  Scenario: Purposes in another order are the same list and raise no version
    Given active garden inputs "infusion-manzanilla" exist
    And a seeded anomaly "mildiu" with remedies:
      | input               | purposes             |
      | infusion-manzanilla | preventive, curative |
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "remedies": [{ "input": "infusion-manzanilla", "purposes": ["curative", "preventive"] }] }
      """
    Then the response status code should be 200
    And the response remedies should be:
      | input               | purposes             |
      | infusion-manzanilla | preventive, curative |
    And the response body matches "0" for field "version"
    And response matches OpenAPI contract

  Scenario: The same inputs in another order are a new priority
    Given active garden inputs "caldo-bordeles,cola-caballo" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
      | cola-caballo   | curative |
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      {
        "remedies": [
          { "input": "cola-caballo", "purposes": ["curative"] },
          { "input": "caldo-bordeles", "purposes": ["curative"] }
        ]
      }
      """
    Then the response status code should be 200
    And the response remedies should be:
      | input          | purposes |
      | cola-caballo   | curative |
      | caldo-bordeles | curative |
    And the response body matches "1" for field "version"
    And response matches OpenAPI contract

  Scenario Outline: A create with <case> is refused and nothing is stored
    Given active garden inputs "caldo-bordeles,cola-caballo" exist
    And the garden input "cola-caballo" is retired
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "0b6e2d4f-8a1c-4e3b-9d5f-7a2c4e6b8d0f",
        "slug": "mildiu",
        "name": "Mildiu",
        "category": "disease",
        "remedies": <remedies>
      }
      """
    Then the response status code should be 400
    And the response errors should include "<key>"
    And GET "/api/v1/anomalies/mildiu" returns 404
    And response matches OpenAPI contract

    Examples:
      | case               | remedies                                                                                  | key                 |
      | a repeated purpose | [{ "input": "caldo-bordeles", "purposes": ["curative", "curative"] }]                     | remedies.0.purposes |
      | a repeated input   | [{ "input": "caldo-bordeles" }, { "input": "caldo-bordeles" }]                            | remedies.1.input    |
      | an unknown input   | [{ "input": "caldo-bordeles" }, { "input": "ghost-input" }]                               | remedies            |
      | a retired input    | [{ "input": "caldo-bordeles" }, { "input": "cola-caballo" }]                              | remedies            |

  Scenario Outline: An update with <case> is refused and the anomaly is unchanged
    Given active garden inputs "caldo-bordeles,cola-caballo" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And the garden input "cola-caballo" is retired
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/anomalies/<anomalySlug>" with body
      """
      { "remedies": <remedies> }
      """
    Then the response status code should be 400
    And the response errors should include "<key>"
    And the anomaly should be unchanged
    And response matches OpenAPI contract

    Examples:
      | case               | remedies                                                                  | key                 |
      | a repeated purpose | [{ "input": "caldo-bordeles", "purposes": ["preventive", "preventive"] }] | remedies.0.purposes |
      | a repeated input   | [{ "input": "caldo-bordeles" }, { "input": "caldo-bordeles" }]            | remedies.1.input    |
      | an unknown input   | [{ "input": "ghost-input" }]                                              | remedies            |
      | a retired input    | [{ "input": "caldo-bordeles" }, { "input": "cola-caballo" }]              | remedies            |

  Scenario: Empty purposes and an empty list are stored as absent
    Given active garden inputs "caldo-bordeles" exist
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "3c5e7a9b-2d4f-4a6c-8e0b-1f3a5c7e9b2d",
        "slug": "mildiu",
        "name": "Mildiu",
        "category": "disease",
        "remedies": [{ "input": "caldo-bordeles", "purposes": [] }]
      }
      """
    Then the response status code should be 201
    And the response remedies should be:
      | input          | purposes |
      | caldo-bordeles |          |
    And the stored anomaly "mildiu" should hold remedies:
      | input          | purposes |
      | caldo-bordeles |          |
    And response matches OpenAPI contract

  Scenario: A create with an empty remedies list stores no remedies
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "9e1a3c5f-7b2d-4f6a-8c0e-4d6f8a0c2e4b",
        "slug": "oidio",
        "name": "Oídio",
        "category": "disease",
        "remedies": []
      }
      """
    Then the response status code should be 201
    And the response body should not have the fields "remedies"
    And the stored anomaly "oidio" has no "remedies" field
    And response matches OpenAPI contract

  Scenario: A malformed body is refused before any input is looked up
    When I send a POST admin request to "/api/v1/anomalies" with body
      """
      {
        "id": "5a7c9e1b-3d5f-4b7a-9c1e-6f8a0c2e4d6b",
        "slug": "mildiu",
        "name": "Mildiu",
        "category": "weed",
        "remedies": [{ "input": "ghost-input" }]
      }
      """
    Then the response status code should be 400
    And the response errors should include "category"
    And the response errors should not include "remedies"
    And GET "/api/v1/anomalies/mildiu" returns 404
    And response matches OpenAPI contract
