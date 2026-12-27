@locations
Feature: End the access to a shared location
    As the owner of a garden
    I want to see who can edit it and take any access back
    So that sharing it is never forever

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "andres" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the gardener "marta" edits the location "Huerta"
        And the gardener "andres" no longer edits the location "Huerta"

    Scenario: The owner sees the person who accepted
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/editors"
        Then the response status code should be 200
        And the listed "username" should be "marta"
        And each item should hold exactly the fields "id, username, since"
        And the response should not have an ETag
        And response matches OpenAPI contract

    Scenario Outline: <gardener> cannot see the editors
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/editors"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | gardener | status |
            | marta    | 403    |
            | andres   | 404    |
            | nora     | 404    |

    Scenario: The owner revokes an editor
        Given the access of "marta" to the location "Huerta" is named "acceso"
        And the gardener "lucia" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/editors/<acceso>"
        Then the response status code should be 204
        And the location "Huerta" should have 0 stored editors

    Scenario Outline: <gardener> cannot revoke an editor
        Given the access of "marta" to the location "Huerta" is named "acceso"
        And the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/editors/<acceso>"
        Then the response status code should be <status>
        And the location "Huerta" should have 1 stored editor
        And response matches OpenAPI contract

        Examples:
            | gardener | status |
            | marta    | 403    |
            | andres   | 404    |
            | nora     | 404    |

    Scenario Outline: Revoking <what> answers <status>
        Given the gardener "lucia" has a location named "Otra"
        And the gardener "nora" edits the location "Otra"
        And the access of "nora" to the location "Otra" is named "ajeno"
        And the gardener "lucia" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/editors/<editor>"
        Then the response status code should be <status>
        And the location "Huerta" should have 1 stored editor
        And the location "Otra" should have 1 stored editor
        And response matches OpenAPI contract

        Examples:
            | what                          | editor                               | status |
            | an unknown editor             | aaaaaaaa-0000-4000-8000-000000000009 | 404    |
            | an editor of another location | <ajeno>                              | 404    |
            | a malformed id                | marta                                | 400    |

    Scenario Outline: <gardener> leaves the location with status <status>
        Given the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/editors/me"
        Then the response status code should be <status>
        And the location "Huerta" should have <editors> stored editors
        And response matches OpenAPI contract

        Examples:
            | gardener | status | editors |
            | lucia    | 403    | 1       |
            | andres   | 404    | 1       |
            | nora     | 404    | 1       |

    Scenario: An editor leaves the location
        Given the gardener "marta" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/editors/me"
        Then the response status code should be 204
        And the location "Huerta" should have 0 stored editors

    Scenario Outline: The same session loses the location when <who> ends the access
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/beds" with body
            """
            { "id": "aaaaaaaa-0000-4000-8000-000000000001", "name": "Suyo", "width": 100, "height": 100, "depth": 30, "locationId": "<Huerta>" }
            """
        Then the response status code should be 201

        Given the access of "marta" to the location "Huerta" is named "acceso"
        And the gardener "<who>" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/editors/<path>"
        Then the response status code should be 204

        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        When I use If-Match '"0"'
        And I send a PATCH logged-in request to "/api/v1/beds/aaaaaaaa-0000-4000-8000-000000000001" with body
            """
            { "name": "Cambiado" }
            """
        Then the response status code should be 404
        And the stored bed "aaaaaaaa-0000-4000-8000-000000000001" should belong to "lucia" and name "marta" as its last editor
        And response matches OpenAPI contract

        Examples:
            | who   | path     |
            | lucia | <acceso> |
            | marta | me       |

    Scenario Outline: When <who> ends the access, the work and the plans stay in the garden and leave the editor
        Given the gardener "lucia" has these reminders:
            | name        | bed   | creator | notes      |
            | de la dueña | Norte | lucia   | Rain water |
            | propio      | Norte | marta   | Rain water |
        And the cultivation log of the gardener "lucia" holds:
            | name           | bed   | location | author | notes      |
            | riego dueña    | Norte | Huerta   | lucia  | Deep water |
            | riego editora  | Norte | Huerta   | marta  | Deep water |
        And the access of "marta" to the location "Huerta" is named "acceso"
        And the gardener "<who>" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/editors/<path>"
        Then the response status code should be 204
        And the stored reminders should be unchanged since they were seeded
        And the stored cultivation log entry "<riego editora>" should belong to "lucia" and name "marta" as its author
        And the gardener "lucia" should read from "/api/v1/cultivation-log-entries/<riego editora>" a body containing
            """
            { "recordedBy": "marta", "notes": "Deep water" }
            """
        And the gardener "lucia" should read from "/api/v1/reminders/<propio>" a body containing
            """
            { "notes": "Rain water", "metadata": { "createdBy": "marta" } }
            """

        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<riego dueña>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<riego editora>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<riego editora>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        When I send a GET logged-in request to "/api/v1/reminders/<propio>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        When I send a GET logged-in request to "/api/v1/reminders"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/anomaly-outlook"
        Then the response status code should be 404
        And response matches OpenAPI contract

        When I send a GET logged-in request to "/api/v1/anomaly-alerts"
        Then the response status code should be 200
        And the response body should identify none of "Huerta"
        And response matches OpenAPI contract

        Examples:
            | who   | path     |
            | lucia | <acceso> |
            | marta | me       |

    Scenario Outline: A person who gets access again can delete the <what> they created before
        Given the gardener "lucia" has these reminders:
            | name  | bed   | creator |
            | aviso | Norte | andres  |
        And the cultivation log of the gardener "lucia" holds:
            | name  | bed   | location | author |
            | riego | Norte | Huerta   | andres |
        And the gardener "andres" edits the location "Huerta"
        And the gardener "andres" is signed in
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1/<route>"
        Then the response status code should be 204
        And no <what> should be stored with id "<item>"

        Examples:
            | what                  | route                           | item    |
            | cultivation log entry | cultivation-log-entries/<riego> | <riego> |
            | reminder              | reminders/<aviso>               | aviso   |

    Scenario Outline: The owner withdraws an invited email in the state <state>
        Given the invited email "guest@seeded.com" of the location "Huerta" is <state> and named "entrada"
        And the gardener "lucia" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/invited-emails/<entrada>"
        Then the response status code should be 204
        And the location "Huerta" should have 0 stored invited emails

        Examples:
            | state       |
            | pending     |
            | declined    |
            | accountless |

    Scenario Outline: <gardener> cannot withdraw an invited email
        Given the invited email "guest@seeded.com" of the location "Huerta" is pending and named "entrada"
        And the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/invited-emails/<entrada>"
        Then the response status code should be <status>
        And the location "Huerta" should have 1 stored invited email
        And response matches OpenAPI contract

        Examples:
            | gardener | status |
            | marta    | 403    |
            | andres   | 404    |
            | nora     | 404    |

    Scenario Outline: Withdrawing <what> answers <status>
        Given the invited email "guest@seeded.com" of the location "Huerta" is expired and named "caducada"
        And the gardener "lucia" is signed in
        When I send a DELETE logged-in request to "/api/v1/locations/<Huerta>/invited-emails/<entry>"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | what              | entry                                | status |
            | an unknown entry  | aaaaaaaa-0000-4000-8000-000000000009 | 404    |
            | an expired entry  | <caducada>                           | 404    |
            | a malformed entry | guest                                | 400    |

    Scenario: Deleting the location ends every access and invited email
        Given the invited email "guest@seeded.com" of the location "Huerta" is pending and named "entrada"
        And the gardener "lucia" is signed in
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 204
        And the location "Huerta" should have 0 stored editors
        And the location "Huerta" should have 0 stored invited emails

    Scenario: An editor who tries to delete the location changes nothing
        Given the invited email "guest@seeded.com" of the location "Huerta" is pending and named "entrada"
        And the gardener "marta" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 403
        And the stored gardens of "lucia" and "marta" should be unchanged
        And the location "Huerta" should have 1 stored editor
        And the location "Huerta" should have 1 stored invited email
        And response matches OpenAPI contract
