@auth @sessions
Feature: Sessions
  In order to decide who works in my account
  As a user
  I want each request to be checked against my stored sessions

  Background:
    Given an active account exists with email "session@aa.com" and password "#aD3fe2.0%"

  Scenario: A sign-in with a password opens one session, which its token names
    When a POST request to "/api/v1/auth/login" with body
      """
      {
        "email": "session@aa.com",
        "password": "#aD3fe2.0%"
      }
      """
    Then the response status code should be 200
    And the auth token in the response should name the only session stored for "session@aa.com"
    And response matches OpenAPI contract

  Scenario: A sign-in with Google opens one session, which its token names
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-session|google.session%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the auth token in the response should name the only session stored for "google.session@aa.com"

  Scenario: A sign-in with GitHub opens one session, which its token names
    When a POST request to "/api/v1/auth/github" with body
      """
      {
        "code": "test-github|4000149|github.session%40aa.com",
        "codeVerifier": "pkce-session",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the auth token in the response should name the only session stored for "github.session@aa.com"

  Scenario: A refused sign-in opens no session
    When a POST request to "/api/v1/auth/login" with body
      """
      {
        "email": "session@aa.com",
        "password": "Wr0ngPassword!"
      }
      """
    Then the response status code should be 401
    And 0 sessions should be stored for "session@aa.com"

  Scenario: A second sign-in keeps the first session open
    Given the account "session@aa.com" has a session "phone" that is open
    When a POST request to "/api/v1/auth/login" with body
      """
      {
        "email": "session@aa.com",
        "password": "#aD3fe2.0%"
      }
      """
    Then the response status code should be 200
    And 2 sessions should be stored for "session@aa.com"
    And the session "phone" should be served

  Scenario: Linking Google to an account keeps its open session
    Given the account "session@aa.com" has a session "phone" that is open
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-link|session%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the stored user "session@aa.com" should keep Google identity "google-sub-link"
    And the session "phone" should be served

  Scenario Outline: A session that is <state> is refused like an invalid token
    Given the account "session@aa.com" has a session "phone" that is <state>
    And the requests use the session "phone"
    When I send a GET logged-in request to "/api/v1/users/profile"
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

    Examples:
      | state       |
      | closed      |
      | expired     |
      | 30 days old |

  Scenario Outline: A token <token> is refused like an invalid token
    Given the account "session@aa.com" has a token "copied" <token>
    And the requests use the session "copied"
    When I send a GET logged-in request to "/api/v1/users/profile"
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

    Examples:
      | token                              |
      | of a session that is not stored    |
      | of a session of another account    |
      | that names no session              |

  Scenario: A closed session is refused on a catalog read that needs no sign-in
    Given the account "session@aa.com" has a session "phone" that is closed
    And the requests use the session "phone"
    When I send a GET logged-in request to "/api/v1/plants"
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid token"
      }
      """
    And response matches OpenAPI contract

  Scenario Outline: A stored session that cannot be read is a server error and never a sign-out on <route>
    Given the account "session@aa.com" has a session "phone" that is open
    And the stored session "phone" cannot be read
    And the requests use the session "phone"
    When I send a GET logged-in request to "<route>"
    Then the response status code should be 500
    And response matches OpenAPI contract

    Examples:
      | route                 |
      | /api/v1/users/profile |
      | /api/v1/plants        |

  Scenario: The same catalog read is served without a token
    When I send a GET request to "/api/v1/plants"
    Then the response status code should be 200
    And response matches OpenAPI contract

  Scenario: Expired sessions are removed by themselves and those of an account are found by an index
    When the indexes of the migrated "user_sessions" collection are read
    Then the index "user_sessions_expiresAt_ttl" should remove documents at the instant of their "expiresAt"
    And the index "user_sessions_userId" should cover the field "userId"
