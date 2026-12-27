@locations
Feature: The reminders of a shared location
    As a gardener who works in the garden of another person
    I want us to share one agenda for its beds
    So that both of us know what is left to do

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "pedro" has an activated account
        And the gardener "andres" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "olga" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the bed "Norte" has a crop named "Tomate" of the plant at 50, 50
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the bed "Secreto" has a crop named "Ajo" of the plant at 50, 50
        And the gardener "marta" edits the location "Huerta"
        And the gardener "pedro" edits the location "Huerta"
        And the gardener "andres" no longer edits the location "Huerta"
        And the gardener "olga" has a pending invitation "invitacion" to the location "Huerta"

    Scenario Outline: <gardener> plans a reminder for the <scope> of the shared location
        Given the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/reminders" with body
            """
            { "id": "5e000000-0000-4000-8000-000000000001", "scope": "<scope>", "bedId": "<Norte>", <crops> "type": "watering", "scheduledDate": "2026-12-05", "notes": "Deep watering" }
            """
        Then the response status code should be 201
        And the stored reminder "5e000000-0000-4000-8000-000000000001" should match:
            | field              | operator | value      |
            | userId             | eq       | <lucia>    |
            | metadata.createdBy | eq       | <gardener> |
            | metadata.updatedBy | eq       | <gardener> |
        And the gardener "lucia" should read from "/api/v1/reminders/5e000000-0000-4000-8000-000000000001" a body containing
            """
            { "userId": "<lucia>", "notes": "Deep watering", "metadata": { "createdBy": "<gardener>" } }
            """
        And the gardener "marta" should read from "/api/v1/reminders/5e000000-0000-4000-8000-000000000001" a body containing
            """
            { "userId": "<lucia>", "notes": "Deep watering", "metadata": { "createdBy": "<gardener>" } }
            """
        And response matches OpenAPI contract

        Examples:
            | gardener | scope | crops                             |
            | lucia    | bed   |                                   |
            | marta    | bed   |                                   |
            | lucia    | crops | "plantInstanceIds": ["<Tomate>"], |
            | marta    | crops | "plantInstanceIds": ["<Tomate>"], |

    Scenario Outline: <gardener> cannot plan a reminder for the bed <bed>
        Given the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/reminders" with body
            """
            { "id": "5e000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<<bed>>", "type": "watering", "scheduledDate": "2026-12-05" }
            """
        Then the response status code should be 404
        And no reminder should be stored with id "5e000000-0000-4000-8000-000000000001"
        And the response body should identify none of "Privada"
        And response matches OpenAPI contract

        Examples:
            | gardener | bed     |
            | andres   | Norte   |
            | nora     | Norte   |
            | olga     | Norte   |
            | marta    | Secreto |

    Scenario Outline: A crop that is <case> answers an editor like a missing one
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/reminders" with body
            """
            { "id": "5e000000-0000-4000-8000-000000000001", "scope": "crops", "bedId": "<Norte>", "plantInstanceIds": ["<crop>"], "type": "watering", "scheduledDate": "2026-12-05" }
            """
        Then the response status code should be 404
        And the response errors should be exactly:
            """
            { "plantInstanceIds.0": "not found" }
            """
        And the response body should identify none of "Privada, Secreto"
        And no reminder should be stored with id "5e000000-0000-4000-8000-000000000001"
        And response matches OpenAPI contract

        Examples:
            | case                                       | crop                                 |
            | in an unshared location of the same person | <Ajo>                                |
            | nowhere                                    | 5e000000-0000-4000-8000-00000000ffff |

    Scenario: A reminder for a bed of one person with crops of another is refused
        Given the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has a bed named "Maceta"
        And the bed "Maceta" has a crop named "Albahaca" of the plant at 50, 50
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/reminders" with body
            """
            { "id": "5e000000-0000-4000-8000-000000000001", "scope": "crops", "bedId": "<Norte>", "plantInstanceIds": ["<Albahaca>"], "type": "watering", "scheduledDate": "2026-12-05" }
            """
        Then the response status code should be 400
        And no reminder should be stored with id "5e000000-0000-4000-8000-000000000001"
        And response matches OpenAPI contract

    Scenario Outline: <gardener> reads the same reminders of the shared bed
        Given the gardener "lucia" has these reminders:
            | name     | bed     | crop   | status    | day        | creator | notes          |
            | riego    | Norte   |        | pending   | 2026-12-05 | lucia   | Slugs by night |
            | poda     | Norte   | Tomate | completed | 2026-12-06 | marta   |                |
            | sistema  | Norte   |        |           | 2026-12-07 | system  |                |
            | oculto   | Secreto |        | pending   | 2026-12-08 | lucia   |                |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/reminders?filter[bedId][eq]=<Norte>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "riego, poda, sistema"
        And the response body should contain
            """
            {
                "data": [
                    { "id": "<riego>", "notes": "Slugs by night", "metadata": { "createdBy": "lucia" } },
                    { "id": "<poda>", "status": "completed", "metadata": { "createdBy": "marta" } },
                    { "id": "<sistema>", "origin": "system" }
                ]
            }
            """
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario Outline: <gardener> sees nothing in the agenda of <query>
        Given the gardener "lucia" has these reminders:
            | name   | bed     | crop   | creator |
            | bancal | Norte   |        | andres  |
            | planta | Norte   | Tomate | lucia   |
            | oculto | Secreto |        | lucia   |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<query>"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        Examples:
            | gardener | query                                   |
            | andres   |                                         |
            | andres   | ?filter[bedId][eq]=<Norte>              |
            | andres   | ?filter[plantInstanceIds][has]=<Tomate> |
            | nora     |                                         |
            | nora     | ?filter[bedId][eq]=<Norte>              |
            | nora     | ?filter[plantInstanceIds][has]=<Tomate> |
            | olga     |                                         |
            | olga     | ?filter[bedId][eq]=<Norte>              |
            | olga     | ?filter[plantInstanceIds][has]=<Tomate> |
            | marta    | ?filter[bedId][eq]=<Secreto>            |

    Scenario Outline: <gardener> does not find a reminder of the location by its id with <method>
        Given the gardener "lucia" has these reminders:
            | name   | bed   | creator |
            | bancal | Norte | andres  |
        And the gardener "<gardener>" is signed in
        And I use If-Match '"0"'
        When I send a <method> logged-in request to "/api/v1/reminders/<bancal>"
        Then the response status code should be 404
        And the response body should not hold the id of "Norte"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | gardener | method |
            | andres   | GET    |
            | andres   | DELETE |
            | nora     | GET    |
            | nora     | DELETE |
            | olga     | GET    |
            | olga     | DELETE |

    Scenario Outline: <gardener> does not find a reminder of the location to change it
        Given the gardener "lucia" has these reminders:
            | name   | bed   | creator |
            | bancal | Norte | andres  |
        And the gardener "<gardener>" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<bancal>" with body
            """
            { "status": "completed" }
            """
        Then the response status code should be 404
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | andres   |
            | nora     |
            | olga     |

    Scenario Outline: An editor changes a <status> reminder of the owner to <change>
        Given the gardener "lucia" has these reminders:
            | name  | bed   | status   | creator | notes    |
            | riego | Norte | <status> | lucia   | Original |
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<riego>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response should have ETag '"1"'
        And the response body should not have the fields "notesByOther"
        And the stored reminder "riego" should match:
            | field              | operator | value   |
            | userId             | eq       | <lucia> |
            | metadata.createdBy | eq       | lucia   |
            | metadata.updatedBy | eq       | marta   |
        And the gardener "lucia" should read from "/api/v1/reminders/<riego>" a body containing
            """
            <change>
            """
        And response matches OpenAPI contract

        Examples:
            | status    | change                                                  |
            | pending   | { "status": "completed" }                               |
            | pending   | { "status": "dismissed", "dismissedReason": "It rains" } |
            | pending   | { "scheduledDate": "2026-12-20", "notes": "Changed" }   |
            | completed | { "status": "pending" }                                 |

    Scenario Outline: The answers do not tell that someone else rewrote the notes when <gardener> reads <route>
        Given the gardener "lucia" has these reminders:
            | name  | bed   | creator | editor | notes   | notesByOther |
            | riego | Norte | lucia   | marta  | Changed | yes          |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/reminders<route>"
        Then the response status code should be 200
        And the response body should not echo "notesByOther"
        And response matches OpenAPI contract

        Examples:
            | gardener | route    |
            | lucia    | /<riego> |
            | marta    | /<riego> |
            | lucia    |          |
            | marta    |          |

    Scenario Outline: The change that <late> saves over an outdated version is refused
        Given the gardener "lucia" has these reminders:
            | name  | bed   | creator | editor  | notes       | version |
            | riego | Norte | lucia   | <first> | Saved first | 1       |
        And the gardener "<late>" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<riego>" with body
            """
            { "notes": "Saved later" }
            """
        Then the response status code should be 412
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | first | late  |
            | lucia | marta |
            | marta | lucia |

    Scenario Outline: <gardener> deletes a reminder created by <creator>
        Given the gardener "lucia" has these reminders:
            | name  | bed   | creator   |
            | riego | Norte | <creator> |
        And the gardener "<gardener>" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<riego>"
        Then the response status code should be 204
        And no reminder should be stored with id "riego"
        And response matches OpenAPI contract

        Examples:
            | gardener | creator |
            | marta    | marta   |
            | lucia    | lucia   |
            | lucia    | marta   |
            | lucia    | system  |

    Scenario Outline: An editor cannot delete a reminder created by <creator> with the version <version>
        Given the gardener "lucia" has these reminders:
            | name  | bed   | creator   |
            | riego | Norte | <creator> |
        And the gardener "marta" is signed in
        And I use If-Match '"<version>"'
        When I send a DELETE logged-in request to "/api/v1/reminders/<riego>"
        Then the response status code should be 403
        And the response body should not echo "<creator>"
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | creator | version |
            | lucia   | 0       |
            | pedro   | 0       |
            | system  | 0       |
            | lucia   | 7       |
            | pedro   | 7       |
            | system  | 7       |

    Scenario Outline: The reminder of a bed that arrived in the shared location is open to <gardener>
        Given the gardener "lucia" has these reminders:
            | name  | bed     | creator |
            | riego | Secreto | lucia   |
        And the bed "Secreto" moved to the location "Huerta"
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/reminders/<riego>"
        Then the response status code should be 200
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario Outline: The reminder of a bed that left for an unshared location answers <status> to the <method> of <gardener>
        Given the location "Huerta" has a bed named "Movil"
        And the gardener "lucia" has these reminders:
            | name  | bed   | creator |
            | riego | Movil | marta   |
        And the bed "Movil" moved to the location "Privada"
        And the gardener "<gardener>" is signed in
        And I use If-Match '"0"'
        When I send a <method> logged-in request to "/api/v1/reminders/<riego>"
        Then the response status code should be <status>
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | gardener | method | status |
            | marta    | GET    | 404    |
            | marta    | DELETE | 404    |
            | lucia    | GET    | 200    |

    Scenario: An editor cannot change a reminder they created once its bed left for an unshared location
        Given the location "Huerta" has a bed named "Movil"
        And the gardener "lucia" has these reminders:
            | name  | bed   | creator |
            | riego | Movil | marta   |
        And the bed "Movil" moved to the location "Privada"
        And the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<riego>" with body
            """
            { "status": "completed" }
            """
        Then the response status code should be 404
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

    Scenario: The refusal of a reminder of a deleted bed names the reminder and not the bed
        Given the gardener "lucia" has these reminders:
            | name  | bed   | status    | creator |
            | hecho | Norte | completed | marta   |
        And the bed "Norte" has been deleted
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders/<hecho>"
        Then the response status code should be 404
        And the response body should hold the id of "hecho"
        And the response body should not hold the id of "Norte"
        And response matches OpenAPI contract

    Scenario: The owner keeps the resolved reminders of a deleted bed
        Given the gardener "lucia" has these reminders:
            | name  | bed   | status    | creator |
            | hecho | Norte | completed | marta   |
        And the bed "Norte" has been deleted
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/reminders/<hecho>"
        Then the response status code should be 200
        And response matches OpenAPI contract
