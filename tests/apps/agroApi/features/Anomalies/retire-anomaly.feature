@anomalies @retire-anomaly
Feature: An anomaly named by active plants cannot be retired
  In order to keep every plant's anomaly list pointing to live sheets
  As a catalog maintainer
  I want the retirement of an anomaly refused while an active plant names it

  Background:
    Given a family exists

  Scenario: Retiring an anomaly named by active plants is refused
    Given a seeded anomaly "pulgones" exists
    And the following plants exist:
      | name    | anomalies    |
      | Tomato  | ["pulgones"] |
      | Lettuce | ["pulgones"] |
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalySlug>"
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the anomaly should be unchanged

  Scenario: Retiring an anomaly addressed by its id while plants name it is refused
    Given a seeded anomaly "pulgones" exists
    And the following plants exist:
      | name   | anomalies    |
      | Tomato | ["pulgones"] |
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalyId>"
    Then the response status code should be 409
    And response matches OpenAPI contract
    And the anomaly should be unchanged

  Scenario: An anomaly no plant names is retired
    Given a seeded anomaly "pulgones" exists
    And a seeded look-alike anomaly "fusarium" exists
    And the following plants exist:
      | name   | anomalies    |
      | Tomato | ["fusarium"] |
    And I use If-Match '"0"'
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalySlug>"
    Then the response status code should be 204
    And the stored anomaly "pulgones" has status "DELETED"
    And GET "/api/v1/anomalies/<anomalySlug>" returns 404
    And a GET admin request to "/api/v1/anomalies/<anomalySlug>" should return status 200

  Scenario: An anomaly named only by a soft-deleted plant is retired and the plant keeps its list
    Given a seeded anomaly "pulgones" exists
    And a soft-deleted plant naming the anomaly "pulgones" exists
    And I use If-Match '"0"'
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalySlug>"
    Then the response status code should be 204
    And the stored anomaly "pulgones" has status "DELETED"
    And the stored plant still names the anomaly "pulgones"

  Scenario: A stale version is reported before the plants naming the anomaly
    Given a seeded anomaly "pulgones" exists
    And the following plants exist:
      | name   | anomalies    |
      | Tomato | ["pulgones"] |
    And I record the current anomaly
    And I use If-Match '"7"'
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalySlug>"
    Then the response status code should be 412
    And response matches OpenAPI contract
    And the anomaly should be unchanged

  Scenario: A missing If-Match is reported before the plants naming the anomaly
    Given a seeded anomaly "pulgones" exists
    And the following plants exist:
      | name   | anomalies    |
      | Tomato | ["pulgones"] |
    And I record the current anomaly
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalySlug>"
    Then the response status code should be 428
    And response matches OpenAPI contract
    And the anomaly should be unchanged

  Scenario: A plant naming an anomaly that cannot be retired keeps saving its list
    Given a seeded anomaly "pulgones" exists
    And a plant naming the anomaly "pulgones" exists
    And I use If-Match '"0"'
    When I send a PATCH admin request to "/api/v1/plants/<plantId>" with body
      """
      { "anomalies": ["pulgones"] }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the response body should contain
      """
      { "anomalies": ["pulgones"] }
      """

  Scenario: Retiring an anomaly with an unknown query parameter is refused
    Given a seeded anomaly "pulgones" exists
    And I record the current anomaly
    And I use If-Match '"0"'
    When I send a DELETE admin request to "/api/v1/anomalies/<anomalySlug>?unknown=1"
    Then the response status code should be 400
    And the response errors should include "unknown"
    And response matches OpenAPI contract
    And the anomaly should be unchanged
