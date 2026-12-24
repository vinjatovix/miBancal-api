@health
Feature: Api Health Check
  In order to verify the application's availability
  As a health check client
  I want check the API status

  Scenario: Performing a health check
    Given a GET request to "/api/v1/health"
    Then the response status code should be 200
    Then the response body should contain
      """
      {
        "status": "OK"
      }
      """
    And response matches OpenAPI contract


  # The test-only error route is not part of the OpenAPI contract, so this
  # scenario has no contract assertion.
  Scenario: Performing a error check
    Given a GET request to "/api/v1/error"
    Then the response status code should be 418
    Then the response body should be
      """
      {
        "message": "Forced error for testing"
      }
      """

  Scenario: A health check with a body that is not valid JSON is refused
    When I send a GET request to "/api/v1/health" with the raw body
      """
      {"status":
      """
    Then the response status code should be 400
    And the response errors should include "body"
    And response matches OpenAPI contract
