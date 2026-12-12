@plants @plant-anomaly-filter
Feature: List the plants an anomaly affects
  In order to find every plant that names an anomaly
  As a catalog maintainer or a reader
  I want to filter the plant list by anomaly slug

  Background:
    Given a family exists
    And a seeded anomaly "pulgones" exists
    And a seeded look-alike anomaly "fusarium" exists
    And the following plants exist:
      | name    | anomalies                | traits.ecological.edible |
      | Tomato  | ["pulgones"]             | true                     |
      | Rose    | ["pulgones"]             | false                    |
      | Melon   | ["fusarium"]             | true                     |
      | Lettuce |                          | true                     |

  Scenario: Plants naming one anomaly are listed
    When I send a GET request to "/api/v1/plants?filter[anomaly][eq]=pulgones"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "Tomato,Rose" in any order
    And every item should match:
      | field     | operator | value    |
      | anomalies | hasAny   | pulgones |
    And response matches OpenAPI contract

  Scenario: Plants naming any of several anomalies are listed, each once
    Given the following plants exist:
      | name   | anomalies                |
      | Squash | ["pulgones", "fusarium"] |
    When I send a GET request to "/api/v1/plants?filter[anomaly][in]=pulgones,fusarium"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "Tomato,Rose,Melon,Squash" in any order
    And response matches OpenAPI contract

  Scenario: A slug no plant names gives an empty list
    When I send a GET request to "/api/v1/plants?filter[anomaly][eq]=trips-del-ajo"
    Then the response status code should be 200
    And the list should be empty
    And response matches OpenAPI contract

  Scenario: A plant still naming a retired anomaly is listed, since the catalog is not checked
    Given a seeded look-alike anomaly "mosca-blanca" exists
    And the following plants exist:
      | name     | anomalies        |
      | Cucumber | ["mosca-blanca"] |
    And the look-alike anomaly is soft-deleted
    When I send a GET request to "/api/v1/plants?filter[anomaly][eq]=mosca-blanca"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "Cucumber" in any order
    And response matches OpenAPI contract

  Scenario: The anomaly filter combines with another filter
    When I send a GET request to "/api/v1/plants?filter[anomaly][eq]=pulgones&filter[edible][eq]=true"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "Tomato" in any order
    And response matches OpenAPI contract

  Scenario: A soft-deleted plant naming the anomaly is not listed to a reader
    Given a soft-deleted plant naming the anomaly "pulgones" exists
    When I send a GET request to "/api/v1/plants?filter[anomaly][eq]=pulgones"
    Then the response status code should be 200
    And the listed "identity.name.primary" should be exactly "Tomato,Rose" in any order
    And response matches OpenAPI contract

  Scenario Outline: A malformed anomaly filter is rejected (<query>)
    When I send a GET request to "/api/v1/plants?<query>"
    Then the response status code should be 400
    And the response errors should include "<path>"
    And response matches OpenAPI contract

    Examples:
      | query                                                  | path              |
      | filter[anomaly][eq]=Not%20A%20Slug                     | filter.anomaly.eq |
      | filter[anomaly][eq]=                                   | filter.anomaly.eq |
      | filter[anomaly][eq]=pulgones&filter[anomaly][in]=trips | filter.anomaly    |
      | filter[anomaly][ne]=pulgones                           | filter.anomaly.ne |
