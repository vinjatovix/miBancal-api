@locations
Feature: The reminder of several crops when only some of them move
    As the owner of two gardens who shares only one of them
    I want each bed to have the pending work of the plants that it holds
    So that no work is lost and whoever helps me learns nothing of the plants elsewhere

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

    Scenario: Five of twenty lettuces leave and each bed has its own reminder
        Given the bed "Norte" has 15 growing crops of the plant called "quedan"
        And the bed "Norte" has 5 growing crops of the plant called "salen"
        And the gardener "lucia" has these reminders:
            | name     | bed   | crop          | day        | creator | notes          |
            | original | Norte | quedan, salen | 2026-12-20 | marta   | Slugs by night |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops | bed     |
            | salen | Secreto |
        Then the response status code should be 200
        And the stored reminder "original" should hold the crops "quedan" in order
        And the stored reminder "original" should match:
            | field              | operator | value   |
            | bedId              | eq       | <Norte> |
            | status             | eq       | pending |
            | version            | eq       | 1       |
            | metadata.updatedBy | eq       | system  |
        And the only pending watering reminder for the crops "salen" in the bed "Secreto" is called "parte"
        And the stored reminder "parte" should match:
            | field              | operator | value          |
            | userId             | eq       | <lucia>        |
            | scheduledDate      | eq       | 2026-12-20     |
            | notes              | eq       | Slugs by night |
            | version            | eq       | 1              |
            | metadata.createdBy | eq       | marta          |
            | metadata.updatedBy | eq       | system         |
        And the stored reminder "parte" should hold no null
        And the gardener "marta" should read "original" in order from "/api/v1/reminders" in pages of 5
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<parte>"
        And the gardener "lucia" should read from "/api/v1/reminders/<original>" a body containing
            """
            { "bedId": "<Norte>" }
            """
        And the gardener "lucia" should read from "/api/v1/reminders/<parte>" a body containing
            """
            { "bedId": "<Secreto>" }
            """
        And response matches OpenAPI contract

    Scenario: Five of twenty lettuces arrive and the editor gets the reminder of those five
        Given the bed "Secreto" has 15 growing crops of the plant called "quedan"
        And the bed "Secreto" has 5 growing crops of the plant called "llegan"
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop           | creator |
            | original | Secreto | llegan, quedan | lucia   |
        And the gardener "lucia" is signed in
        When the signed-in gardener transplants on "2026-12-10":
            | crops  | bed   |
            | llegan | Norte |
        Then the response status code should be 200
        And the stored reminder "original" should hold the crops "quedan" in order
        And the stored reminder "original" should match:
            | field | operator | value     |
            | bedId | eq       | <Secreto> |
        And the only pending watering reminder for the crops "llegan" in the bed "Norte" is called "parte"
        And the gardener "marta" should read "parte" in order from "/api/v1/reminders" in pages of 5
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<original>"
        And response matches OpenAPI contract

    Scenario: The change that an editor sends from before the division is refused as outdated
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Norte   | Tomate | marta   | system | 1       |
            | parte    | Secreto | Pepino | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<original>" with body
            """
            { "status": "completed" }
            """
        Then the response status code should be 412
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

    Scenario: The deletion that an editor sends from before the division is refused as outdated
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Norte   | Tomate | marta   | system | 1       |
            | parte    | Secreto | Pepino | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<original>"
        Then the response status code should be 412
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

    Scenario Outline: When some crops leave, an editor lists only the original reminder with "<query>"
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Norte   | Tomate | lucia   | system | 1       |
            | parte    | Secreto | Pepino | lucia   | system | 1       |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<query>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<found>"
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And response matches OpenAPI contract

        Examples:
            | query                                   | found    |
            |                                         | original |
            | ?filter[bedId][eq]=<Norte>              | original |
            | ?filter[plantInstanceIds][has]=<Tomate> | original |
            | ?filter[bedId][eq]=<Secreto>            |          |
            | ?filter[plantInstanceIds][has]=<Pepino> |          |

    Scenario: When some crops leave, an editor reads the original reminder with only its crops
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Norte   | Tomate | lucia   | system | 1       |
            | parte    | Secreto | Pepino | lucia   | system | 1       |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders/<original>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<original>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "status": "pending" }
            """
        And the response should have ETag '"1"'
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And response matches OpenAPI contract

    Scenario Outline: When some crops leave, an editor saves <change> on the original reminder
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Norte   | Tomate | lucia   | system | 1       |
            | parte    | Secreto | Pepino | lucia   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<original>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            <change>
            """
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And the reminder "parte" should be stored as it was seeded
        And response matches OpenAPI contract

        Examples:
            | change                    |
            | { "notes": "Changed" }    |
            | { "status": "completed" } |
            | { "status": "dismissed" } |
            | { "status": "pending" }   |

    Scenario Outline: When some crops leave, an editor reopens the original reminder once it is <status>
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | status   | creator | editor | version |
            | original | Norte   | Tomate | <status> | lucia   | system | 1       |
            | parte    | Secreto | Pepino | pending  | lucia   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<original>" with body
            """
            { "status": "pending" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<original>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "status": "pending" }
            """
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario: When some crops leave, an editor deletes the original reminder that they created
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Norte   | Tomate | marta   | system | 1       |
            | parte    | Secreto | Pepino | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<original>"
        Then the response status code should be 204
        And no reminder should be stored with id "original"
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<original>"
        And the reminder "parte" should be stored as it was seeded
        And response matches OpenAPI contract

    Scenario Outline: When some crops leave, an editor cannot delete the original reminder of <creator>
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator   | editor | version |
            | original | Norte   | Tomate | <creator> | system | 1       |
            | parte    | Secreto | Pepino | <creator> | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<original>"
        Then the response status code should be 403
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | creator |
            | lucia   |
            | pedro   |

    Scenario Outline: When some crops leave, an editor who sends a <method> does not find the part of <creator>
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator   | editor | version |
            | original | Norte   | Tomate | <creator> | system | 1       |
            | parte    | Secreto | Pepino | <creator> | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a <method> logged-in request to "/api/v1/reminders/<parte>"
        Then the response status code should be 404
        And the response body should identify none of "original, Pepino, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | method | creator |
            | GET    | lucia   |
            | GET    | marta   |
            | DELETE | lucia   |
            | DELETE | marta   |

    Scenario Outline: When some crops leave, an editor who saves <change> does not find the part
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Norte   | Tomate | marta   | system | 1       |
            | parte    | Secreto | Pepino | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<parte>" with body
            """
            <change>
            """
        Then the response status code should be 404
        And the response body should identify none of "original, Pepino, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | change                    |
            | { "notes": "Changed" }    |
            | { "status": "completed" } |
            | { "status": "dismissed" } |
            | { "status": "pending" }   |

    Scenario Outline: When some crops arrive, an editor lists only the part with "<query>"
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Secreto | Pepino | lucia   | system | 1       |
            | parte    | Norte   | Tomate | lucia   | system | 1       |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<query>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<found>"
        And the response body should identify none of "original, Pepino, Secreto, Privada"
        And response matches OpenAPI contract

        Examples:
            | query                                   | found |
            |                                         | parte |
            | ?filter[bedId][eq]=<Norte>              | parte |
            | ?filter[plantInstanceIds][has]=<Tomate> | parte |
            | ?filter[bedId][eq]=<Secreto>            |       |
            | ?filter[plantInstanceIds][has]=<Pepino> |       |

    Scenario: When some crops arrive, an editor reads the part with only its crops
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Secreto | Pepino | lucia   | system | 1       |
            | parte    | Norte   | Tomate | lucia   | system | 1       |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders/<parte>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<parte>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "status": "pending" }
            """
        And the response should have ETag '"1"'
        And the response body should identify none of "original, Pepino, Secreto, Privada"
        And response matches OpenAPI contract

    Scenario Outline: When some crops arrive, an editor saves <change> on the part
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Secreto | Pepino | lucia   | system | 1       |
            | parte    | Norte   | Tomate | lucia   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<parte>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            <change>
            """
        And the response body should identify none of "original, Pepino, Secreto, Privada"
        And the reminder "original" should be stored as it was seeded
        And response matches OpenAPI contract

        Examples:
            | change                    |
            | { "notes": "Changed" }    |
            | { "status": "completed" } |
            | { "status": "dismissed" } |
            | { "status": "pending" }   |

    Scenario Outline: When some crops arrive, an editor reopens the part once it is <status>
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | status   | creator | editor | version |
            | original | Secreto | Pepino | pending  | lucia   | system | 1       |
            | parte    | Norte   | Tomate | <status> | lucia   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<parte>" with body
            """
            { "status": "pending" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<parte>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "status": "pending" }
            """
        And the response body should identify none of "original, Pepino, Secreto, Privada"
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario: When some crops arrive, an editor deletes the part that they created
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Secreto | Pepino | marta   | system | 1       |
            | parte    | Norte   | Tomate | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<parte>"
        Then the response status code should be 204
        And no reminder should be stored with id "parte"
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<parte>"
        And the reminder "original" should be stored as it was seeded
        And response matches OpenAPI contract

    Scenario Outline: When some crops arrive, an editor cannot delete the part of <creator>
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator   | editor | version |
            | original | Secreto | Pepino | <creator> | system | 1       |
            | parte    | Norte   | Tomate | <creator> | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<parte>"
        Then the response status code should be 403
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | creator |
            | lucia   |
            | pedro   |

    Scenario Outline: When some crops arrive, an editor who sends a <method> does not find the original reminder of <creator>
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator   | editor | version |
            | original | Secreto | Pepino | <creator> | system | 1       |
            | parte    | Norte   | Tomate | <creator> | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a <method> logged-in request to "/api/v1/reminders/<original>"
        Then the response status code should be 404
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | method | creator |
            | GET    | lucia   |
            | GET    | marta   |
            | DELETE | lucia   |
            | DELETE | marta   |

    Scenario Outline: When some crops arrive, an editor who saves <change> does not find the original reminder
        Given the bed "Secreto" has a crop named "Pepino" of the plant at 20, 20
        And the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name     | bed     | crop   | creator | editor | version |
            | original | Secreto | Pepino | marta   | system | 1       |
            | parte    | Norte   | Tomate | marta   | system | 1       |
        And the gardener "marta" is signed in
        And I use If-Match '"1"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<original>" with body
            """
            <change>
            """
        Then the response status code should be 404
        And the response body should identify none of "parte, Pepino, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | change                    |
            | { "notes": "Changed" }    |
            | { "status": "completed" } |
            | { "status": "dismissed" } |
            | { "status": "pending" }   |
