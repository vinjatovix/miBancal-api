@auth @refresh-token
Feature: Refresh token
  In order to keep an active session
  As an authenticated user
  I want to refresh my token

  Scenario: Refresh with valid user token
    Given an active account exists with email "refresh@aa.com"
    And a session token for the account "refresh@aa.com"
    When a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 200
    And the response body should include an auth token
    And response matches OpenAPI contract

  Scenario: A session of an account whose email is not validated is refused like an invalid token
    Given a pending account exists with email "refresh.pending@aa.com"
    And a session token for the account "refresh.pending@aa.com"
    When a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

  Scenario: A session of a removed account is refused like an invalid token
    Given an active account exists with email "refresh.removed@aa.com"
    And a session token for the account "refresh.removed@aa.com"
    And the logged-in user is removed from storage
    When a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

  Scenario: Refresh without authentication token
    When a POST request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

  Scenario: Refresh with a body that is not valid JSON
    Given an active account exists with email "refresh.broken@aa.com"
    And a session token for the account "refresh.broken@aa.com"
    When I send a POST logged-in request to "/api/v1/auth/refresh" with the raw body
      """
      {"token":
      """
    Then the response status code should be 400
    And the response errors should include "body"
    And response matches OpenAPI contract

  Scenario: The renewed token names the same session, with its new expiry
    Given an active account exists with email "refresh.same@aa.com"
    And the account "refresh.same@aa.com" has a session "phone" that is open
    And the requests use the session "phone"
    When I send a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 200
    And the auth token in the response should name the session "phone" with a later expiry
    And 1 session should be stored for "refresh.same@aa.com"
    And response matches OpenAPI contract

  Scenario: A closed session cannot be renewed and no other one opens
    Given an active account exists with email "refresh.closed@aa.com"
    And the account "refresh.closed@aa.com" has a session "phone" that is closed
    And the requests use the session "phone"
    When I send a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract
    And 1 session should be stored for "refresh.closed@aa.com"
    And the stored session "phone" should be unchanged

  Scenario: A token that names no session cannot be renewed
    Given an active account exists with email "refresh.old@aa.com"
    And the account "refresh.old@aa.com" has a token "old" that names no session
    And the requests use the session "old"
    When I send a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract
    And 0 sessions should be stored for "refresh.old@aa.com"

  Scenario: A session that already reaches its 30 days is served until then and cannot be renewed
    Given an active account exists with email "refresh.limit@aa.com"
    And the account "refresh.limit@aa.com" has a session "phone" that is almost 30 days old
    And the requests use the session "phone"
    When I send a POST logged-in request to "/api/v1/auth/refresh" with body
      """
      {}
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract
    And the stored session "phone" should be unchanged
    And the session "phone" should be served
