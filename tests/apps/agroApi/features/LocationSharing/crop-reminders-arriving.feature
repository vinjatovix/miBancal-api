@locations
Feature: The reminders of a crop that arrives in the shared location
    As someone who helps in a garden
    I want to see and do the pending work of the plants that arrive in it
    So that no plant is left without care because it grew somewhere else

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "pedro" has an activated account
        And today is "2026-12-10"
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the location "Huerta" has a bed named "Sur" at 500, 500
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the gardener "marta" edits the location "Huerta"

    Scenario: The pending work of a crop that arrives is in the agenda of the editor
        Given the bed "Secreto" has a crop named "Tomate" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | type    | creator | notes          |
            | poda | Secreto | Tomate | pruning | lucia   | Slugs by night |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed   |
            | Tomate | Norte |
        Then the response status code should be 200
        And the gardener "marta" should read "poda" in order from "/api/v1/reminders" in pages of 5
        And the gardener "marta" should read from "/api/v1/reminders/<poda>" a body containing
            """
            { "id": "<poda>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "type": "pruning", "status": "pending", "notes": "Slugs by night", "metadata": { "createdBy": "lucia", "updatedBy": "system" } }
            """
        And response matches OpenAPI contract

    Scenario: Several crops that arrive together in one bed keep one reminder
        Given the bed "Secreto" has 5 growing crops of the plant called "lechugas"
        And the gardener "lucia" has these reminders:
            | name  | bed     | crop     | creator |
            | riego | Secreto | lechugas | lucia   |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops    | bed   |
            | lechugas | Norte |
        Then the response status code should be 200
        And the gardener "marta" should read "riego" in order from "/api/v1/reminders" in pages of 5
        And the gardener "lucia" should read "riego" in order from "/api/v1/reminders" in pages of 5
        And the stored reminder "riego" should hold the crops "lechugas" in order
        And the stored reminder "riego" should match:
            | field   | operator | value   |
            | bedId   | eq       | <Norte> |
            | status  | eq       | pending |
            | version | eq       | 1       |
        And response matches OpenAPI contract

    Scenario Outline: An editor lists the reminder of a crop that arrived with "<query>"
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | creator | editor | version |
            | poda | Norte | Tomate | lucia   | system | 1       |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<query>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<found>"
        And response matches OpenAPI contract

        Examples:
            | query                                   | found |
            |                                         | poda  |
            | ?filter[bedId][eq]=<Norte>              | poda  |
            | ?filter[bedId][eq]=<Secreto>            |       |
            | ?filter[plantInstanceIds][has]=<Tomate> | poda  |

    Scenario Outline: An editor saves <change> on the <status> reminder of a crop that arrived
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | status   | creator | editor | version |
            | poda | Norte | Tomate | <status> | lucia   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<poda>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<poda>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "metadata": { "updatedBy": "marta" } }
            """
        And the gardener "lucia" should read from "/api/v1/reminders/<poda>" a body containing
            """
            <change>
            """
        And response matches OpenAPI contract

        Examples:
            | status    | change                    |
            | pending   | { "notes": "Changed" }    |
            | pending   | { "status": "completed" } |
            | pending   | { "status": "dismissed" } |
            | completed | { "status": "pending" }   |
            | dismissed | { "status": "pending" }   |

    Scenario: An editor deletes the reminder that they created for a crop that arrived
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | creator | editor | version |
            | poda | Norte | Tomate | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<poda>"
        Then the response status code should be 204
        And no reminder should be stored with id "poda"
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<poda>"
        And response matches OpenAPI contract

    Scenario Outline: An editor cannot delete the reminder that <creator> created for a crop that arrived
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | creator   | editor | version |
            | poda | Norte | Tomate | <creator> | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<poda>"
        Then the response status code should be 403
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | creator |
            | lucia   |
            | pedro   |

    Scenario: The change that an editor sends from before the move is refused as outdated
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | creator | editor | version |
            | poda | Norte | Tomate | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<poda>" with body
            """
            { "status": "completed" }
            """
        Then the response status code should be 412
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

    Scenario: The deletion that an editor sends from before the move is refused as outdated
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | creator | editor | version |
            | poda | Norte | Tomate | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<poda>"
        Then the response status code should be 412
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

    Scenario Outline: A reminder that was <status> before its crop arrived stays out of reach of the editor
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed     | crop   | status   | creator |
            | hecho | Secreto | Tomate | <status> | marta   |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders?filter[plantInstanceIds][has]=<Tomate>"
        Then the response status code should be 200
        And the list should be empty
        And the gardener "marta" should find an empty list in "/api/v1/reminders"
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<hecho>"
        And the gardener "lucia" should read from "/api/v1/reminders/<hecho>" a body containing
            """
            { "bedId": "<Secreto>", "status": "<status>" }
            """
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario: The arrival of a crop leaves its finished reminders in the bed where the work was done
        Given the bed "Secreto" has a crop named "Tomate" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name  | bed     | crop   | status    | creator |
            | hecho | Secreto | Tomate | completed | lucia   |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed   |
            | Tomate | Norte |
        Then the response status code should be 200
        And the stored reminders should be unchanged since they were seeded
        And the gardener "marta" should find an empty list in "/api/v1/reminders"
        And response matches OpenAPI contract

    Scenario: Someone who edits only the origin stops seeing the reminder
        Given the gardener "olga" has an activated account
        And the gardener "lucia" has a location named "Vivero"
        And the location "Vivero" has a bed named "Bandeja"
        And the gardener "olga" edits the location "Vivero"
        And the bed "Bandeja" has a crop named "Tomate" of the plant at 20, 20
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | type    | creator |
            | poda | Bandeja | Tomate | pruning | olga    |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed   |
            | Tomate | Norte |
        Then the response status code should be 200
        And the gardener "olga" should find an empty list in "/api/v1/reminders"
        And the gardener "olga" should get a 404 from "/api/v1/reminders/<poda>"
        And the gardener "marta" should read "poda" in order from "/api/v1/reminders" in pages of 5
        And response matches OpenAPI contract
