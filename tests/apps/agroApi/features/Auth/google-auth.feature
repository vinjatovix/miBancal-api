@auth @google-auth
Feature: Authenticate with Google
  In order to sign in with Google
  As a user
  I want to authenticate using a Google id token

  Scenario: Authenticate a new user with a valid Google token
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-001|google.new%40aa.com|true|Google%20New",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    Then the response body should include an auth token
    And response matches OpenAPI contract

  Scenario: A new Google account is validated, linked to Google, without password and with the user role
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-new-002|google.fresh%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the response body should include an auth token
    And response matches OpenAPI contract
    And the stored user "google.fresh@aa.com" should be a Google account with identity "google-sub-new-002"
    And no email should have been sent

  Scenario: A new Google account gets another username when the derived one is taken
    Given a user exists with username "anau"
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-ana|ana%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the response body should include an auth token
    And response matches OpenAPI contract
    And the stored user "ana@aa.com" should have a username starting with "anau" other than it

  Scenario: Two simultaneous first Google sign-ins of the same person share one account
    When I send 2 concurrent anonymous POST requests to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-twice|google.twice%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then all responses should have status 200
    And response matches OpenAPI contract
    And 1 user should be stored with email "google.twice@aa.com"

  Scenario: A Google session token works like the token of a password login
    Given an active account exists with email "google.claims.local@aa.com" and password "#aD3fe2.0%"
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-claims|google.claims%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the auth token in the response should be accepted by the token refresh
    And the auth token in the response should have the claims and lifetime of a password login of "google.claims.local@aa.com" with password "#aD3fe2.0%"

  Scenario: A returning Google user whose Google email changed reaches the same account
    Given an account linked to Google identity "google-sub-returning" exists with email "google.old@aa.com"
    And the stored user "google.old@aa.com" is recorded
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-returning|google.new%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the auth token in the response should identify the account seeded with email "google.old@aa.com"
    And the stored user "google.old@aa.com" should be unchanged
    And 0 users should be stored with email "google.new@aa.com"
    And no email should have been sent

  Scenario: Google sign-in secures a pending account: its password stops working
    Given a pending account exists with email "google.pending@aa.com" and password "#aD3fe2.0%"
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-pending|google.pending%40aa.com|true|Google%20Pending",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the response body should include an auth token
    And response matches OpenAPI contract
    And the stored user "google.pending@aa.com" should be validated
    And the stored user "google.pending@aa.com" should have no password
    And the account "google.pending@aa.com" should not log in with password "#aD3fe2.0%"
    And no email should have been sent

  Scenario: Google sign-in links an active account, which keeps its password
    Given an active account exists with email "google.link@aa.com" and password "#aD3fe2.0%"
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-link-001|google.link%40aa.com|true|Google%20Linked",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the response body should include an auth token
    And response matches OpenAPI contract
    And the account "google.link@aa.com" should log in with password "#aD3fe2.0%"
    And 1 email should have been sent to "google.link@aa.com"
    And the last email to "google.link@aa.com" should have subject "Se ha vinculado Google a tu cuenta"

  Scenario: An account already linked to Google changes nothing
    Given an account linked to Google identity "google-sub-linked" exists with email "google.linked@aa.com"
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-linked|google.linked%40aa.com|true|Google%20Linked",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And the response body should include an auth token
    And response matches OpenAPI contract
    And no email should have been sent

  Scenario: An email linked to another Google identity is refused
    Given an account linked to Google identity "google-sub-owner" exists with email "google.owned@aa.com"
    And the stored user "google.owned@aa.com" is recorded
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-intruder|google.owned%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 401
    And the response body should be
      """
      {
        "message": "Invalid Google token"
      }
      """
    And response matches OpenAPI contract
    And the stored user "google.owned@aa.com" should be unchanged

  Scenario: Google public keys cannot be fetched
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google-unavailable",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 503
    And the response body should be
      """
      {
        "message": "Google sign-in is temporarily unavailable"
      }
      """
    And response matches OpenAPI contract

  Scenario: Invalid Google token
    Given a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "invalid-google-token",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 401
    Then the response body should be
      """
      {
        "message": "Invalid Google token"
      }
      """
    And response matches OpenAPI contract

  Scenario: Google token with unverified email
    Given a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-777|google.unverified%40aa.com|false|Google%20Unverified",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 401
    Then the response body should be
      """
      {
        "message": "Invalid Google token"
      }
      """
    And response matches OpenAPI contract

  Scenario: idToken with the wrong type
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": 123,
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 400
    And the response errors should include "idToken"
    And response matches OpenAPI contract

  Scenario: Unknown body field
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "invalid-google-token",
        "extra": true,
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 400
    And the response body matches "Unknown field" for field "errors.extra"
    And response matches OpenAPI contract

  Scenario: Empty body
    When a POST request to "/api/v1/auth/google" with body
      """
      {}
      """
    Then the response status code should be 400
    And the response errors should include "idToken"
    And the response errors should include "acceptedTermsVersion"
    And response matches OpenAPI contract

  Scenario: A first Google sign-in records the accepted terms at the creation of the account
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-terms|google.terms%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored user "google.terms@aa.com" should hold the terms acceptance "2026-12-01" made at its creation
    And the auth token in the response should carry no terms acceptance

  Scenario: Linking Google to an account keeps its terms acceptance
    Given an active account exists with email "google.terms.link@aa.com"
    And the stored user "google.terms.link@aa.com" is recorded
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-terms-link|google.terms.link%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored user "google.terms.link@aa.com" should keep Google identity "google-sub-terms-link"
    And the stored user "google.terms.link@aa.com" should keep the recorded terms acceptance

  Scenario: Linking Google to an account without terms acceptance records none
    Given an active account without terms acceptance exists with email "google.terms.legacy@aa.com"
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-terms-legacy|google.terms.legacy%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored user "google.terms.legacy@aa.com" should keep Google identity "google-sub-terms-legacy"
    And the stored user "google.terms.legacy@aa.com" should hold no terms acceptance

  Scenario: A returning Google user with a recorded acceptance changes nothing
    Given an account linked to Google identity "google-sub-terms-back" exists with email "google.terms.back@aa.com"
    And the stored user "google.terms.back@aa.com" is recorded
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-terms-back|google.terms.back%40aa.com|true",
        "acceptedTermsVersion": "2026-12-01"
      }
      """
    Then the response status code should be 200
    And response matches OpenAPI contract
    And the stored user "google.terms.back@aa.com" should be unchanged

  Scenario: A terms version other than the current one is refused before Google is contacted
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-terms-old|google.terms.old%40aa.com|true",
        "acceptedTermsVersion": "2026-06-01"
      }
      """
    Then the response status code should be 400
    And the response body should be
      """
      {
        "message": "The accepted terms version is not the current one"
      }
      """
    And response matches OpenAPI contract
    And 0 users should be stored with email "google.terms.old@aa.com"
    And the Google provider should not have been contacted

  Scenario: A wrong terms version is refused for a known Google identity and nothing changes
    Given an account linked to Google identity "google-sub-terms-known" exists with email "google.terms.known@aa.com"
    And the stored user "google.terms.known@aa.com" is recorded
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-terms-known|google.terms.known%40aa.com|true",
        "acceptedTermsVersion": "2026-06-01"
      }
      """
    Then the response status code should be 400
    And response matches OpenAPI contract
    And the stored user "google.terms.known@aa.com" should be unchanged
    And the Google provider should not have been contacted

  Scenario: A missing terms version is refused before Google is contacted
    When a POST request to "/api/v1/auth/google" with body
      """
      {
        "idToken": "test-google|google-sub-terms-none|google.terms.none%40aa.com|true"
      }
      """
    Then the response status code should be 400
    And the response errors should include "acceptedTermsVersion"
    And response matches OpenAPI contract
    And 0 users should be stored with email "google.terms.none@aa.com"
    And the Google provider should not have been contacted
