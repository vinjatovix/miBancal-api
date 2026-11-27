@anomalies @remedy-navigation
Feature: Growers move between anomalies and their catalog remedies
  In order to go from a diagnosis to a remedy, and from a remedy to what it treats
  As a grower
  I want to open the remedies of an anomaly in one request and find the anomalies an input treats

  Scenario: The detail embeds every active remedy in priority order
    Given active garden inputs "caldo-bordeles,cola-caballo,infusion-manzanilla" exist
    And a seeded anomaly "mildiu" with remedies:
      | input               | purposes             |
      | caldo-bordeles      | curative             |
      | cola-caballo        | curative             |
      | infusion-manzanilla | preventive, curative |
    When I send a GET request to "/api/v1/anomalies/mildiu" with query string "include=remedies"
    Then the response status code should be 200
    And the response remedy 1 should embed the garden input "caldo-bordeles"
    And the response remedy 2 should embed the garden input "cola-caballo"
    And the response remedy 3 should embed the garden input "infusion-manzanilla"
    And the response remedy 1 should have the purposes "curative"
    And the response remedy 3 should have the purposes "preventive, curative"
    And the response should not have an ETag
    And response matches OpenAPI contract

  Scenario: An embedded remedy keeps the sources of its link
    Given active garden inputs "caolin" exist
    And a seeded anomaly "mosca-del-olivo" with remedy "caolin" citing:
      | type    | url                                                 | title                              |
      | article | https://eur-lex.europa.eu/eli/reg_impl/2021/1165/oj | Reglamento (UE) 2021/1165, anexo I |
    When I send a GET request to "/api/v1/anomalies/mosca-del-olivo" with query string "include=remedies"
    Then the response status code should be 200
    And the response remedy 1 should embed the garden input "caolin"
    And the response remedy 1 should cite:
      | type    | url                                                 | title                              |
      | article | https://eur-lex.europa.eu/eli/reg_impl/2021/1165/oj | Reglamento (UE) 2021/1165, anexo I |
    And response matches OpenAPI contract

  Scenario: A read without include returns the stored plain slugs with an ETag
    Given active garden inputs "caldo-bordeles,cola-caballo" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
      | cola-caballo   |          |
    When I send a GET request to "/api/v1/anomalies/mildiu"
    Then the response status code should be 200
    And the response remedies should be:
      | input          | purposes |
      | caldo-bordeles | curative |
      | cola-caballo   |          |
    And the response ETag should match the body version
    And response matches OpenAPI contract

  Scenario: A remedy whose input was retired keeps its plain slug
    Given active garden inputs "caldo-bordeles,cola-caballo,infusion-manzanilla" exist
    And a seeded anomaly "mildiu" with remedies:
      | input               | purposes |
      | caldo-bordeles      | curative |
      | cola-caballo        | curative |
      | infusion-manzanilla | curative |
    And the garden input "cola-caballo" is retired
    When I send a GET request to "/api/v1/anomalies/mildiu" with query string "include=remedies"
    Then the response status code should be 200
    And the response remedy 1 should embed the garden input "caldo-bordeles"
    And the response remedy 2 should be the plain slug "cola-caballo"
    And the response remedy 2 should have the purposes "curative"
    And the response remedy 3 should embed the garden input "infusion-manzanilla"
    And response matches OpenAPI contract

  Scenario: The listing embeds the remedies of every listed anomaly
    Given active garden inputs "caldo-bordeles,jabon-potasico" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And a seeded anomaly "pulgones" with remedies:
      | input          | purposes   |
      | jabon-potasico | curative   |
      | caldo-bordeles | preventive |
    When I send a GET request to "/api/v1/anomalies" with query string "include=remedies"
    Then the response status code should be 200
    And every remedy of every listed anomaly should embed its garden input
    And response matches OpenAPI contract

  Scenario: A fieldset without remedies is sent as asked, with no ETag
    Given active garden inputs "caldo-bordeles" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    When I send a GET request to "/api/v1/anomalies/mildiu" with query string "include=remedies&fields[anomalies]=slug,name"
    Then the response status code should be 200
    And the response body should hold exactly the fields "id,slug,name"
    And the response should not have an ETag
    And response matches OpenAPI contract

  Scenario: A renamed input is seen at once, even while the anomaly is served from the cache
    Given active garden inputs "caldo-bordeles" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And the anomaly "mildiu" is already in the catalog cache
    And the stored anomaly "mildiu" is renamed to "Mildiu velloso" without going through the API
    And the garden input "caldo-bordeles" is renamed to "Caldo bordelés reforzado"
    When I send a GET request to "/api/v1/anomalies/mildiu" with query string "include=remedies"
    Then the response status code should be 200
    And the response body should not contain
      """
      { "name": "Mildiu velloso" }
      """
    And the response body matches "Caldo bordelés reforzado" for field "remedies.0.input.name"
    And the response remedy 1 should embed the garden input "caldo-bordeles"
    And response matches OpenAPI contract

  Scenario: Including another relation is refused
    Given a seeded anomaly "mildiu" exists
    When I send a GET request to "/api/v1/anomalies/mildiu" with query string "include=family"
    Then the response status code should be 400
    And the response errors should include "include"
    And response matches OpenAPI contract

  Scenario: A curator reading a deleted anomaly gets its remedies embedded
    Given active garden inputs "caldo-bordeles" exist
    And a seeded anomaly "mildiu" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And the seeded anomaly "mildiu" is soft-deleted
    When I send a GET admin request to "/api/v1/anomalies/mildiu?include=remedies"
    Then the response status code should be 200
    And the response body matches "DELETED" for field "status"
    And the response remedy 1 should embed the garden input "caldo-bordeles"
    And response matches OpenAPI contract

  Scenario: A listing where no anomaly has remedies is sent without remedies
    Given a seeded anomaly "pulgones" exists
    When I send a GET request to "/api/v1/anomalies" with query string "include=remedies&filter[slug][eq]=pulgones"
    Then the response status code should be 200
    And the listed "slug" should be exactly "pulgones" in any order
    And every item should match:
      | field    | operator | value |
      | remedies | absent   |       |
    And response matches OpenAPI contract

  Scenario: Filtering by a remedy lists every anomaly that links it
    Given active garden inputs "caldo-bordeles,cola-caballo,jabon-potasico" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | cola-caballo   | curative |
      | caldo-bordeles | curative |
    And a seeded anomaly "oidio" in category "disease" with remedies:
      | input          | purposes   |
      | caldo-bordeles | preventive |
    And a seeded anomaly "pulgones" with remedies:
      | input          | purposes |
      | jabon-potasico | curative |
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=caldo-bordeles"
    Then the response status code should be 200
    And every item should match:
      | field          | operator | value          |
      | remedies.input | hasAny   | caldo-bordeles |
    And the listed "slug" should be exactly "mildiu,oidio" in any order
    And response matches OpenAPI contract

  Scenario: Filtering by several remedies lists the anomalies linking any of them
    Given active garden inputs "caldo-bordeles,cola-caballo,jabon-potasico" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And a seeded anomaly "pulgones" with remedies:
      | input          | purposes |
      | jabon-potasico | curative |
    And a seeded anomaly "clorosis" in category "disorder" with remedies:
      | input        | purposes   |
      | cola-caballo | preventive |
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][in]=caldo-bordeles,jabon-potasico"
    Then the response status code should be 200
    And every item should match:
      | field          | operator | value                         |
      | remedies.input | hasAny   | caldo-bordeles,jabon-potasico |
    And the listed "slug" should be exactly "mildiu,pulgones" in any order
    And response matches OpenAPI contract

  Scenario Outline: Filtering by a remedy no anomaly links gives an empty page
    Given active garden inputs "caldo-bordeles,cola-caballo,jabon-potasico" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=<slug>"
    Then the response status code should be 200
    And the list should be empty
    And response matches OpenAPI contract

    Examples:
      | slug                 |
      | infusion-manzanilla  |
      | no-such-garden-input |

  Scenario: The remedy filter narrows together with the category, sort and pagination
    Given active garden inputs "caldo-bordeles,cola-caballo,jabon-potasico" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And a seeded anomaly "oidio" in category "disease" with remedies:
      | input          | purposes   |
      | caldo-bordeles | preventive |
    And a seeded anomaly "pulgones" with remedies:
      | input          | purposes   |
      | caldo-bordeles | preventive |
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=caldo-bordeles&filter[category][eq]=disease&sort[slug]=desc&pagination[limit]=1"
    Then the response status code should be 200
    And the listed "slug" should be "oidio"
    And response matches OpenAPI contract

  Scenario: The remedy filter keeps the asked fieldset
    Given active garden inputs "caldo-bordeles,cola-caballo,jabon-potasico" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=caldo-bordeles&fields[anomalies]=slug,remedies"
    Then the response status code should be 200
    And the listed "slug" should be exactly "mildiu" in any order
    And each item should hold exactly the fields "id,slug,remedies"
    And response matches OpenAPI contract

  Scenario: The remedy filter combines with embedding the remedies
    Given active garden inputs "caldo-bordeles,cola-caballo" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | cola-caballo   | curative |
      | caldo-bordeles | curative |
    And a seeded anomaly "pulgones" with remedies:
      | input        | purposes |
      | cola-caballo | curative |
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=caldo-bordeles&include=remedies"
    Then the response status code should be 200
    And the listed "slug" should be exactly "mildiu" in any order
    And every item should match:
      | field                | operator | value          |
      | remedies.input.slug  | hasAny   | caldo-bordeles |
    And every remedy of every listed anomaly should embed its garden input
    And response matches OpenAPI contract

  Scenario: An anomaly linking a retired input is still found by it
    Given active garden inputs "caldo-bordeles" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And the garden input "caldo-bordeles" is retired
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=caldo-bordeles"
    Then the response status code should be 200
    And the listed "slug" should be exactly "mildiu" in any order
    And response matches OpenAPI contract

  Scenario: A deleted anomaly is found by its remedy only by a curator
    Given active garden inputs "caldo-bordeles,cola-caballo,jabon-potasico" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And a seeded anomaly "oidio" in category "disease" with remedies:
      | input          | purposes   |
      | caldo-bordeles | preventive |
    And the seeded anomaly "oidio" is soft-deleted
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=caldo-bordeles"
    Then the response status code should be 200
    And the listed "slug" should be exactly "mildiu" in any order
    And response matches OpenAPI contract

  Scenario: A curator finds a deleted anomaly by its remedy
    Given active garden inputs "caldo-bordeles,cola-caballo,jabon-potasico" exist
    And a seeded anomaly "mildiu" in category "disease" with remedies:
      | input          | purposes |
      | caldo-bordeles | curative |
    And a seeded anomaly "oidio" in category "disease" with remedies:
      | input          | purposes   |
      | caldo-bordeles | preventive |
    And the seeded anomaly "oidio" is soft-deleted
    When I send a GET admin request to "/api/v1/anomalies?filter[remedy][eq]=caldo-bordeles"
    Then the response status code should be 200
    And the listed "slug" should be exactly "mildiu,oidio" in any order
    And the listed "status" should be exactly "ACTIVE,DELETED" in any order
    And response matches OpenAPI contract

  Scenario: Two operators on the remedy filter are refused
    When I send a GET request to "/api/v1/anomalies" with query string "filter[remedy][eq]=caldo-bordeles&filter[remedy][in]=jabon-potasico"
    Then the response status code should be 400
    And the response errors should include "filter.remedy"
    And response matches OpenAPI contract
