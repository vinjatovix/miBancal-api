@auth @sign-out-all
Feature: Sign out of all devices
  In order to put out whoever holds a lost phone
  As a user
  I want to close every session of my account at once

  Background:
    Given an active account exists with email "lost@aa.com" and password "#aD3fe2.0%"
    And the account "lost@aa.com" has a session "laptop" that is open
    And the account "lost@aa.com" has a session "phone" that is open
    And the account "lost@aa.com" has a session "tablet" that is open

  Scenario: Every session of the account is closed and those of others stay open
    Given an active account exists with email "neighbor@aa.com"
    And the account "neighbor@aa.com" has a session "neighbor phone" that is open
    And the requests use the session "laptop"
    When I send a POST logged-in request to "/api/v1/auth/logout/all" without a body
    Then the response status code should be 204
    And the response body should be empty
    And the response should not have the header "ETag"
    And response matches OpenAPI contract
    And the session "laptop" should be refused like an invalid token
    And the session "phone" should be refused like an invalid token
    And the session "tablet" should be refused like an invalid token
    And the session "neighbor phone" should be served
    And the account "lost@aa.com" should log in with password "#aD3fe2.0%"

  Scenario: A new sign-in after closing every session is served
    Given every session of "lost@aa.com" was closed at once
    And an authentication with body
      """
      {
        "email": "lost@aa.com",
        "password": "#aD3fe2.0%"
      }
      """
    When I send a GET logged-in request to "/api/v1/users/profile"
    Then the response status code should be 200
    And the session "phone" should be refused like an invalid token

  Scenario: An account that only signs in with Google can close every session
    Given a Google-only account with Google identity "google-sub-lost" exists with email "google.lost@aa.com" and a password reset token
    And the account "google.lost@aa.com" has a session "google phone" that is open
    And the requests use the session "google phone"
    When I send a POST logged-in request to "/api/v1/auth/logout/all" without a body
    Then the response status code should be 204
    And the session "google phone" should be refused like an invalid token

  Scenario: Closing every session from a closed one gets the answer of an invalid token
    Given the account "lost@aa.com" has a session "old" that is closed
    And the requests use the session "old"
    When I send a POST logged-in request to "/api/v1/auth/logout/all" without a body
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract
    And the session "laptop" should be served

  Scenario: An unknown field is refused and every session stays open
    Given the requests use the session "laptop"
    When I send a POST logged-in request to "/api/v1/auth/logout/all" with body
      """
      {
        "password": "#aD3fe2.0%"
      }
      """
    Then the response status code should be 400
    And the response errors should include "password"
    And response matches OpenAPI contract
    And the session "laptop" should be served
    And the session "phone" should be served
