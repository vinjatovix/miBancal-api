@unknown-paths
Feature: Clients that sweep paths the API does not serve
  As the owner of the API
  I want to refuse a client that tries many paths that do not exist
  So that it leaves few lines in the log and does not stop a gardener

  # The count of an address outlives the scenario, so each one has its own.

  Background:
    Given the request limits are on

  # Unknown paths cannot be listed in the OpenAPI contract, so this scenario
  # has no contract assertion.
  Scenario: An address is refused after ten unknown paths
    When the address "198.51.100.1" asks for 10 unknown paths and then for "/one-more"
    Then the response status code should be 429
    And the response content type should be JSON
    And the response body should hold exactly the fields "message"

  Scenario: The web application still works at a refused address
    When the address "198.51.100.2" asks for 10 unknown paths and then for "/api/v1/plants" from origin "http://localhost:3377"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: A client that is not the web application is refused everywhere
    When the address "198.51.100.3" asks for 10 unknown paths and then for "/api/v1/plants"
    Then the response status code should be 429
    And response matches OpenAPI contract

  # Unknown paths cannot be listed in the OpenAPI contract, so this scenario
  # has no contract assertion.
  Scenario: Requests that the API serves do not use the limit
    When the address "198.51.100.5" asks 11 times for "/api/v1/plants" and then for "/one-more"
    Then the response status code should be 404
    And the response content type should be JSON

  Scenario: The health check still works at a refused address
    When the address "198.51.100.4" asks for 10 unknown paths and then for "/api/v1/health"
    Then the response status code should be 200
    And response matches OpenAPI contract
