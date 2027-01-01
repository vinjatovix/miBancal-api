@locations
Feature: The reminders of a crop that leaves the shared location
    As the owner of two gardens who shares only one of them
    I want the pending work of a plant to leave with it
    So that whoever helps me finds nothing of the garden that I do not share

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the following named plants exist:
            | key    | name   | knowledge.watering.frequency |
            | tomato | Tomato | weekly                       |
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And today is "2026-12-10"
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the location "Huerta" has a bed named "Sur" at 500, 500
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the gardener "marta" edits the location "Huerta"

    Scenario Outline: The reminder that <creator> created leaves the agenda of the editor with its crop
        Given the bed "Norte" has a crop named "Tomate" of the catalog plant "tomato"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | type    | day        | creator   | notes          |
            | poda | Norte | Tomate | pruning | 2026-12-20 | <creator> | Slugs by night |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed     |
            | Tomate | Secreto |
        Then the response status code should be 200
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<poda>"
        And the gardener "marta" should find an empty list in "/api/v1/reminders"
        And the stored reminder "poda" should match:
            | field              | operator | value          |
            | userId             | eq       | <lucia>        |
            | bedId              | eq       | <Secreto>      |
            | type               | eq       | pruning        |
            | scheduledDate      | eq       | 2026-12-20     |
            | notes              | eq       | Slugs by night |
            | status             | eq       | pending        |
            | version            | eq       | 1              |
            | metadata.createdBy | eq       | <creator>      |
            | metadata.updatedBy | eq       | system         |
        And the stored reminder "poda" should hold the crops "Tomate" in order
        And the stored reminder "poda" should hold no null
        And the gardener "lucia" should read "poda" in order from "/api/v1/reminders" in pages of 5
        And response matches OpenAPI contract

        Examples:
            | creator |
            | lucia   |
            | marta   |

    Scenario Outline: An editor does not list the reminder of a crop that left with "<query>"
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator | editor | version |
            | poda | Secreto | Tomate | marta   | system | 1       |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<query>"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        Examples:
            | query                                   |
            |                                         |
            | ?filter[bedId][eq]=<Norte>              |
            | ?filter[bedId][eq]=<Secreto>            |
            | ?filter[plantInstanceIds][has]=<Tomate> |

    Scenario Outline: An editor who sends a <method> for a reminder of <creator> at version <version> finds nothing once its crop left
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator   | editor | version |
            | poda | Secreto | Tomate | <creator> | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"<version>"'
        When I send a <method> logged-in request to "/api/v1/reminders/<poda>"
        Then the response status code should be 404
        And the response body should identify none of "Secreto, Privada, Tomate"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | method | creator | version |
            | GET    | lucia   | 1       |
            | GET    | marta   | 1       |
            | DELETE | lucia   | 1       |
            | DELETE | marta   | 1       |
            | DELETE | marta   | 0       |

    Scenario Outline: An editor who saves <change> at version <version> finds nothing once its crop left
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator | editor | version |
            | poda | Secreto | Tomate | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"<version>"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<poda>" with body
            """
            <change>
            """
        Then the response status code should be 404
        And the response body should identify none of "Secreto, Privada, Tomate"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | version | change                    |
            | 1       | { "notes": "Changed" }    |
            | 1       | { "status": "completed" } |
            | 1       | { "status": "dismissed" } |
            | 1       | { "status": "pending" }   |
            | 0       | { "status": "completed" } |

    Scenario Outline: The owner saves <change> on the reminder of a crop that left
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator | editor | version |
            | poda | Secreto | Tomate | marta   | system | 1       |
        And the gardener "lucia" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<poda>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<poda>", "bedId": "<Secreto>", "metadata": { "createdBy": "marta" } }
            """
        And the response body should contain
            """
            <change>
            """
        And response matches OpenAPI contract

        Examples:
            | change                    |
            | { "notes": "Changed" }    |
            | { "status": "completed" } |
            | { "status": "dismissed" } |
            | { "status": "pending" }   |

    Scenario Outline: The owner lists the reminder of a crop that left with "<query>"
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator | editor | version |
            | poda | Secreto | Tomate | marta   | system | 1       |
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<query>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<found>"
        And response matches OpenAPI contract

        Examples:
            | query                                   | found |
            |                                         | poda  |
            | ?filter[bedId][eq]=<Norte>              |       |
            | ?filter[bedId][eq]=<Secreto>            | poda  |
            | ?filter[plantInstanceIds][has]=<Tomate> | poda  |

    Scenario: The owner deletes the reminder of a crop that left
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator | editor | version |
            | poda | Secreto | Tomate | marta   | system | 1       |
        And the gardener "lucia" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<poda>"
        Then the response status code should be 204
        And no reminder should be stored with id "poda"
        And the gardener "lucia" should get a 404 from "/api/v1/reminders/<poda>"
        And response matches OpenAPI contract

    Scenario: The change that the owner sends from before the move is refused as outdated
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator | editor | version |
            | poda | Secreto | Tomate | lucia   | system | 1       |
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<poda>" with body
            """
            { "status": "completed" }
            """
        Then the response status code should be 412
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

    Scenario: The deletion that the owner sends from before the move is refused as outdated
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name | bed     | crop   | creator | editor | version |
            | poda | Secreto | Tomate | lucia   | system | 1       |
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<poda>"
        Then the response status code should be 412
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

    Scenario: The work of the owner completes the watering of a crop that left and plans the next one there
        Given a growing crop "Tomate" of the plant "tomato" sown on "2026-03-10" grows in bed "Secreto" after a move from bed "Norte" on "2026-12-09"
        And the gardener "lucia" has these reminders:
            | name  | bed     | crop   | day        | creator | editor | version |
            | riego | Secreto | Tomate | 2026-12-10 | lucia   | system | 1       |
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<Secreto>", "type": "watering", "date": "2026-12-10" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        When the reminders consumer processes staged events
        Then the stored reminder "riego" should match:
            | field          | operator | value        |
            | status         | eq       | completed    |
            | resolutionCode | eq       | actionLogged |
            | bedId          | eq       | <Secreto>    |
        And the next watering after "riego" should be due on "2026-12-17" for the crops "Tomate" of the bed "Secreto"
        And the gardener "marta" should find an empty list in "/api/v1/reminders"
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<riego>"

    Scenario: Whoever edits both locations follows the reminder to the new bed
        Given the gardener "marta" edits the location "Privada"
        And the bed "Norte" has a crop named "Tomate" of the catalog plant "tomato"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | type    | creator |
            | poda | Norte | Tomate | pruning | lucia   |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed     |
            | Tomate | Secreto |
        Then the response status code should be 200
        And the gardener "marta" should read "poda" in order from "/api/v1/reminders" in pages of 5
        And the gardener "marta" should read from "/api/v1/reminders/<poda>" a body containing
            """
            { "id": "<poda>", "bedId": "<Secreto>", "plantInstanceIds": ["<Tomate>"], "status": "pending" }
            """
        And response matches OpenAPI contract

    Scenario: The reminder of the owner follows a crop that an editor moves
        Given the bed "Norte" has a crop named "Tomate" of the catalog plant "tomato"
        And the gardener "lucia" has these reminders:
            | name | bed   | crop   | type    | creator |
            | poda | Norte | Tomate | pruning | lucia   |
        And the gardener "marta" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed |
            | Tomate | Sur |
        Then the response status code should be 200
        And the stored reminder "poda" should match:
            | field              | operator | value   |
            | userId             | eq       | <lucia> |
            | bedId              | eq       | <Sur>   |
            | status             | eq       | pending |
            | version            | eq       | 1       |
            | metadata.createdBy | eq       | lucia   |
            | metadata.updatedBy | eq       | system  |
        And response matches OpenAPI contract
