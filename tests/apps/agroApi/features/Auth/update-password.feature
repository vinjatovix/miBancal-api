@auth @update-password
Feature: Update Password
  In order to use the application
  As a user
  I want to be able to update my password

  Background:
    Given an active account exists with email "update@password.com" and password "#aD3fe2.0%"

  Scenario: Login with valid credentials
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    And a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "#aD3fe2.0%",
        "password": "Sup3rSecretPassword!",
        "repeatPassword": "Sup3rSecretPassword!"
      }
      """
    Then the response status code should be 200
    And the response body should be
      """
      {
        "message": "User updated successfully"
      }
      """
    And response matches OpenAPI contract

  Scenario: Fail when old password is incorrect
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    And a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "Wr0ngPassw0rd!",
        "password": "Sup3rSecretPassword!",
        "repeatPassword": "Sup3rSecretPassword!"
      }
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid credentials"
      }
      """
    And response matches OpenAPI contract

  Scenario: Fail when repeat password does not match
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    And a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "#aD3fe2.0%",
        "password": "Sup3rSecretPassword!",
        "repeatPassword": "Sup3rSecretPassword2!"
      }
      """
    Then the response status code should be 400
    And the response body matches "Passwords do not match" for field "errors.repeatPassword"
    And response matches OpenAPI contract

  Scenario: Fail when new password equals old password
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    And a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "#aD3fe2.0%",
        "password": "#aD3fe2.0%",
        "repeatPassword": "#aD3fe2.0%"
      }
      """
    Then the response status code should be 400
    And the response body should be
      """
      {
        "message": "New password must be different from old password"
      }
      """
    And response matches OpenAPI contract

  Scenario: The session of a removed account gets the answer of an invalid token
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    And the logged-in user is removed from storage
    And a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "#aD3fe2.0%",
        "password": "Sup3rSecretPassword!",
        "repeatPassword": "Sup3rSecretPassword!"
      }
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

  Scenario: Fail with an unknown body field
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    When a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "#aD3fe2.0%",
        "password": "Sup3rSecretPassword!",
        "repeatPassword": "Sup3rSecretPassword!",
        "username": "hacker"
      }
      """
    Then the response status code should be 400
    And the response body matches "Unknown field" for field "errors.username"
    And response matches OpenAPI contract

  Scenario: Fail with an empty body
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    When a POST logged-in request to "/api/v1/auth/update" with body
      """
      {}
      """
    Then the response status code should be 400
    And the response errors should include "password"
    And the response errors should include "repeatPassword"
    And the response errors should include "oldPassword"
    And response matches OpenAPI contract

  Scenario: Fail with a weak new password
    Given an authentication with body
      """
      {
        "email": "update@password.com",
        "password": "#aD3fe2.0%"
      }
      """
    When a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "#aD3fe2.0%",
        "password": "Abcde1!",
        "repeatPassword": "Abcde1!"
      }
      """
    Then the response status code should be 400
    And the response body should not echo "Abcde1!"
    And response matches OpenAPI contract

  Scenario: Changing the password closes the other sessions of the account and keeps the current one
    Given the account "update@password.com" has a session "laptop" that is open
    And the account "update@password.com" has a session "stolen" that is open
    And an active account exists with email "neighbor@password.com"
    And the account "neighbor@password.com" has a session "neighbor phone" that is open
    And the requests use the session "laptop"
    When I send a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "#aD3fe2.0%",
        "password": "Sup3rSecretPassword!",
        "repeatPassword": "Sup3rSecretPassword!"
      }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the session "laptop" should be served
    And the session "stolen" should be refused like an invalid token
    And the session "neighbor phone" should be served

  Scenario: A wrong old password closes no session
    Given the account "update@password.com" has a session "laptop" that is open
    And the account "update@password.com" has a session "phone" that is open
    And the requests use the session "laptop"
    When I send a POST logged-in request to "/api/v1/auth/update" with body
      """
      {
        "oldPassword": "Wr0ngPassword!",
        "password": "Sup3rSecretPassword!",
        "repeatPassword": "Sup3rSecretPassword!"
      }
      """
    Then the response status code should be 401
    And response matches OpenAPI contract
    And the session "laptop" should be served
    And the session "phone" should be served
