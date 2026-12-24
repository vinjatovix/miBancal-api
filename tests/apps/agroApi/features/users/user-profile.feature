@users @user-profile
Feature: User Profile (Identity and Roles Only)
    As a registered gardener
    I want to read my account identity and roles
    So that the platform never exposes or accepts geographic data on my account
    (geographic context now lives on Locations, see /locations)

    Scenario: Retrieve profile exposes identity and roles only, with ETag concurrency
        Given I send a GET user request to "/api/v1/users/profile"
        Then the response status code should be 200
        And the response should have ETag '"0"'
        And the response body should contain
            """
            {
                "roles": ["user"],
                "version": 0
            }
            """
        And the response body should not contain
            """
            {
                "hemisphere": "north"
            }
            """

    Scenario: No browser or intermediary keeps a copy of a profile
        When I send a GET user request to "/api/v1/users/profile"
        Then the response status code should be 200
        And the response header "Cache-Control" should include "no-store"
        And response matches OpenAPI contract

    Scenario: A profile already read is not sent again
        Given I use If-None-Match '"0"'
        When I send a GET user request to "/api/v1/users/profile"
        Then the response status code should be 304
        And the response body should be empty
        And response matches OpenAPI contract

    Scenario: Update profile accepts only an empty body and confirms the version precondition
        Given I send a GET user request to "/api/v1/users/profile"
        Then the response status code should be 200
        And the response should have ETag '"0"'
        When I use If-Match '"0"'
        And I send a PATCH user request to "/api/v1/users/profile" with body
            """
            {}
            """
        Then the response status code should be 200
        And the response should have ETag '"0"'

    Scenario: Update profile rejects any geographic field
        When I use If-Match '"0"'
        And I send a PATCH user request to "/api/v1/users/profile" with body
            """
            {
                "hemisphere": "south"
            }
            """
        Then the response status code should be 400

    Scenario: Enforces optimistic concurrency control with If-Match header
        When I send a PATCH user request to "/api/v1/users/profile" with body
            """
            {}
            """
        Then the response status code should be 428
        When I use If-Match '"999"'
        And I send a PATCH user request to "/api/v1/users/profile" with body
            """
            {}
            """
        Then the response status code should be 412

    Scenario: Issued JWT token payload carries no geographic claims
        Then the user's JWT token payload must not contain any geographic fields

    Scenario: The profile of an account never shows its terms acceptance
        Given an active account exists with email "profile.terms@aa.com" and password "#aD3fe2.0%"
        And an authentication with body
            """
            {
                "email": "profile.terms@aa.com",
                "password": "#aD3fe2.0%"
            }
            """
        When I send a GET logged-in request to "/api/v1/users/profile"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should hold exactly the fields "id,username,email,roles,version"
        And the response body should hold no terms acceptance

    Scenario: A profile request with an unknown query parameter is refused
        When I send a GET user request to "/api/v1/users/profile?unknown=1"
        Then the response status code should be 400
        And the response errors should include "unknown"
        And response matches OpenAPI contract
