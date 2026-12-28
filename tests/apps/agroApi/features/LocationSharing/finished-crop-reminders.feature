@locations
Feature: The finished work of a crop that left the shared location
    As the owner of a garden that others help me with
    I want the finished work to stay as the history of the bed where it was done
    So that everyone reads what was done and nobody changes what they can no longer see

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And today is "2026-12-10"
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the location "Huerta" has a bed named "Sur" at 500, 500
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the gardener "marta" edits the location "Huerta"

    Scenario Outline: An editor reads the <status> work after one of its crops left
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | lucia   |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<query>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "hecho"
        And the gardener "marta" should read from "/api/v1/reminders/<hecho>" a body containing
            """
            { "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>", "<Pepino>"], "status": "<status>" }
            """
        And the gardener "lucia" should read "hecho" in order from "/api/v1/reminders" in pages of 5
        And the gardener "lucia" should read from "/api/v1/reminders/<hecho>" a body containing
            """
            { "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>", "<Pepino>"], "status": "<status>" }
            """
        And response matches OpenAPI contract

        Examples:
            | status    | query                                   |
            | completed |                                         |
            | completed | ?filter[bedId][eq]=<Norte>              |
            | completed | ?filter[plantInstanceIds][has]=<Tomate> |
            | completed | ?filter[plantInstanceIds][has]=<Pepino> |
            | dismissed |                                         |
            | dismissed | ?filter[bedId][eq]=<Norte>              |
            | dismissed | ?filter[plantInstanceIds][has]=<Pepino> |

    Scenario Outline: An editor cannot save <change> at version <version> on the <status> work of <creator> once a crop left
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator   |
            | hecho | Norte | Tomate, Pepino | <status> | <creator> |
        And the gardener "marta" is signed in
        And I use If-Match '"<version>"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            <change>
            """
        Then the response status code should be 403
        And the response body should identify none of "Tomate, Pepino, Norte, Secreto, Huerta, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | status    | creator | version | change                                                 |
            | completed | lucia   | 0       | { "status": "pending" }                                |
            | completed | marta   | 0       | { "status": "pending" }                                |
            | completed | marta   | 0       | { "status": "pending", "scheduledDate": "2026-12-20" } |
            | completed | marta   | 0       | { "status": "completed" }                              |
            | completed | marta   | 0       | { "status": "dismissed" }                              |
            | completed | marta   | 0       | { "notes": "Changed" }                                 |
            | completed | marta   | 0       | { "type": "pruning" }                                  |
            | completed | marta   | 7       | { "status": "pending" }                                |
            | dismissed | lucia   | 0       | { "status": "pending" }                                |
            | dismissed | marta   | 0       | { "status": "pending" }                                |
            | dismissed | marta   | 0       | { "status": "completed" }                              |
            | dismissed | marta   | 0       | { "dismissedReason": "It rains" }                      |
            | dismissed | marta   | 0       | { "scheduledDate": "2026-12-20" }                      |
            | dismissed | marta   | 7       | { "notes": "Changed" }                                 |

    Scenario Outline: An editor cannot delete at version <version> the <status> work of <creator> once a crop left
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator   |
            | hecho | Norte | Tomate, Pepino | <status> | <creator> |
        And the gardener "marta" is signed in
        And I use If-Match '"<version>"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<hecho>"
        Then the response status code should be 403
        And the response body should identify none of "Tomate, Pepino, Norte, Secreto, Huerta, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | status    | creator | version |
            | completed | lucia   | 0       |
            | completed | marta   | 0       |
            | completed | marta   | 7       |
            | dismissed | lucia   | 0       |
            | dismissed | marta   | 0       |

    Scenario Outline: The owner reopens the <status> work and each crop has it in its bed
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | marta   |
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            { "status": "pending", "scheduledDate": "2026-12-20", "notes": "Once more" }
            """
        Then the response status code should be 200
        And the response should have ETag '"1"'
        And the response body should contain
            """
            { "id": "<hecho>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "status": "pending", "scheduledDate": "2026-12-20", "notes": "Once more", "metadata": { "createdBy": "marta", "updatedBy": "lucia" } }
            """
        And the response body should identify none of "Pepino"
        And the stored reminder "hecho" should hold the crops "Tomate" in order
        And the only pending watering reminder for the crops "Pepino" in the bed "Secreto" is called "parte"
        And the stored reminder "parte" should match:
            | field              | operator | value      |
            | userId             | eq       | <lucia>    |
            | scheduledDate      | eq       | 2026-12-20 |
            | notes              | eq       | Once more  |
            | version            | eq       | 1          |
            | metadata.createdBy | eq       | marta      |
            | metadata.updatedBy | eq       | lucia      |
            | resolutionCode     | absent   |            |
            | resolvedAt         | absent   |            |
            | dismissedReason    | absent   |            |
        And the stored reminder "parte" should hold no null
        And the gardener "marta" should read "hecho" in order from "/api/v1/reminders" in pages of 5
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<parte>"
        And the gardener "lucia" should read from "/api/v1/reminders/<parte>" a body containing
            """
            { "bedId": "<Secreto>", "plantInstanceIds": ["<Pepino>"], "status": "pending" }
            """
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario: The editor no longer finds the work that the owner reopens for a crop that left
        Given the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop   | status    | creator |
            | hecho | Norte | Pepino | completed | marta   |
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            { "status": "pending" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<hecho>", "bedId": "<Secreto>", "plantInstanceIds": ["<Pepino>"], "status": "pending" }
            """
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<hecho>"
        And the gardener "marta" should find an empty list in "/api/v1/reminders"
        And response matches OpenAPI contract

    Scenario Outline: The owner saves <change> on the <status> work of a crop that left, and it stays in its bed
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | marta   |
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<hecho>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>", "<Pepino>"] }
            """
        And the response body should contain
            """
            <change>
            """
        And response matches OpenAPI contract

        Examples:
            | status    | change                            |
            | completed | { "status": "completed" }         |
            | completed | { "status": "dismissed" }         |
            | dismissed | { "status": "completed" }         |
            | dismissed | { "dismissedReason": "It rains" } |

    Scenario Outline: The owner cannot save <change> on the <status> work without reopening it
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | marta   |
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            <change>
            """
        Then the response status code should be 409
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | status    | change                            |
            | completed | { "notes": "Changed" }            |
            | completed | { "type": "pruning" }             |
            | dismissed | { "scheduledDate": "2026-12-20" } |

    Scenario Outline: The owner deletes the <status> work of a crop that left
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | marta   |
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<hecho>"
        Then the response status code should be 204
        And no reminder should be stored with id "hecho"
        And the gardener "lucia" should get a 404 from "/api/v1/reminders/<hecho>"
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario Outline: An editor reopens the <status> work when its crops are in two beds that they open
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed   | since      |
            | Norte |            |
            | Sur   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | lucia   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            { "status": "pending", "notes": "Once more" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<hecho>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "status": "pending", "metadata": { "updatedBy": "marta" } }
            """
        And the response body should identify none of "Pepino"
        And the stored reminder "hecho" should hold the crops "Tomate" in order
        And the only pending watering reminder for the crops "Pepino" in the bed "Sur" is called "parte"
        And the stored reminder "parte" should match:
            | field              | operator | value     |
            | notes              | eq       | Once more |
            | metadata.createdBy | eq       | lucia     |
            | metadata.updatedBy | eq       | marta     |
        And the gardener "marta" should read from "/api/v1/reminders/<parte>" a body containing
            """
            { "bedId": "<Sur>", "status": "pending" }
            """
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario Outline: An editor saves <change> on the <status> work when they open the place of every crop
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed   | since      |
            | Norte |            |
            | Sur   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | lucia   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            <change>
            """
        And response matches OpenAPI contract

        Examples:
            | status    | change                            |
            | completed | { "status": "completed" }         |
            | completed | { "status": "dismissed" }         |
            | dismissed | { "status": "completed" }         |
            | dismissed | { "dismissedReason": "It rains" } |

    Scenario Outline: An editor who opens the place of every crop gets a <code> for <change> at version <version> on <status> work
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed   | since      |
            | Norte |            |
            | Sur   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | lucia   |
        And the gardener "marta" is signed in
        And I use If-Match '"<version>"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            <change>
            """
        Then the response status code should be <code>
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | status    | version | code | change                            |
            | completed | 0       | 409  | { "notes": "Changed" }            |
            | completed | 0       | 409  | { "type": "pruning" }             |
            | dismissed | 0       | 409  | { "scheduledDate": "2026-12-20" } |
            | completed | 7       | 412  | { "notes": "Changed" }            |
            | dismissed | 7       | 412  | { "status": "pending" }           |

    Scenario Outline: An editor deletes the <status> work that they created when they open the place of every crop
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed   | since      |
            | Norte |            |
            | Sur   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | marta   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<hecho>"
        Then the response status code should be 204
        And no reminder should be stored with id "hecho"
        And the gardener "marta" should get a 404 from "/api/v1/reminders/<hecho>"
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario Outline: An editor cannot delete the <status> work of someone else, also when they open the place of every crop
        Given the bed "Norte" has a crop named "Tomate" of the plant at 20, 20
        And the crop "Pepino" of the plant stood in these beds:
            | bed   | since      |
            | Norte |            |
            | Sur   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop           | status   | creator |
            | hecho | Norte | Tomate, Pepino | <status> | lucia   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<hecho>"
        Then the response status code should be 403
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | status    |
            | completed |
            | dismissed |

    Scenario: An editor reopens the work of a crop that was removed in the shared location
        Given the crop "Tomate" of the plant was harvested on "2026-12-09" after it stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-01 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop   | status    | creator |
            | hecho | Norte | Tomate | completed | lucia   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            { "status": "pending" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<hecho>", "bedId": "<Norte>", "plantInstanceIds": ["<Tomate>"], "status": "pending" }
            """
        And response matches OpenAPI contract

    Scenario: An editor changes the work of a crop whose last bed was deleted in the shared location
        Given the location "Huerta" has a bed named "Viejo" at 900, 500
        And the crop "Tomate" of the plant was harvested on "2026-12-09" after it stood in these beds:
            | bed   | since      |
            | Norte |            |
            | Viejo | 2026-12-01 |
        And the gardener "lucia" has these reminders:
            | name  | bed   | crop   | status    | creator |
            | hecho | Norte | Tomate | completed | lucia   |
        And the bed "Viejo" has been deleted
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            { "status": "dismissed" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<hecho>", "bedId": "<Norte>", "status": "dismissed" }
            """
        And response matches OpenAPI contract

    Scenario Outline: The finished work of an unshared bed is out of reach with <method>, also when its crop is now in the shared location
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed     | crop   | status    | creator |
            | hecho | Secreto | Tomate | completed | marta   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a <method> logged-in request to "/api/v1/reminders/<hecho>"
        Then the response status code should be 404
        And the response body should identify none of "Tomate, Secreto, Privada"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | method |
            | GET    |
            | DELETE |

    Scenario: An editor cannot reopen the finished work of an unshared bed whose crop is now in the shared location
        Given the crop "Tomate" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-12-10 |
        And the gardener "lucia" has these reminders:
            | name  | bed     | crop   | status    | creator |
            | hecho | Secreto | Tomate | completed | marta   |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<hecho>" with body
            """
            { "status": "pending" }
            """
        Then the response status code should be 404
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract
