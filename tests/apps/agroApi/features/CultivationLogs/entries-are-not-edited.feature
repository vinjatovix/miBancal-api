@cultivation-log
Feature: The cultivation log stays a record of facts
  As a gardener
  I want no one to rewrite an entry
  So that I can trust what my log says

  Scenario Outline: A <method> request finds no route and changes nothing
    Given the cultivation log of the user holds:
      | name  |
      | entry |
    When I send a <method> user request to "/api/v1/cultivation-log-entries/<entry>" with body
      """
      { "notes": "Rewritten" }
      """
    Then the response status code should be 404
    And the response content type should be JSON
    And the response body should hold exactly the fields "message"
    And the response body should not echo "Cannot"
    And the cultivation log should be unchanged since it was seeded

    Examples:
      | method |
      | PATCH  |
      | PUT    |
