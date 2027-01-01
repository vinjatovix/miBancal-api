@locations
Feature: Transplants in and out of a shared location
    As the owner of two gardens who shares only one of them
    I want whoever helps me to see that a crop came or left
    So that they understand the garden without learning about the other one

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "olga" has an activated account
        And the gardener "andres" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the location "Huerta" has a bed named "Sur" at 500, 500
        And the bed "Norte" has a crop named "Tomate" of the plant at 50, 50
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the bed "Secreto" has a crop named "Ajo" of the plant at 50, 50
        And the gardener "marta" edits the location "Huerta"
        And the gardener "andres" no longer edits the location "Huerta"
        And the gardener "olga" has a pending invitation "invitacion" to the location "Huerta"

    Scenario: The log entry of a transplant that an editor makes names them and belongs to the owner
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-05-10", "items": [{ "id": "<Tomate>", "version": 0, "bedId": "<Sur>", "position": { "x": 50, "y": 50 } }] }
            """
        Then the response status code should be 200
        And the domain event consumers process staged events until none remain
        And the cultivation log of "lucia" should hold 1 entry
        And the cultivation log of "marta" should hold 0 entries
        And the only stored cultivation log entry should belong to "lucia" and name "marta" as its author
        And response matches OpenAPI contract

    Scenario Outline: <gardener> reads the whole entry of a transplant between <from> and <to>
        Given the cultivation log of the gardener "lucia" holds:
            | name     | type       | crop   | from   | origin   | bed  | location   | author | notes      |
            | traslado | transplant | Tomate | <from> | <origin> | <to> | <location> | marta  | More light |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<traslado>"
        Then the response status code should be 200
        And the response body should hold exactly the fields "id,scope,bedId,bedName,locationId,locationName,originBedName,plantInstanceId,type,date,details,notes,recordedAt,recordedBy"
        And the response body should contain
            """
            { "bedId": "<<to>>", "originBedName": "<from>", "recordedBy": "marta", "details": { "fromBedId": "<<from>>", "toBedId": "<<to>>" } }
            """
        And the response should have ETag '"1796926800000"'
        And response matches OpenAPI contract

        Examples:
            | gardener | from    | origin  | to      | location |
            | lucia    | Norte   | Huerta  | Secreto | Privada  |
            | lucia    | Secreto | Privada | Norte   | Huerta   |
            | lucia    | Norte   | Huerta  | Sur     | Huerta   |
            | marta    | Norte   | Huerta  | Sur     | Huerta   |

    Scenario: An editor reads that a crop arrived, and nothing of where it came from
        Given the cultivation log of the gardener "lucia" holds:
            | name    | type       | crop | from    | origin  | bed   | location | author | notes      |
            | llegada | transplant | Ajo  | Secreto | Privada | Norte | Huerta   | lucia  | More light |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<llegada>"
        Then the response status code should be 200
        And the response body should hold exactly the fields "id,scope,bedId,bedName,locationId,locationName,plantInstanceId,type,date,details,notes,recordedAt,recordedBy"
        And the response body should contain
            """
            { "bedId": "<Norte>", "bedName": "Norte", "locationId": "<Huerta>", "locationName": "Huerta", "notes": "More light", "recordedBy": "lucia", "details": { "toBedId": "<Norte>" } }
            """
        And the response body should identify none of "Privada, Secreto"
        And the response should not have an ETag
        And response matches OpenAPI contract

    Scenario: An editor reads that a crop left, and nothing of where it went
        Given the cultivation log of the gardener "lucia" holds:
            | name   | type       | crop   | from  | origin | bed     | location | author | notes          |
            | salida | transplant | Tomate | Norte | Huerta | Secreto | Privada  | lucia  | To the hideout |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<salida>"
        Then the response status code should be 200
        And the response body should hold exactly the fields "id,scope,bedId,bedName,locationId,locationName,plantInstanceId,type,date,details,recordedAt,recordedBy"
        And the response body should contain
            """
            { "bedId": "<Norte>", "bedName": "Norte", "locationId": "<Huerta>", "locationName": "Huerta", "recordedBy": "lucia", "details": { "fromBedId": "<Norte>" } }
            """
        And the response body should identify none of "Privada, Secreto"
        And the response should not have an ETag
        And response matches OpenAPI contract

    Scenario: An old transplant that states no origin is only an arrival for an editor
        Given the cultivation log of the gardener "lucia" holds:
            | name    | type       | crop | from | origin | bed   | location | author |
            | antiguo | transplant | Ajo  | Sur  |        | Norte | Huerta   |        |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<antiguo>"
        Then the response status code should be 200
        And the response body should not have the fields "originBedName,recordedBy"
        And the response body should not hold the id of "Sur"
        And the response should not have an ETag
        And response matches OpenAPI contract

    Scenario: The list gives an editor each transplant as they can see it
        Given the location "Privada" has a bed named "Escondite"
        And the cultivation log of the gardener "lucia" holds:
            | name    | type       | crop   | from      | origin  | bed     | location | author | date       | notes          |
            | llegada | transplant | Ajo    | Secreto   | Privada | Norte   | Huerta   | lucia  | 2026-05-01 |                |
            | dentro  | transplant | Tomate | Norte     | Huerta  | Sur     | Huerta   | marta  | 2026-05-02 |                |
            | salida  | transplant | Tomate | Sur       | Huerta  | Secreto | Privada  | lucia  | 2026-05-03 | To the hideout |
            | fuera   | transplant | Ajo    | Escondite | Privada | Secreto | Privada  | lucia  | 2026-05-04 |                |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed cultivation log entries should be "salida, dentro, llegada"
        And the listed "details" of the cultivation log should be:
            """
            [{ "fromBedId": "<Sur>" }, { "fromBedId": "<Norte>", "toBedId": "<Sur>" }, { "toBedId": "<Norte>" }]
            """
        And the response body should identify none of "Privada, Secreto, Escondite"
        And the response body should not echo "To the hideout"
        And response matches OpenAPI contract

    Scenario: An editor finds the departure of a crop by its day, and nothing of where it went
        Given the cultivation log of the gardener "lucia" holds:
            | name        | type       | crop   | from  | origin | bed     | location | author | date       | notes          |
            | salida      | transplant | Tomate | Norte | Huerta | Secreto | Privada  | lucia  | 2026-05-03 | To the hideout |
            | otra salida | transplant | Tomate | Norte | Huerta | Secreto | Privada  | lucia  | 2026-05-08 | To the hideout |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[date][gte]=2026-05-01&filter[date][lte]=2026-05-07"
        Then the response status code should be 200
        And every item should match:
            | field | operator | value      |
            | date  | gte      | 2026-05-01 |
            | date  | lte      | 2026-05-07 |
        And the listed cultivation log entries should be "salida"
        And the listed "details" of the cultivation log should be:
            """
            [{ "fromBedId": "<Norte>" }]
            """
        And the response body should identify none of "Privada, Secreto"
        And the response body should not echo "To the hideout"
        And response matches OpenAPI contract

    Scenario Outline: <gardener> who lists the log by the <kind> <name> finds "<entries>"
        Given the cultivation log of the gardener "lucia" holds:
            | name   | type       | crop   | from  | origin | bed     | location | author |
            | salida | transplant | Tomate | Norte | Huerta | Secreto | Privada  | lucia  |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[<field>][eq]=<<name>>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<entries>"
        And response matches OpenAPI contract

        Examples:
            | gardener | kind        | field           | name    | entries |
            | marta    | origin      | bedId           | Norte   | salida  |
            | marta    | destination | bedId           | Secreto |         |
            | marta    | crop        | plantInstanceId | Tomate  | salida  |
            | lucia    | origin      | bedId           | Norte   |         |
            | lucia    | destination | bedId           | Secreto | salida  |
            | nora     | origin      | bedId           | Norte   |         |
            | andres   | origin      | bedId           | Norte   |         |
            | olga     | origin      | bedId           | Norte   |         |

    Scenario: Whoever edits both locations sees a transplant between them once and whole
        Given the gardener "marta" edits the location "Privada"
        And the cultivation log of the gardener "lucia" holds:
            | name     | type       | crop   | from  | origin | bed     | location | author |
            | traslado | transplant | Tomate | Norte | Huerta | Secreto | Privada  | marta  |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed cultivation log entries should be "traslado"
        And the listed "details" of the cultivation log should be:
            """
            [{ "fromBedId": "<Norte>", "toBedId": "<Secreto>" }]
            """
        And response matches OpenAPI contract

    Scenario: An editor cannot record a transplant that names a bed of another location
        Given the crop "Pimiento" of the plant stood in these beds:
            | bed     | since      |
            | Secreto |            |
            | Norte   | 2026-05-10 |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "instance", "plantInstanceId": "<Pimiento>", "type": "transplant", "date": "2026-05-10", "details": { "fromBedId": "<Secreto>", "toBedId": "<Norte>" } }
            """
        Then the response status code should be 404
        And the response body should hold the id of "Secreto"
        And no cultivation log entry should be stored with id "7c000000-0000-4000-8000-000000000001"
        And response matches OpenAPI contract

    Scenario Outline: An editor cannot delete the departure of a crop recorded by <author>
        Given the cultivation log of the gardener "lucia" holds:
            | name   | type       | crop   | from  | origin | bed     | location | author   |
            | salida | transplant | Tomate | Norte | Huerta | Secreto | Privada  | <author> |
        And the gardener "marta" no longer edits the location "Privada"
        And the gardener "marta" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<salida>"
        Then the response status code should be 403
        And the response body should identify none of "Privada, Secreto"
        And the cultivation log should be unchanged since it was seeded
        And response matches OpenAPI contract

        Examples:
            | author |
            | lucia  |
            | marta  |

    Scenario: The owner deletes the entry of a transplant that an editor recorded
        Given the cultivation log of the gardener "lucia" holds:
            | name   | type       | crop   | from  | origin | bed     | location | author |
            | salida | transplant | Tomate | Norte | Huerta | Secreto | Privada  | marta  |
            | otra   | transplant | Tomate | Norte | Huerta | Sur     | Huerta   | marta  |
        And the gardener "lucia" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<salida>"
        Then the response status code should be 204
        And only the entry "salida" should be gone from the cultivation log
        And response matches OpenAPI contract

    Scenario Outline: <gardener> does not find a transplant of the location by its id
        Given the cultivation log of the gardener "lucia" holds:
            | name   | type       | crop   | from  | origin | bed     | location | author |
            | salida | transplant | Tomate | Norte | Huerta | Secreto | Privada  | andres |
        And the gardener "<gardener>" is signed in
        When I send a <method> logged-in request to "/api/v1/cultivation-log-entries/<salida>"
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

    Scenario: An editor reads a pricking out with a closed side and gets 403 when deleting a departure
        Given the cultivation log of the gardener "lucia" holds:
            | name    | type        | crops  | from    | origin  | bed     | location | author |
            | llegada | prickingOut | Tomate | Secreto | Privada | Norte   | Huerta   | lucia  |
            | salida  | prickingOut | Tomate | Norte   | Huerta  | Secreto | Privada  | lucia  |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<llegada>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "bedId": "<Norte>", "bedName": "Norte", "locationId": "<Huerta>", "locationName": "Huerta", "recordedBy": "lucia", "details": { "toBedId": "<Norte>" } }
            """
        And the response body should identify none of "Privada, Secreto"
        And the response should not have an ETag
        And response matches OpenAPI contract
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<salida>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "bedId": "<Norte>", "bedName": "Norte", "locationId": "<Huerta>", "locationName": "Huerta", "recordedBy": "lucia", "details": { "fromBedId": "<Norte>" } }
            """
        And the response body should identify none of "Privada, Secreto"
        And the response should not have an ETag
        And response matches OpenAPI contract
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<salida>"
        Then the response status code should be 403
        And the response body should identify none of "Privada, Secreto"
        And response matches OpenAPI contract

    Scenario Outline: <gardener> reads the crops that moved together from <from> to <to>, and only the sides they can open
        Given the bed "Norte" has a crop named "Pepino" of the plant at 100, 100
        And the gardener "marta" <access> the location "Privada"
        And the cultivation log of the gardener "lucia" holds:
            | name     | type       | crops          | from   | origin   | bed  | location   | author |
            | traslado | transplant | Tomate, Pepino | <from> | <origin> | <to> | <location> | lucia  |
        And the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<traslado>"
        Then the response status code should be 200
        And the response body should hold exactly the fields "id,scope,bedId,bedName,locationId,locationName,cropsSnapshot,plantInstanceIds,type,date,details,recordedAt,recordedBy<more>"
        And the response body should contain
            """
            { "scope": "crops", "bedId": "<<seenBed>>", "plantInstanceIds": ["<Tomate>", "<Pepino>"], "details": <details> }
            """
        And the response body should identify none of "<hidden>"
        And the response <etag>
        And response matches OpenAPI contract

        Examples:
            | gardener | access          | from    | origin  | to      | location | seenBed | details                                            | more           | hidden           | etag                               |
            | marta    | no longer edits | Secreto | Privada | Norte   | Huerta   | Norte   | { "toBedId": "<Norte>" }                           |                | Privada, Secreto | should not have an ETag            |
            | marta    | no longer edits | Norte   | Huerta  | Secreto | Privada  | Norte   | { "fromBedId": "<Norte>" }                         |                | Privada, Secreto | should not have an ETag            |
            | marta    | edits           | Norte   | Huerta  | Secreto | Privada  | Secreto | { "fromBedId": "<Norte>", "toBedId": "<Secreto>" } | ,originBedName | Sur              | should have ETag '"1796926800000"' |
            | lucia    | no longer edits | Norte   | Huerta  | Secreto | Privada  | Secreto | { "fromBedId": "<Norte>", "toBedId": "<Secreto>" } | ,originBedName | Sur              | should have ETag '"1796926800000"' |

    Scenario Outline: Whoever opens neither garden <request> no move of several crops between them
        Given the bed "Norte" has a crop named "Pepino" of the plant at 100, 100
        And the cultivation log of the gardener "lucia" holds:
            | name     | type       | crops          | from  | origin | bed     | location | author |
            | traslado | transplant | Tomate, Pepino | Norte | Huerta | Secreto | Privada  | lucia  |
        And the gardener "nora" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries<path>"
        Then the response status code should be <status>
        And the response body should identify none of "Huerta, Norte, Privada, Secreto"
        And response matches OpenAPI contract

        Examples:
            | request | path                                  | status |
            | reads   | /<traslado>                           | 404    |
            | lists   |                                       | 200    |
            | filters | ?filter[plantInstanceId][eq]=<Tomate> | 200    |

    Scenario Outline: <gardener> cannot delete the move of several crops from <from> to <to> that <author> recorded
        Given the bed "Norte" has a crop named "Pepino" of the plant at 100, 100
        And the cultivation log of the gardener "lucia" holds:
            | name     | type       | crops          | from   | origin   | bed  | location   | author   |
            | traslado | transplant | Tomate, Pepino | <from> | <origin> | <to> | <location> | <author> |
        And the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<traslado>"
        Then the response status code should be 403
        And the response body should identify none of "Privada, Secreto"
        And the cultivation log should be unchanged since it was seeded
        And response matches OpenAPI contract

        Examples:
            | gardener | from    | origin  | to      | location | author |
            | marta    | Norte   | Huerta  | Secreto | Privada  | marta  |
            | marta    | Norte   | Huerta  | Secreto | Privada  | lucia  |
            | marta    | Secreto | Privada | Norte   | Huerta   | lucia  |

    Scenario Outline: <gardener> deletes the move of several crops that marta recorded, for all of them
        Given the bed "Norte" has a crop named "Pepino" of the plant at 100, 100
        And the cultivation log of the gardener "lucia" holds:
            | name     | type       | crop   | crops          | from    | origin  | bed   | location | author |
            | traslado | transplant |        | Tomate, Pepino | Secreto | Privada | Norte | Huerta   | marta  |
            | antiguo  | transplant | Tomate |                | Secreto | Privada | Norte | Huerta   | marta  |
        And the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<traslado>"
        Then the response status code should be 204
        And only the entry "traslado" should be gone from the cultivation log
        And the stored crops "Tomate, Pepino" should still be in bed "Norte" at version 0
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | lucia    |

    Scenario: The owner deletes an old entry of one crop, and the entry of the set stays
        Given the bed "Norte" has a crop named "Pepino" of the plant at 100, 100
        And the cultivation log of the gardener "lucia" holds:
            | name     | type       | crop   | crops          | from    | origin  | bed   | location | author |
            | traslado | transplant |        | Tomate, Pepino | Secreto | Privada | Norte | Huerta   | lucia  |
            | antiguo  | transplant | Tomate |                | Secreto | Privada | Norte | Huerta   | lucia  |
        And the gardener "lucia" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<antiguo>"
        Then the response status code should be 204
        And only the entry "antiguo" should be gone from the cultivation log
        And response matches OpenAPI contract
