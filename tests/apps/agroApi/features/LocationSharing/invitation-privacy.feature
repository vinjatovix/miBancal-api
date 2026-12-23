@locations
Feature: What an invitation tells the owner of a location
    As a person with or without an account
    I want nobody to learn from an invitation whether I am registered
    So that my use of the application stays private

    Background:
        Given the gardener "lucia" has an activated account
        And the gardener "lucia" has a location named "Huerta"

    Scenario Outline: The answer is the same when the email has <state>
        Given the email "guest@seeded.com" has <state> for the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "guest@seeded.com" }
            """
        Then the response status code should be 202
        And the response body should hold exactly the fields "id, email, sentAt, expiresAt, notice"
        And the response body matches "guest@seeded.com" for field "email"
        And the response body matches "The invitation only arrives if this email has an active account." for field "notice"
        And the response should not have an ETag
        And the location "Huerta" should have 1 stored invited email
        And the invited email "guest@seeded.com" of the location "Huerta" should have been sent just now
        And <emails> emails should have been sent to "guest@seeded.com"
        And response matches OpenAPI contract

        Examples:
            | state                                  | emails |
            | an active account                      | 1      |
            | an account that is not activated       | 0      |
            | an account that asked to be deleted    | 0      |
            | no account                             | 0      |
            | a pending invitation                   | 0      |
            | a declined invitation                  | 1      |
            | an earlier request without an account  | 0      |
            | an expired invitation                  | 1      |

    Scenario: The list of the owner tells nothing apart
        Given the email "answering@seeded.com" has a pending invitation for the location "Huerta"
        And the email "declining@seeded.com" has a declined invitation for the location "Huerta"
        And the email "unknown@seeded.com" has an earlier request without an account for the location "Huerta"
        And the email "late@seeded.com" has an expired invitation for the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/invited-emails"
        Then the response status code should be 200
        And the listed "email" should be exactly "answering@seeded.com, declining@seeded.com, unknown@seeded.com" in any order
        And each item should hold exactly the fields "id, email, sentAt, expiresAt"
        And the response should not have an ETag
        And response matches OpenAPI contract

    Scenario Outline: A malformed request is refused first and does not count
        Given the gardener "lucia" asked for 9 invitations 1 hour ago
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            <body>
            """
        Then the response status code should be 400
        And the gardener "lucia" should have 9 counted invitation requests
        And response matches OpenAPI contract

        Examples:
            | body                                                    |
            | {}                                                      |
            | { "email": "not an email" }                             |
            | { "email": "guest@seeded.com", "permission": "editor" } |

    Scenario: A malformed request is refused before looking for the location
        Given the gardener "marta" has an activated account
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "not an email" }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract

    Scenario: A stranger does not find the location, whatever their own limit
        Given the gardener "marta" has an activated account
        And the gardener "marta" asked for 10 invitations 1 hour ago
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "guest@seeded.com" }
            """
        Then the response status code should be 404
        And the location "Huerta" should have 0 stored invited emails
        And response matches OpenAPI contract

    Scenario: An editor cannot invite and the attempt does not count
        Given the gardener "marta" has an activated account
        And the gardener "marta" edits the location "Huerta"
        And the gardener "marta" asked for 10 invitations 1 hour ago
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "guest@seeded.com" }
            """
        Then the response status code should be 403
        And the gardener "marta" should have 10 counted invitation requests
        And the location "Huerta" should have 0 stored invited emails
        And response matches OpenAPI contract

    Scenario: An editor cannot read the invited emails
        Given the gardener "marta" has an activated account
        And the gardener "marta" edits the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/invited-emails"
        Then the response status code should be 403
        And response matches OpenAPI contract

    Scenario: A former editor cannot invite and the attempt does not count
        Given the gardener "andres" has an activated account
        And the gardener "andres" no longer edits the location "Huerta"
        And the gardener "andres" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "guest@seeded.com" }
            """
        Then the response status code should be 404
        And the gardener "andres" should have 0 counted invitation requests
        And the location "Huerta" should have 0 stored invited emails
        And response matches OpenAPI contract

    Scenario: A former editor cannot read the invited emails
        Given the gardener "andres" has an activated account
        And the gardener "andres" no longer edits the location "Huerta"
        And the gardener "andres" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/invited-emails"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: A stranger cannot read the invited emails
        Given the gardener "nora" has an activated account
        And the gardener "nora" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/invited-emails"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: The limit of requests is refused before looking at the email
        Given the gardener "lucia" asked for 10 invitations 23 hours ago
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "lucia@seeded.com" }
            """
        Then the response status code should be 429
        And the location "Huerta" should have 0 stored invited emails
        And response matches OpenAPI contract

    Scenario: A request made 24 hours ago no longer counts
        Given the gardener "lucia" asked for 1 invitation 24 hours ago
        And the gardener "lucia" asked for 9 invitations 1 hour ago
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "guest@seeded.com" }
            """
        Then the response status code should be 202
        And response matches OpenAPI contract

    Scenario Outline: The email <email> is refused before the limit of editors, and the request counts
        Given 10 other gardeners edit the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "<email>" }
            """
        Then the response status code should be 400
        And the gardener "lucia" should have 1 counted invitation request
        And the location "Huerta" should have 0 stored invited emails
        And response matches OpenAPI contract

        Examples:
            | email                |
            | lucia@seeded.com     |
            | guest@mailinator.com |

    Scenario: A current editor is refused before the limit of editors, and the request counts
        Given 10 other gardeners edit the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "editor-1@seeded.com" }
            """
        Then the response status code should be 409
        And the response body should contain
            """
            { "errors": { "conflictType": "alreadyEditor" } }
            """
        And the gardener "lucia" should have 1 counted invitation request
        And the location "Huerta" should have 0 stored invited emails
        And response matches OpenAPI contract

    Scenario Outline: A location with 10 editors refuses the email <email>, and the request counts
        Given the gardener "marta" has an activated account
        And 10 other gardeners edit the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "<email>" }
            """
        Then the response status code should be 409
        And the response body should contain
            """
            { "errors": { "conflictType": "editorLimitReached" } }
            """
        And the gardener "lucia" should have 1 counted invitation request
        And the location "Huerta" should have 0 stored invited emails
        And response matches OpenAPI contract

        Examples:
            | email              |
            | marta@seeded.com   |
            | unknown@seeded.com |
