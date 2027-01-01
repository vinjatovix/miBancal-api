@locations
Feature: The work log of a shared location
    As a gardener who works in the garden of another person
    I want us to write our work in the same log
    So that nobody waters or treats twice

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

    Scenario Outline: <gardener> records work on a <scope> of the shared location
        Given the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "<scope>", "<field>": "<<place>>", "type": "watering", "date": "2026-05-10", "notes": "Deep watering" }
            """
        Then the response status code should be 201
        And the response body should contain
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "bedId": "<Norte>", "bedName": "Norte", "locationId": "<Huerta>", "locationName": "Huerta", "notes": "Deep watering" }
            """
        And the stored cultivation log entry "7c000000-0000-4000-8000-000000000001" should belong to "lucia" and name "<gardener>" as its author
        And the gardener "lucia" should read from "/api/v1/cultivation-log-entries/7c000000-0000-4000-8000-000000000001" a body containing
            """
            { "recordedBy": "<gardener>", "notes": "Deep watering" }
            """
        And the gardener "marta" should read from "/api/v1/cultivation-log-entries/7c000000-0000-4000-8000-000000000001" a body containing
            """
            { "recordedBy": "<gardener>", "notes": "Deep watering" }
            """
        And response matches OpenAPI contract

        Examples:
            | gardener | scope    | field           | place  |
            | lucia    | bed      | bedId           | Norte  |
            | lucia    | instance | plantInstanceId | Tomate |
            | marta    | bed      | bedId           | Norte  |
            | marta    | instance | plantInstanceId | Tomate |

    Scenario Outline: <gardener> cannot record work on the <scope> <place>
        Given the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "<scope>", "<field>": "<<place>>", "type": "watering", "date": "2026-05-10" }
            """
        Then the response status code should be 404
        And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000001"
        And the response body should identify none of "Privada"
        And response matches OpenAPI contract

        Examples:
            | gardener | scope    | field           | place   |
            | andres   | bed      | bedId           | Norte   |
            | andres   | instance | plantInstanceId | Tomate  |
            | nora     | bed      | bedId           | Norte   |
            | nora     | instance | plantInstanceId | Tomate  |
            | olga     | bed      | bedId           | Norte   |
            | olga     | instance | plantInstanceId | Tomate  |
            | marta    | bed      | bedId           | Secreto |
            | marta    | instance | plantInstanceId | Ajo     |

    Scenario Outline: <gardener> reads the work of the shared location with its author
        Given the cultivation log of the gardener "lucia" holds:
            | name     | bed   | location | author | date       | notes          |
            | antiguo  | Norte | Huerta   |        | 2026-04-01 | Before the app |
            | de lucia | Norte | Huerta   | lucia  | 2026-04-02 | Slugs by night |
            | de marta | Norte | Huerta   | marta  | 2026-04-03 |                |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[bedId][eq]=<Norte>"
        Then the response status code should be 200
        And the listed cultivation log entries should be "de marta, de lucia, antiguo"
        And the response body should contain
            """
            {
                "data": [
                    { "recordedBy": "marta" },
                    { "recordedBy": "lucia", "notes": "Slugs by night" },
                    { "notes": "Before the app" }
                ]
            }
            """
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario Outline: An entry without author states none for <gardener>
        Given the cultivation log of the gardener "lucia" holds:
            | name    | bed   | location | author |
            | antiguo | Norte | Huerta   |        |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<antiguo>"
        Then the response status code should be 200
        And the response body should not have the fields "recordedBy,userId,version"
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario Outline: <gardener> finds nothing of the log of the location
        Given the cultivation log of the gardener "lucia" holds:
            | name    | bed   | crop   | location | author |
            | bancal  | Norte |        | Huerta   | lucia  |
            | cultivo | Norte | Tomate | Huerta   | andres |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries<query>"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        Examples:
            | gardener | query                                 |
            | andres   |                                       |
            | andres   | ?filter[bedId][eq]=<Norte>            |
            | andres   | ?filter[plantInstanceId][eq]=<Tomate> |
            | nora     |                                       |
            | nora     | ?filter[bedId][eq]=<Norte>            |
            | nora     | ?filter[plantInstanceId][eq]=<Tomate> |
            | olga     |                                       |
            | olga     | ?filter[bedId][eq]=<Norte>            |
            | olga     | ?filter[plantInstanceId][eq]=<Tomate> |

    Scenario Outline: <gardener> does not find an entry of the location by its id
        Given the cultivation log of the gardener "lucia" holds:
            | name   | bed   | location | author |
            | bancal | Norte | Huerta   | andres |
        And the gardener "<gardener>" is signed in
        When I send a <method> logged-in request to "/api/v1/cultivation-log-entries/<bancal>"
        Then the response status code should be 404
        And the cultivation log should be unchanged since it was seeded
        And response matches OpenAPI contract

        Examples:
            | gardener | method |
            | andres   | GET    |
            | andres   | DELETE |
            | nora     | GET    |
            | nora     | DELETE |
            | olga     | GET    |
            | olga     | DELETE |

    Scenario: The own log of a gardener mixes with that of the shared location
        Given the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has a bed named "Maceta"
        And the cultivation log of the gardener "marta" holds:
            | name | bed    | location | author | date       |
            | mia  | Maceta | Terraza  | marta  | 2026-04-02 |
        And the cultivation log of the gardener "lucia" holds:
            | name    | bed     | location | author | date       |
            | antes   | Norte   | Huerta   | lucia  | 2026-04-01 |
            | oculta  | Secreto | Privada  | lucia  | 2026-04-02 |
            | despues | Norte   | Huerta   | marta  | 2026-04-03 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed cultivation log entries should be "despues, mia, antes"
        And the response body should identify none of "Privada, Secreto"
        And response matches OpenAPI contract

    Scenario: An editor finds the work of the shared location by its days and nothing of the others
        Given the cultivation log of the gardener "lucia" holds:
            | name    | bed     | location | author | date       |
            | antes   | Norte   | Huerta   | lucia  | 2026-04-02 |
            | primera | Norte   | Huerta   | lucia  | 2026-04-03 |
            | oculta  | Secreto | Privada  | lucia  | 2026-04-04 |
            | ultima  | Norte   | Huerta   | marta  | 2026-04-05 |
            | despues | Norte   | Huerta   | lucia  | 2026-04-06 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-04-03&filter[date][lte]=2026-04-05"
        Then the response status code should be 200
        And every item should match:
            | field | operator | value      |
            | date  | gte      | 2026-04-03 |
            | date  | lte      | 2026-04-05 |
        And the listed cultivation log entries should be "ultima, primera"
        And the response body should identify none of "Privada, Secreto"
        And response matches OpenAPI contract

    Scenario: An editor with a garden of their own finds the work of both by its days in one list
        Given the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has a bed named "Maceta"
        And the cultivation log of the gardener "marta" holds:
            | name         | bed    | location | author | date       |
            | mia          | Maceta | Terraza  | marta  | 2026-04-04 |
            | mia de antes | Maceta | Terraza  | marta  | 2026-04-01 |
        And the cultivation log of the gardener "lucia" holds:
            | name    | bed     | location | author | date       |
            | antes   | Norte   | Huerta   | lucia  | 2026-04-02 |
            | primera | Norte   | Huerta   | lucia  | 2026-04-03 |
            | oculta  | Secreto | Privada  | lucia  | 2026-04-04 |
            | ultima  | Norte   | Huerta   | marta  | 2026-04-05 |
            | despues | Norte   | Huerta   | lucia  | 2026-04-06 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-04-03&filter[date][lte]=2026-04-05"
        Then the response status code should be 200
        And every item should match:
            | field | operator | value      |
            | date  | gte      | 2026-04-03 |
            | date  | lte      | 2026-04-05 |
        And the listed cultivation log entries should be "ultima, mia, primera"
        And the response body should identify none of "Privada, Secreto"
        And response matches OpenAPI contract

    Scenario Outline: An editor narrows a range of days to the gardens where they are <permission>
        Given the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has a bed named "Maceta"
        And the cultivation log of the gardener "marta" holds:
            | name         | bed    | location | author | date       |
            | mia          | Maceta | Terraza  | marta  | 2026-04-04 |
            | mia de antes | Maceta | Terraza  | marta  | 2026-04-01 |
        And the cultivation log of the gardener "lucia" holds:
            | name    | bed     | location | author | date       |
            | antes   | Norte   | Huerta   | lucia  | 2026-04-02 |
            | primera | Norte   | Huerta   | lucia  | 2026-04-03 |
            | oculta  | Secreto | Privada  | lucia  | 2026-04-04 |
            | ultima  | Norte   | Huerta   | marta  | 2026-04-05 |
            | despues | Norte   | Huerta   | lucia  | 2026-04-06 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-04-03&filter[date][lte]=2026-04-05&filter[permission][eq]=<permission>"
        Then the response status code should be 200
        And every item should match:
            | field      | operator | value        |
            | date       | gte      | 2026-04-03   |
            | date       | lte      | 2026-04-05   |
            | permission | eq       | <permission> |
        And the listed cultivation log entries should be "<entries>"
        And the response body should identify none of "Privada, Secreto"
        And response matches OpenAPI contract

        Examples:
            | permission | entries         |
            | owner      | mia             |
            | editor     | ultima, primera |

    Scenario: An editor of two locations of one owner sees the work of both and of no other
        Given the gardener "lucia" has a location named "Balcon"
        And the location "Balcon" has a bed named "Cajon"
        And the gardener "marta" edits the location "Balcon"
        And the cultivation log of the gardener "lucia" holds:
            | name       | bed     | location | author | date       |
            | en huerta  | Norte   | Huerta   | lucia  | 2026-04-01 |
            | en balcon  | Cajon   | Balcon   | lucia  | 2026-04-02 |
            | en privada | Secreto | Privada  | lucia  | 2026-04-03 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed cultivation log entries should be "en balcon, en huerta"
        And the response body should identify none of "Privada, Secreto"
        And response matches OpenAPI contract

    Scenario Outline: <gardener> deletes an entry recorded by <author> and no reminder changes
        Given the cultivation log of the gardener "lucia" holds:
            | name    | bed   | location | author   |
            | trabajo | Norte | Huerta   | <author> |
            | otro    | Norte | Huerta   | lucia    |
        And the gardener "lucia" has these reminders:
            | name  | bed   | status    |
            | hecho | Norte | completed |
            | plan  | Norte | pending   |
        And the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<trabajo>"
        Then the response status code should be 204
        And only the entry "trabajo" should be gone from the cultivation log
        And the stored reminders should be unchanged since they were seeded
        And response matches OpenAPI contract

        Examples:
            | gardener | author |
            | marta    | marta  |
            | lucia    | lucia  |
            | lucia    | marta  |
            | lucia    |        |

    Scenario Outline: An editor cannot delete an entry of "<author>" in the shared location
        Given the cultivation log of the gardener "lucia" holds:
            | name    | bed   | location | author   |
            | trabajo | Norte | Huerta   | <author> |
        And the gardener "marta" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<trabajo>"
        Then the response status code should be 403
        And the cultivation log should be unchanged since it was seeded
        And response matches OpenAPI contract

        Examples:
            | author |
            | lucia  |
            | pedro  |
            |        |

    Scenario: The refusal to delete an entry does not name its author
        Given the cultivation log of the gardener "lucia" holds:
            | name    | bed   | location | author |
            | trabajo | Norte | Huerta   | pedro  |
        And the gardener "marta" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<trabajo>"
        Then the response status code should be 403
        And the response body should identify none of "pedro"
        And response matches OpenAPI contract

    Scenario: An editor cannot record work on a crop for a day when it stood in another location
        Given the crop "Pimiento" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-05-10 |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "instance", "plantInstanceId": "<Pimiento>", "type": "watering", "date": "2026-05-05" }
            """
        Then the response status code should be 404
        And the response body should hold the id of "Pimiento"
        And the response body should identify none of "Privada, Secreto"
        And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000001"
        And response matches OpenAPI contract

    Scenario: An editor cannot record work on a crop for a day when it stood in no bed
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "instance", "plantInstanceId": "<Tomate>", "type": "watering", "date": "2026-01-05" }
            """
        Then the response status code should be 400
        And the response errors should include "date"
        And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000001"
        And response matches OpenAPI contract

    Scenario: An editor records past work on a crop that was harvested in the shared location
        Given the crop "Calabaza" of the plant was harvested on "2026-06-20" after it stood in these beds:
            | bed   | since |
            | Norte |       |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "instance", "plantInstanceId": "<Calabaza>", "type": "watering", "date": "2026-06-10" }
            """
        Then the response status code should be 201
        And the stored cultivation log entry "7c000000-0000-4000-8000-000000000001" should belong to "lucia" and name "marta" as its author
        And response matches OpenAPI contract

    Scenario Outline: <gardener> gets <status> for past work on a <scope> that a crop has left for another location
        Given the crop "Pimiento" of the plant stood in these beds:
            | bed     | since      |
            | Norte   |            |
            | Secreto | 2026-05-10 |
        And the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "<scope>", "<field>": "<<place>>", "type": "watering", "date": "2026-05-05" }
            """
        Then the response status code should be <status>
        And the response body should identify none of "Privada, Secreto"
        And the cultivation log of "lucia" should hold <count> entries
        And response matches OpenAPI contract

        Examples:
            | gardener | scope    | field           | place    | status | count |
            | marta    | instance | plantInstanceId | Pimiento | 404    | 0     |
            | lucia    | instance | plantInstanceId | Pimiento | 201    | 1     |
            | marta    | bed      | bedId           | Norte    | 201    | 1     |

    Scenario: An id in use in another location of the owner is refused without telling where
        Given the cultivation log of the gardener "lucia" holds:
            | name   | bed     | location | author | notes       |
            | oculta | Secreto | Privada  | lucia  | Do not read |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "<oculta>", "scope": "bed", "bedId": "<Norte>", "type": "watering", "date": "2026-05-05" }
            """
        Then the response status code should be 409
        And the response body should identify none of "Privada, Secreto"
        And the response body should not echo "Do not read"
        And the cultivation log should be unchanged since it was seeded
        And response matches OpenAPI contract

    Scenario Outline: An entry stays with the location where the work was done when its bed moves: <entry>
        Given the location "Huerta" has a bed named "Movil"
        And the bed "Movil" moved to the location "Privada"
        And the bed "Secreto" moved to the location "Huerta"
        And the cultivation log of the gardener "lucia" holds:
            | name       | bed     | location | author |
            | se fue     | Movil   | Huerta   | lucia  |
            | llego      | Secreto | Privada  | lucia  |
            | sin huerto | Norte   |          | lucia  |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | gardener | entry      | status |
            | marta    | se fue     | 200    |
            | marta    | llego      | 404    |
            | marta    | sin huerto | 404    |
            | lucia    | se fue     | 200    |
            | lucia    | llego      | 200    |
            | lucia    | sin huerto | 200    |

    Scenario: The log of a deleted bed of the shared location can still be listed
        Given the cultivation log of the gardener "lucia" holds:
            | name    | bed   | location | author |
            | trabajo | Norte | Huerta   | lucia  |
        And the bed "Norte" has been deleted
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[bedId][eq]=<Norte>"
        Then the response status code should be 200
        And the listed cultivation log entries should be "trabajo"
        And response matches OpenAPI contract

    Scenario Outline: <gardener> records work on a set of crops of the shared location
        Given the bed "Norte" has a crop named "Pepino" of the plant at 20, 20
        And the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "crops", "bedId": "<Norte>", "plantInstanceIds": ["<Pepino>", "<Tomate>"], "type": "watering", "date": "2026-05-10", "notes": "Deep watering" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "bedName": "Norte", "locationName": "Huerta", "recordedBy": "<gardener>", "plantInstanceIds": ["<Pepino>", "<Tomate>"] }
            """
        And the stored cultivation log entry "7c000000-0000-4000-8000-000000000001" should belong to "lucia" and name "<gardener>" as its author
        And the gardener "lucia" should read from "/api/v1/cultivation-log-entries/7c000000-0000-4000-8000-000000000001" a body containing
            """
            { "recordedBy": "<gardener>", "plantInstanceIds": ["<Pepino>", "<Tomate>"], "cropsSnapshot": [{ "plantInstanceId": "<Pepino>" }, { "plantInstanceId": "<Tomate>" }] }
            """
        And the gardener "marta" should read from "/api/v1/cultivation-log-entries/7c000000-0000-4000-8000-000000000001" a body containing
            """
            { "recordedBy": "<gardener>", "plantInstanceIds": ["<Pepino>", "<Tomate>"], "cropsSnapshot": [{ "plantInstanceId": "<Pepino>" }, { "plantInstanceId": "<Tomate>" }] }
            """

        Examples:
            | gardener |
            | lucia    |
            | marta    |

    Scenario Outline: Another editor finds a set of the shared location once, <how>
        Given the bed "Norte" has a crop named "Pepino" of the plant at 20, 20
        And the cultivation log of the gardener "lucia" holds:
            | name    | bed     | crops          | location | author | date       |
            | juntos  | Norte   | Tomate, Pepino | Huerta   | marta  | 2026-04-02 |
            | cerrado | Secreto | Ajo            | Privada  | lucia  | 2026-04-03 |
        And the gardener "pedro" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries<query>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the listed cultivation log entries should be "juntos"
        And the response body should identify none of "Privada, Secreto"

        Examples:
            | how                      | query                                          |
            | in the whole log         |                                                |
            | by one of its crops      | ?filter[plantInstanceId][eq]=<Pepino>          |
            | by two of its crops      | ?filter[plantInstanceId][in]=<Pepino>,<Tomate> |

    Scenario Outline: An editor cannot record a set with <what>
        Given the location "Huerta" has a bed named "Sur"
        And the bed "Sur" has a crop named "Judia" of the plant at 50, 50
        And the crop "Pimiento" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-05-10 |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "crops", "bedId": "<Norte>", "plantInstanceIds": <crops>, "type": "watering", "date": "2026-05-05" }
            """
        Then the response status code should be 404
        And response matches OpenAPI contract
        And the response errors should be exactly:
            """
            { "plantInstanceIds.1": "not found" }
            """
        And the response body should identify none of "Privada, Secreto"
        And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000001"

        Examples:
            | what                                      | crops                                                  |
            | a crop of a closed place                  | ["<Tomate>", "<Ajo>"]                                  |
            | a crop that does not exist                | ["<Tomate>", "7c000000-0000-4000-8000-0000000000f1"]   |
            | a crop whose bed of that day was closed   | ["<Tomate>", "<Pimiento>"]                             |
            | a closed crop next to one of another bed  | ["<Judia>", "<Ajo>"]                                   |

    Scenario Outline: An editor narrows the sets to the gardens where they are <permission>, <how>
        Given the bed "Norte" has a crop named "Pepino" of the plant at 20, 20
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has a bed named "Maceta"
        And the bed "Maceta" has a crop named "Menta" of the plant at 20, 20
        And the cultivation log of the gardener "marta" holds:
            | name | bed    | crops | location | author | date       |
            | mia  | Maceta | Menta | Terraza  | marta  | 2026-04-04 |
        And the cultivation log of the gardener "lucia" holds:
            | name     | bed   | crops          | location | author | date       |
            | juntos   | Norte | Tomate, Pepino | Huerta   | marta  | 2026-04-02 |
            | separado | Norte | Pepino         | Huerta   | lucia  | 2026-04-03 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[permission][eq]=<permission><filter>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And every item should match:
            | field      | operator | value        |
            | permission | eq       | <permission> |
            | scope      | eq       | crops        |
        And the listed cultivation log entries should be "<entries>"

        Examples:
            | permission | how               | filter                                | entries          |
            | owner      | all of them       |                                       | mia              |
            | owner      | by a crop of one  | &filter[plantInstanceId][eq]=<Menta>  | mia              |
            | editor     | all of them       |                                       | separado, juntos |
            | editor     | by a crop of one  | &filter[plantInstanceId][eq]=<Tomate> | juntos           |

    Scenario Outline: An editor gets <status> when they delete a set recorded by <author>
        Given the bed "Norte" has a crop named "Pepino" of the plant at 20, 20
        And the cultivation log of the gardener "lucia" holds:
            | name   | bed   | crops          | location | author   |
            | juntos | Norte | Tomate, Pepino | Huerta   | <author> |
        And the gardener "marta" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<juntos>"
        Then the response status code should be <status>
        And response matches OpenAPI contract
        And the cultivation log of "lucia" should hold <count> entries

        Examples:
            | author | status | count |
            | marta  | 204    | 0     |
            | lucia  | 403    | 1     |

    Scenario Outline: An entry of automatic work recorded by an editor is deleted by <gardener> with <status>
        Given the location "Huerta" has these beds:
            | name     | type    |
            | Bandeja  | seedbed |
            | Almacigo | seedbed |
        And the gardener "marta" is signed in
        When the signed-in gardener places in the bed "Norte":
            | name      | count | sownAt     | sownHere |
            | zanahoria | 2     | 2026-06-01 | yes      |
        Then the response status code should be 201
        When the signed-in gardener removes in one batch:
            | crops      | reason  |
            | zanahoria1 | thinned |
        Then the response status code should be 204
        When the signed-in gardener places in the bed "Bandeja":
            | name    | count | sownAt     |
            | lechuga | 2     | 2026-06-01 |
        Then the response status code should be 201
        When the signed-in gardener transplants on "2026-06-10":
            | crops   | bed      |
            | lechuga | Almacigo |
        Then the response status code should be 200
        And the sowing of the crop "zanahoria2" is called "siembra"
        And the thinning of the crop "zanahoria1" is called "raleo"
        And the pricking out of the crop "lechuga1" is called "repique"
        And the stored cultivation log entry "<<entry>>" should belong to "lucia" and name "marta" as its author
        Given the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | entry   | gardener | status |
            | siembra | marta    | 204    |
            | siembra | lucia    | 204    |
            | siembra | pedro    | 403    |
            | raleo   | marta    | 204    |
            | raleo   | lucia    | 204    |
            | raleo   | pedro    | 403    |
            | repique | marta    | 204    |
            | repique | lucia    | 204    |
            | repique | pedro    | 403    |

    Scenario: An editor corrects the day of a carrot that the owner confirmed
        Given the gardener "lucia" confirmed these sowings:
            | name      | bed   | sownAt     |
            | zanahoria | Norte | 2026-05-01 |
        And the gardener "marta" is signed in
        When the signed-in gardener changes in one batch:
            | crops     | changes                    |
            | zanahoria | { "sownAt": "2026-05-03" } |
        Then the response status code should be 200
        And the sowing of the crop "zanahoria" is called "siembra"
        And the log of "lucia" should hold these sowing entries:
            | bed   | date       | crops     |
            | Norte | 2026-05-03 | zanahoria |
        And the stored cultivation log entry "<siembra>" should belong to "lucia" and name "lucia" as its author
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<siembra>"
        Then the response status code should be 403
        And response matches OpenAPI contract
        When the signed-in gardener changes in one batch:
            | crops     | changes               |
            | zanahoria | { "sownHere": false } |
        Then the response status code should be 200
        And the crops "zanahoria" should not be stored as sown in the garden
        And the log of "lucia" should hold no sowing entry

    Scenario: Two people who confirm carrots of one bed and day have two sowings
        Given the gardener "lucia" confirmed these sowings:
            | name | bed   | sownAt     |
            | c1   | Norte | 2026-05-01 |
        And the sowing of the crop "c1" is called "siembraLucia"
        And the gardener "marta" is signed in
        When the signed-in gardener places in the bed "Norte":
            | name | sownAt     | sownHere | y  |
            | c2   | 2026-05-01 | yes      | 20 |
        Then the response status code should be 201
        And the sowing of the crop "c2" is called "siembraMarta"
        And the stored cultivation log entry "<siembraLucia>" should belong to "lucia" and name "lucia" as its author
        And the stored cultivation log entry "<siembraMarta>" should belong to "lucia" and name "marta" as its author
        And the log of "lucia" should hold these sowing entries:
            | bed   | date       | author | crops |
            | Norte | 2026-05-01 | lucia  | c1    |
            | Norte | 2026-05-01 | marta  | c2    |

    Scenario: An editor who deletes their own sowing takes back the mark in a crop that moved to a closed place
        Given the gardener "marta" is signed in
        When the signed-in gardener places in the bed "Norte":
            | name      | count | sownAt     | sownHere |
            | zanahoria | 2     | 2026-06-01 | yes      |
        Then the response status code should be 201
        And the sowing of the crop "zanahoria1" is called "siembra"
        Given the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            {
              "transplantedAt": "2026-06-05",
              "items": [
                { "id": "<zanahoria1>", "version": 0, "bedId": "<Secreto>", "position": { "x": 10, "y": 10 } }
              ]
            }
            """
        Then the response status code should be 200
        Given the gardener "marta" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<siembra>"
        Then the response status code should be 204
        And response matches OpenAPI contract
        And the crops "zanahoria1, zanahoria2" should not be stored as sown in the garden
        And the log of "lucia" should hold no sowing entry

    Scenario: A sowing in a closed bed is written and the editor does not see it
        Given the gardener "lucia" confirmed these sowings:
            | name    | bed     | sownAt     |
            | secreto | Secreto | 2026-05-01 |
        And the sowing of the crop "secreto" is called "siembraSecreto"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<siembraSecreto>"
        Then the response status code should be 404
        And response matches OpenAPI contract
        And the response body should identify none of "Privada, Secreto"
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

    Scenario: An editor reads the planting of the owner with its nursery
        Given the gardener "lucia" planted these bought seedlings:
            | name  | bed   | plantedAt  | nursery           |
            | fresa | Norte | 2026-05-01 | Vivero del barrio |
        And the planting of the crop "fresa" is called "plantacion"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<plantacion>"
        Then the response status code should be 200
        And response matches OpenAPI contract
        And the response body should contain
            """
            { "type": "seedlingPlanting", "date": "2026-05-01", "details": { "nursery": "Vivero del barrio" }, "recordedBy": "lucia" }
            """
