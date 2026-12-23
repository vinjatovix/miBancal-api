@locations
Feature: Inviting someone to a location
    As the owner of a garden
    I want to invite another gardener by email and have them answer
    So that we can both work in it from our own accounts

    Background:
        Given the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "lucia" has a location named "Huerta"

    Scenario: The owner invites a gardener with an active account
        Given the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "marta@seeded.com" }
            """
        Then the response status code should be 202
        And the gardener "marta" should hold 1 pending invitation to the location "Huerta"
        And 1 email should have been sent to "marta@seeded.com"
        And the last email to "marta@seeded.com" should have subject "Te han invitado a una huerta en MiBancal"
        And the last email to "marta@seeded.com" should contain "lucia"
        And the last email to "marta@seeded.com" should contain "Huerta"
        And the last email to "marta@seeded.com" should contain "/invitations"
        And response matches OpenAPI contract

    Scenario: The invited gardener finds the invitation in their account
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/location-invitations"
        Then the response status code should be 200
        And each item should hold exactly the fields "id, locationName, invitedBy, sentAt, expiresAt"
        And every item should match:
            | field        | operator | value    |
            | id           | eq       | <Oferta> |
            | locationName | eq       | Huerta   |
            | invitedBy    | eq       | lucia    |
        And response matches OpenAPI contract

    Scenario: Accepting an invitation makes the gardener an editor
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/accept" with body
            """
            {}
            """
        Then the response status code should be 200
        And the response body should hold exactly the fields "locationId, permission, since"
        And the response body should contain
            """
            { "locationId": "<Huerta>", "permission": "editor" }
            """
        And the response should not have an ETag
        And the location "Huerta" should have 1 stored editor
        And the location "Huerta" should have 0 stored invited emails
        And a GET logged-in request to "/api/v1/locations/<Huerta>" should return status 200
        And response matches OpenAPI contract

    Scenario: An accepted email is no longer in the list of the owner
        Given the location "Huerta" invited "someone@seeded.com", which has no account
        And the gardener "marta" edits the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/invited-emails"
        Then the response status code should be 200
        And the listed "email" should be "someone@seeded.com"
        And response matches OpenAPI contract

    Scenario: The location does not exist for a gardener who has not answered
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Declining an invitation gives no access and keeps the entry of the owner
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/decline" with body
            """
            {}
            """
        Then the response status code should be 204
        And the invitation "Oferta" should be stored as declined
        And the location "Huerta" should have 0 stored editors
        And the location "Huerta" should have 1 stored invited email
        And response matches OpenAPI contract

    Scenario Outline: A gardener can no longer <answer> an invitation that is <state>
        Given the gardener "marta" has a <state> invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/<answer>" with body
            """
            {}
            """
        Then the response status code should be 404
        And the location "Huerta" should have 0 stored editors
        And response matches OpenAPI contract

        Examples:
            | state    | answer  |
            | expired  | accept  |
            | expired  | decline |
            | declined | accept  |
            | declined | decline |

    Scenario Outline: A gardener can no longer <answer> a withdrawn invitation
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the invitation "Oferta" was withdrawn
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/<answer>" with body
            """
            {}
            """
        Then the response status code should be 404
        And the location "Huerta" should have 0 stored editors
        And response matches OpenAPI contract

        Examples:
            | answer  |
            | accept  |
            | decline |

    Scenario Outline: A gardener cannot <answer> again an invitation they accepted
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "marta" accepted the invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/<answer>" with body
            """
            {}
            """
        Then the response status code should be 404
        And the location "Huerta" should have 1 stored editor
        And response matches OpenAPI contract

        Examples:
            | answer  |
            | accept  |
            | decline |

    Scenario Outline: An invitation does not exist for a gardener who tries to <answer> it for another one
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "andres" has an activated account
        And the gardener "andres" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/<answer>" with body
            """
            {}
            """
        Then the response status code should be 404
        And the invitation "Oferta" should be stored as pending
        And the location "Huerta" should have 0 stored editors
        And response matches OpenAPI contract

        Examples:
            | answer  |
            | accept  |
            | decline |

    Scenario: The invitations of another gardener are not listed
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "andres" has an activated account
        And the gardener "andres" is signed in
        When I send a GET logged-in request to "/api/v1/location-invitations"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

    Scenario Outline: An invitation that is <state> is not listed
        Given the gardener "marta" has a <state> invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/location-invitations"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        Examples:
            | state    |
            | expired  |
            | declined |

    Scenario: An account that asked to be deleted has no invitations
        Given the gardener "carla" has an account and asked to be deleted
        And the gardener "carla" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "carla" is signed in
        When I send a GET logged-in request to "/api/v1/location-invitations"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

    Scenario: An account that asked to be deleted cannot accept an invitation
        Given the gardener "carla" has an account and asked to be deleted
        And the gardener "carla" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "carla" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/accept" with body
            """
            {}
            """
        Then the response status code should be 404
        And the location "Huerta" should have 0 stored editors
        And response matches OpenAPI contract

    Scenario: An account activated after the request has no invitation
        Given the location "Huerta" invited "andres@seeded.com", which has no account
        And the gardener "andres" has an activated account
        And the gardener "andres" is signed in
        When I send a GET logged-in request to "/api/v1/location-invitations"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

    Scenario: Inviting again a gardener who has not answered renews the same invitation without an email
        Given the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "marta@seeded.com" }
            """
        Then the response status code should be 202
        And the invitation "Oferta" should be stored as pending
        And the location "Huerta" should have 1 stored invited email
        And the invited email "marta@seeded.com" of the location "Huerta" should have been sent just now
        And no email should have been sent
        And response matches OpenAPI contract

    Scenario: Inviting again a gardener who declined creates a new invitation with its email
        Given the gardener "marta" has a declined invitation "Oferta" to the location "Huerta"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/locations/<Huerta>/invited-emails" with body
            """
            { "email": "marta@seeded.com" }
            """
        Then the response status code should be 202
        And the gardener "marta" should hold 1 pending invitation to the location "Huerta"
        And the location "Huerta" should have 1 stored invited email
        And the invited email "marta@seeded.com" of the location "Huerta" should have been sent just now
        And 1 email should have been sent to "marta@seeded.com"
        And response matches OpenAPI contract

    Scenario: A location with 10 editors refuses another one and keeps the invitation
        Given 10 other gardeners edit the location "Huerta"
        And the gardener "marta" has a pending invitation "Oferta" to the location "Huerta"
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/location-invitations/<Oferta>/accept" with body
            """
            {}
            """
        Then the response status code should be 409
        And the response body should contain
            """
            { "errors": { "conflictType": "editorLimitReached" } }
            """
        And the invitation "Oferta" should be stored as pending
        And the location "Huerta" should have 10 stored editors
        And response matches OpenAPI contract
