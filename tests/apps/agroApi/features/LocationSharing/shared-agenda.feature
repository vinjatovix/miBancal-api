@locations
Feature: One agenda and one log for every garden
    As a gardener with a garden of my own who also helps in others
    I want one agenda and one log that tell which garden each item belongs to
    So that I can plan my day at once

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
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a bed named "Secreto"
        And the gardener "pedro" has a location named "Azotea"
        And the location "Azotea" has a bed named "Cajon"
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has a bed named "Maceta"
        And the gardener "marta" has a bed named "Suelto" without a location
        And the gardener "marta" edits the location "Huerta"
        And the gardener "marta" edits the location "Azotea"
        And the gardener "andres" no longer edits the location "Huerta"
        And the gardener "olga" has a pending invitation "invitacion" to the location "Huerta"
        And the gardener "lucia" has these reminders:
            | name    | bed     | day        | creator |
            | huerta  | Norte   | 2026-12-02 | lucia   |
            | privada | Secreto | 2026-12-02 | lucia   |
        And the gardener "pedro" has these reminders:
            | name   | bed   | day        | creator |
            | azotea | Cajon | 2026-12-03 | marta   |
        And the gardener "marta" has these reminders:
            | name    | bed    | day        | creator |
            | terraza | Maceta | 2026-12-01 | marta   |
            | suelto  | Suelto | 2026-12-04 | marta   |
        And the cultivation log of the gardener "lucia" holds:
            | name       | bed     | location | author | date       |
            | en huerta  | Norte   | Huerta   | lucia  | 2026-05-03 |
            | en privada | Secreto | Privada  | lucia  | 2026-05-03 |
        And the cultivation log of the gardener "pedro" holds:
            | name      | bed   | location | author | date       |
            | en azotea | Cajon | Azotea   | marta  | 2026-05-02 |
        And the cultivation log of the gardener "marta" holds:
            | name       | bed    | location | author | date       |
            | en terraza | Maceta | Terraza  | marta  | 2026-05-04 |
            | en suelto  | Suelto |          | marta  | 2026-05-01 |

    Scenario: The agenda marks each reminder and says where its bed is
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/reminders"
        Then the response status code should be 200
        And the listed items should be marked as:
            | name    | permission | location |
            | terraza | owner      | Terraza  |
            | huerta  | editor     | Huerta   |
            | azotea  | editor     | Azotea   |
            | suelto  | owner      |          |
        And response matches OpenAPI contract

    Scenario: The log marks each entry
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed items should be marked as:
            | name       | permission | location |
            | en terraza | owner      | Terraza  |
            | en huerta  | editor     | Huerta   |
            | en azotea  | editor     | Azotea   |
            | en suelto  | owner      |          |
        And response matches OpenAPI contract

    Scenario Outline: An editor asks <route> for <filter>
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/<route>?<filter>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<items>"
        And response matches OpenAPI contract

        Examples:
            | route                   | filter                                                         | items                                      |
            | reminders               | filter[permission][eq]=owner                                   | terraza, suelto                            |
            | reminders               | filter[permission][eq]=editor                                  | huerta, azotea                             |
            | reminders               | filter[permission][in]=owner,editor                            | terraza, huerta, azotea, suelto            |
            | reminders               | filter[permission][eq]=editor&filter[bedId][eq]=<Norte>        | huerta                                     |
            | reminders               | filter[permission][eq]=owner&filter[bedId][eq]=<Norte>         |                                            |
            | reminders               | filter[bedId][in]=<Norte>,<Maceta>                             | huerta, terraza                            |
            | reminders               | filter[permission][eq]=owner&filter[bedId][in]=<Norte>,<Maceta> | terraza                                   |
            | cultivation-log-entries | filter[permission][eq]=owner                                   | en terraza, en suelto                      |
            | cultivation-log-entries | filter[permission][eq]=editor                                  | en huerta, en azotea                       |
            | cultivation-log-entries | filter[permission][in]=owner,editor                            | en terraza, en huerta, en azotea, en suelto |
            | cultivation-log-entries | filter[permission][eq]=editor&filter[bedId][eq]=<Norte>        | en huerta                                  |
            | cultivation-log-entries | filter[permission][eq]=owner&filter[bedId][eq]=<Norte>         |                                            |
            | cultivation-log-entries | filter[bedId][in]=<Norte>,<Maceta>                             | en huerta, en terraza                      |

    Scenario Outline: An unknown permission is refused in <route>
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/<route>?filter[permission][eq]=viewer"
        Then the response status code should be 400
        And the response errors should include "filter.permission.eq"
        And response matches OpenAPI contract

        Examples:
            | route                   |
            | reminders               |
            | cultivation-log-entries |

    Scenario Outline: Reading <route> one by one gives each item of three owners once
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/<route>?pagination[limit]=1"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<first>"
        And the gardener "marta" should read "<items>" in order from "/api/v1/<route>" in pages of 1
        And response matches OpenAPI contract

        Examples:
            | route                   | first      | items                                       |
            | reminders               | terraza    | terraza, huerta, azotea, suelto             |
            | cultivation-log-entries | en terraza | en terraza, en huerta, en azotea, en suelto |

    Scenario Outline: The items of a gardener who edits no location are all their own in <route>
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/<route>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<items>"
        And the response body should not echo "editor"
        And response matches OpenAPI contract

        Examples:
            | route                   | items                 |
            | reminders               | huerta, privada       |
            | cultivation-log-entries | en huerta, en privada |

    Scenario Outline: <gardener> gets nothing shared in <route>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/<route>"
        Then the response status code should be 200
        And the list should be empty
        And response matches OpenAPI contract

        Examples:
            | gardener | route                                                 |
            | andres   | reminders                                             |
            | andres   | reminders?filter[permission][eq]=editor               |
            | andres   | cultivation-log-entries                               |
            | andres   | cultivation-log-entries?filter[permission][eq]=editor |
            | nora     | reminders                                             |
            | nora     | reminders?filter[permission][eq]=editor               |
            | nora     | cultivation-log-entries                               |
            | nora     | cultivation-log-entries?filter[permission][eq]=editor |
            | olga     | reminders                                             |
            | olga     | reminders?filter[permission][eq]=editor               |
            | olga     | cultivation-log-entries                               |
            | olga     | cultivation-log-entries?filter[permission][eq]=editor |
            | lucia    | reminders?filter[permission][eq]=editor               |
            | lucia    | cultivation-log-entries?filter[permission][eq]=editor |

    Scenario: The owner still knows the last location of a deleted bed
        Given the gardener "lucia" has these reminders:
            | name  | bed   | day        | status    | creator |
            | hecho | Norte | 2026-12-05 | completed | marta   |
        And the bed "Norte" has been deleted
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/reminders?filter[status][eq]=completed"
        Then the response status code should be 200
        And the listed items should be marked as:
            | name  | permission | location |
            | hecho | owner      | Huerta   |
        And response matches OpenAPI contract

    Scenario Outline: A single <item> holds no mark for <gardener>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/<route>/<<item>>"
        Then the response status code should be 200
        And the response body should not have the fields "<absent>"
        And response matches OpenAPI contract

        Examples:
            | gardener | route                   | item      | absent                |
            | lucia    | reminders               | huerta    | permission,locationId |
            | marta    | reminders               | huerta    | permission,locationId |
            | lucia    | cultivation-log-entries | en huerta | permission            |
            | marta    | cultivation-log-entries | en huerta | permission            |

    Scenario: A new reminder is answered without marks
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/reminders" with body
            """
            { "id": "5e000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<Norte>", "type": "watering", "scheduledDate": "2026-12-05" }
            """
        Then the response status code should be 201
        And the response body should not have the fields "permission,locationId"
        And response matches OpenAPI contract

    Scenario: A changed reminder is answered without marks
        Given the gardener "marta" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/reminders/<huerta>" with body
            """
            { "status": "completed" }
            """
        Then the response status code should be 200
        And the response body should not have the fields "permission,locationId"
        And response matches OpenAPI contract

    Scenario: A new entry of the log is answered without the mark
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/cultivation-log-entries" with body
            """
            { "id": "7c000000-0000-4000-8000-000000000001", "scope": "bed", "bedId": "<Norte>", "type": "watering", "date": "2026-05-10" }
            """
        Then the response status code should be 201
        And the response body should not have the fields "permission"
        And response matches OpenAPI contract
