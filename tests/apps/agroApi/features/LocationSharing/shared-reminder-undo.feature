@locations
Feature: Undo the completed reminders of a shared location
    As the owner of a garden that others work in
    I want only who did the work, or me, to take it back
    So that nobody deletes for good what another person recorded

    Background:
        Given a family exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "pedro" has an activated account
        And the gardener "nora" has an activated account
        And today is "2026-12-12"
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the gardener "marta" edits the location "Huerta"
        And the gardener "pedro" edits the location "Huerta"

    Scenario Outline: <person> undoes what an editor completed
        Given the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta |
        And the gardener "<person>" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<riego>/completion"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the stored reminder "riego" should match:
            | field              | operator | value    |
            | status             | eq       | pending  |
            | userId             | eq       | <lucia>  |
            | metadata.updatedBy | eq       | <person> |
        And no reminder should be stored with id "siguiente"
        And the cultivation log of "lucia" should hold 0 entries

        Examples:
            | person |
            | marta  |
            | lucia  |

    Scenario Outline: <person> cannot undo what an editor completed
        Given the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta |
        And the gardener "<person>" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<riego>/completion"
        Then the response status code should be <code>
        And response matches OpenAPI contract
        And the stored reminders should be unchanged since they were seeded
        And the stored cultivation log entry "<anotado>" should belong to "lucia" and name "marta" as its author

        Examples:
            | person | code |
            | pedro  | 403  |
            | nora   | 404  |

    Scenario: Another editor reads that they cannot undo it, without its entries
        Given the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta |
        And the gardener "pedro" is signed in
        When I send a GET logged-in request to "/api/v1/reminders/<riego>/completion"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "undo": "forbidden", "entries": [] }
            """
        And the stored reminders should be unchanged since they were seeded
        And the stored cultivation log entry "<anotado>" should belong to "lucia" and name "marta" as its author

    Scenario: A person without access does not find the completion
        Given the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta |
        And the gardener "nora" is signed in
        When I send a GET logged-in request to "/api/v1/reminders/<riego>/completion"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario: Another editor cannot correct what an editor completed
        Given the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta |
        And the gardener "pedro" is signed in
        And I use If-Match '"1"'
        When I send a PUT logged-in request to "/api/v1/reminders/<riego>/completion" with body
            """
            { "type": "watering", "date": "2026-12-10", "details": { "amountLiters": 20 } }
            """
        Then the response status code should be 403
        And response matches OpenAPI contract
        And the stored reminders should be unchanged since they were seeded
        And the cultivation log of "lucia" should hold 1 entry
        And the stored cultivation log entry "<anotado>" should belong to "lucia" and name "marta" as its author

    Scenario: The preview of an own entry leaves out the reminder that its editor cannot change
        Given a plant with min spacing 1 exists
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the bed "Secreto" has a crop named "Tomate" of the plant at 50, 50
        And the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    | closedBy |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta | entry    |
        And the entry "anotado" of "lucia" also completed these reminders:
            | name  | bed   | crop   | day        |
            | lejos | Norte | Tomate | 2026-12-09 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<anotado>/deletion-preview"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "reopenableReminders": [{ "id": "<riego>" }] }
            """
        And the response body should identify none of "lejos, Tomate, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded

    Scenario: An editor who deletes an own entry reopens only what they can change
        Given a plant with min spacing 1 exists
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the bed "Secreto" has a crop named "Tomate" of the plant at 50, 50
        And the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    | closedBy |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta | entry    |
        And the entry "anotado" of "lucia" also completed these reminders:
            | name  | bed   | crop   | day        |
            | lejos | Norte | Tomate | 2026-12-09 |
        And the gardener "marta" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<anotado>?reopenReminders=true"
        Then the response status code should be 204
        And response matches OpenAPI contract
        And the stored reminder "riego" should match:
            | field              | operator | value   |
            | status             | eq       | pending |
            | userId             | eq       | <lucia> |
            | metadata.updatedBy | eq       | marta   |
        And the reminder "lejos" should be stored as it was seeded
        And no reminder should be stored with id "siguiente"
        And the cultivation log of "lucia" should hold 0 entries

    Scenario Outline: <person> gets <code> when they ask what the entry of an editor closed
        Given the gardener "lucia" has these waterings completed with their work:
            | name  | entry    | next      | bed   | day        | by    | closedBy |
            | riego | anotado  | siguiente | Norte | 2026-12-10 | marta | entry    |
        And the gardener "<person>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<anotado>/deletion-preview"
        Then the response status code should be <code>
        And response matches OpenAPI contract
        And the response body should identify none of "riego"

        Examples:
            | person | code |
            | pedro  | 403  |
            | nora   | 404  |
