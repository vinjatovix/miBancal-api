@unknown-paths
Feature: Paths the API does not serve
  As a client of the API
  I want a path the API does not serve to answer with the API's JSON error
  So that every answer has the same shape and names no framework

  # Unknown paths cannot be listed in the OpenAPI contract, so these scenarios
  # have no contract assertion.

  Scenario Outline: A GET request to <path> gets the JSON not found error
    When I send a GET request to "<path>"
    Then the response status code should be 404
    And the response content type should be JSON
    And the response body should hold exactly the fields "message"
    And the response body should not echo "Cannot"
    And the response should not have the header "X-Powered-By"
    And the request log should label the request with the route "unmatched"

    Examples:
      | path                      |
      | /                         |
      | /.env                     |
      | /wp-admin                 |
      | /api/v1/no-such-resource  |
      | /api/v9/plants            |
      | /docs/.env                |
      | /docs/phpinfo.php         |
      | /docs/package.json        |

  Scenario: The documentation page is still served
    When I send a GET request to "/docs/"
    Then the response status code should be 200

  Scenario: A POST request to an unknown path gets the JSON not found error
    When I send a POST request to "/api/v1/no-such-resource" with body
      """
      {}
      """
    Then the response status code should be 404
    And the response content type should be JSON
    And the response body should hold exactly the fields "message"
    And the response body should not echo "Cannot"
    And the response should not have the header "X-Powered-By"
    And the request log should label the request with the route "unmatched"

  Scenario: A DELETE request to an unknown path gets the JSON not found error
    When I send a DELETE request to "/wp-admin"
    Then the response status code should be 404
    And the response content type should be JSON
    And the response body should hold exactly the fields "message"
    And the response body should not echo "Cannot"
    And the response should not have the header "X-Powered-By"
    And the request log should label the request with the route "unmatched"
