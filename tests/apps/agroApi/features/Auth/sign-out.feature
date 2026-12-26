@auth @sign-out
Feature: Sign out of this device
  In order to leave a browser that others use
  As a user
  I want to close the session of this device

  Background:
    Given an active account exists with email "leave@aa.com"
    And the account "leave@aa.com" has a session "laptop" that is open
    And the account "leave@aa.com" has a session "phone" that is open

  Scenario: The session that signs out is closed and the other one stays open
    Given the requests use the session "laptop"
    When I send a POST logged-in request to "/api/v1/auth/logout" without a body
    Then the response status code should be 204
    And the response body should be empty
    And the response should not have the header "ETag"
    And response matches OpenAPI contract
    And the stored session "laptop" should hold its closing time
    And the session "laptop" should be refused like an invalid token
    And the session "phone" should be served

  Scenario Outline: Signing out of a session that is <state> gets the answer of an invalid token
    Given the account "leave@aa.com" has a session "old" that is <state>
    And the requests use the session "old"
    When I send a POST logged-in request to "/api/v1/auth/logout" without a body
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract
    And the session "laptop" should be served

    Examples:
      | state   |
      | closed  |
      | expired |

  Scenario: Signing out needs a session
    When a POST request to "/api/v1/auth/logout" with body
      """
      {}
      """
    Then the response status code should be 401
    And response matches OpenAPI contract

  Scenario: An unknown field is refused and the session stays open
    Given the requests use the session "laptop"
    When I send a POST logged-in request to "/api/v1/auth/logout" with body
      """
      {
        "sessionId": "another"
      }
      """
    Then the response status code should be 400
    And the response errors should include "sessionId"
    And response matches OpenAPI contract
    And the session "laptop" should be served

  Scenario: An unknown query parameter is refused and the session stays open
    Given the requests use the session "laptop"
    When a POST logged-in request to "/api/v1/auth/logout" with query "all=true" and body
      """
      {}
      """
    Then the response status code should be 400
    And the response errors should include "all"
    And response matches OpenAPI contract
    And the session "laptop" should be served
