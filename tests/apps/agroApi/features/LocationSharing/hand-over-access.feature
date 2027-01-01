@locations
Feature: Who can hand over what, and to whom
    As the owner of a garden that others help me with
    I want people to bring me their plants and never to take mine
    So that sharing my garden puts nothing of mine at risk

    Background:
        Given today is "2026-05-20"
        And a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "elena" has an activated account
        And the gardener "olga" has an activated account
        And the gardener "irene" has an activated account
        And the gardener "pablo" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has these beds:
            | name   | type       | x   | y |
            | Norte  | raised_bed | 0   | 0 |
            | Maceta | container  | 300 | 0 |
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has these beds:
            | name      | type       | x   | y |
            | Secreto   | raised_bed | 0   | 0 |
            | Reservado | container  | 300 | 0 |
        And the gardener "olga" has a location named "Patio"
        And the location "Patio" has these beds:
            | name  | type      |
            | Ajeno | container |
        And the gardener "elena" has a location named "Corral"
        And the location "Corral" has these beds:
            | name  | type       |
            | Largo | raised_bed |
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has these beds:
            | name   | type      | x   | y |
            | Tiesto | container | 0   | 0 |
            | Dado   | container | 300 | 0 |
        And the gardener "marta" has a location named "Balcon"
        And the location "Balcon" has these beds:
            | name      | type       |
            | Jardinera | raised_bed |
        And the gardener "marta" edits the location "Huerta"
        And the gardener "marta" edits the location "Corral"
        And the gardener "irene" edits the location "Terraza"
        And the gardener "irene" edits the location "Huerta"
        And the bed "Tiesto" has these crops of the plant:
            | name | status  | sownAt     | x  | y  |
            | mata | growing | 2026-03-01 | 10 | 10 |
            | otra | growing | 2026-03-01 | 40 | 10 |
        And the bed "Dado" has these crops of the plant:
            | name    | status  | sownAt     | x  | y  |
            | tomillo | growing | 2026-03-01 | 10 | 10 |
        And the bed "Maceta" has these crops of the plant:
            | name  | status  | sownAt     | x  | y  |
            | menta | growing | 2026-03-01 | 10 | 10 |
        And the bed "Reservado" has these crops of the plant:
            | name | status  | sownAt     | x  | y  |
            | ajo  | growing | 2026-03-01 | 10 | 10 |
        And the bed "Ajeno" has these crops of the plant:
            | name    | status  | sownAt     | x  | y  |
            | perejil | growing | 2026-03-01 | 10 | 10 |
        And the gardener "marta" handed over the bed "Dado" to the location "Huerta" as "recibido" on "2026-05-12"
        And the gardener "marta" is signed in

    Scenario: Someone hands over their container to a garden that they edit
        Given I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 201
        And the response body should contain
            """
            { "userId": "<lucia>", "locationId": "<Huerta>", "name": "Tiesto" }
            """
        And response matches OpenAPI contract

    Scenario: Someone hands over their crop to a bed that they edit
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 201
        And the crops of the response are called "nueva"
        And the bed "Norte" should hold 1 active crops
        And the bed "Tiesto" should hold 1 active crops
        And response matches OpenAPI contract

    Scenario Outline: The container <container> cannot go to <destination>, with the answer <status>
        Given the stored gardens of "lucia" and "marta" are recorded
        And the stored gardens of "olga" and "elena" are recorded
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<<container>>/handover" with body
            """
            { "locationId": "<destination>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be <status>
        And the response body should contain
            """
            <body>
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And the stored gardens of "olga" and "elena" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | container | destination                          | status | body                                          |
            | Tiesto    | <Privada>                            | 404    | {}                                            |
            | Tiesto    | <Patio>                              | 404    | {}                                            |
            | Tiesto    | <Balcon>                             | 409    | { "errors": { "conflictType": "sameOwner" } } |
            | Tiesto    | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | Maceta    | <Huerta>                             | 403    | {}                                            |
            | Maceta    | <Privada>                            | 404    | {}                                            |
            | Maceta    | <Patio>                              | 404    | {}                                            |
            | Maceta    | <Balcon>                             | 403    | {}                                            |
            | Maceta    | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | Reservado | <Huerta>                             | 404    | {}                                            |
            | Reservado | <Privada>                            | 404    | {}                                            |
            | Reservado | <Patio>                              | 404    | {}                                            |
            | Reservado | <Balcon>                             | 404    | {}                                            |
            | Reservado | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | Ajeno     | <Huerta>                             | 404    | {}                                            |
            | Ajeno     | <Privada>                            | 404    | {}                                            |
            | Ajeno     | <Patio>                              | 404    | {}                                            |
            | Ajeno     | <Balcon>                             | 404    | {}                                            |
            | Ajeno     | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | Dado      | <Huerta>                             | 404    | {}                                            |
            | Dado      | <Privada>                            | 404    | {}                                            |
            | Dado      | <Patio>                              | 404    | {}                                            |
            | Dado      | <Balcon>                             | 404    | {}                                            |
            | Dado      | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |

    Scenario Outline: The crop <crop> cannot go to <destination>, with the answer <status>
        Given the stored gardens of "lucia" and "marta" are recorded
        And the stored gardens of "olga" and "elena" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<<crop>>", "version": 0, "bedId": "<destination>" }] }
            """
        Then the response status code should be <status>
        And the response body should contain
            """
            <body>
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And the stored gardens of "olga" and "elena" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | crop    | destination                          | status | body                                          |
            | mata    | <Secreto>                            | 404    | {}                                            |
            | mata    | <Ajeno>                              | 404    | {}                                            |
            | mata    | <Jardinera>                          | 409    | { "errors": { "conflictType": "sameOwner" } } |
            | mata    | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | menta   | <Norte>                              | 403    | {}                                            |
            | menta   | <Secreto>                            | 404    | {}                                            |
            | menta   | <Ajeno>                              | 404    | {}                                            |
            | menta   | <Jardinera>                          | 403    | {}                                            |
            | menta   | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | ajo     | <Norte>                              | 404    | {}                                            |
            | ajo     | <Secreto>                            | 404    | {}                                            |
            | ajo     | <Ajeno>                              | 404    | {}                                            |
            | ajo     | <Jardinera>                          | 404    | {}                                            |
            | ajo     | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | perejil | <Norte>                              | 404    | {}                                            |
            | perejil | <Secreto>                            | 404    | {}                                            |
            | perejil | <Ajeno>                              | 404    | {}                                            |
            | perejil | <Jardinera>                          | 404    | {}                                            |
            | perejil | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |
            | tomillo | <Norte>                              | 404    | {}                                            |
            | tomillo | <Secreto>                            | 404    | {}                                            |
            | tomillo | <Ajeno>                              | 404    | {}                                            |
            | tomillo | <Jardinera>                          | 404    | {}                                            |
            | tomillo | aaaaaaaa-0000-4000-8000-000000000009 | 404    | {}                                            |

    Scenario Outline: A request with <case> is refused whole
        Given the stored gardens of "lucia" and "marta" are recorded
        And the stored gardens of "olga" and "elena" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            {
              "handedOverAt": "2026-05-20",
              "items": [
                { "id": "<mata>", "version": 0, "bedId": "<Norte>" },
                { "id": "<<second>>", "version": 0, "bedId": "<<bed>>" }
              ]
            }
            """
        Then the response status code should be <status>
        And the response body should contain
            """
            <body>
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And the stored gardens of "olga" and "elena" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | case                                      | second | bed       | status | body                                               |
            | a crop of the owner of the garden         | menta  | Norte     | 403    | {}                                                 |
            | beds of two other people                  | otra   | Largo     | 409    | { "errors": { "conflictType": "differentOwner" } } |
            | a bed of another person and one of my own | otra   | Jardinera | 409    | { "errors": { "conflictType": "sameOwner" } }      |

    Scenario: An editor cannot hand over the container of the person whose garden they edit
        Given the gardener "irene" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 403
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

    Scenario: An editor cannot hand over a crop of the person whose garden they edit
        Given the gardener "irene" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 403
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

    Scenario: A garden that is no longer shared receives no container
        Given the gardener "marta" stopped editing the location "Huerta"
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

    Scenario: A garden that is no longer shared receives no crops
        Given the gardener "marta" stopped editing the location "Huerta"
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

    Scenario: A garden whose owner asked to delete the account still receives a container
        Given the account "lucia@seeded.com" asked to be deleted at "2026-05-20T11:00:00.000Z"
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

    Scenario: A garden whose owner asked to delete the account still receives crops
        Given the account "lucia@seeded.com" asked to be deleted at "2026-05-20T11:00:00.000Z"
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract

    Scenario Outline: <gardener> with an outdated version of a container learns only <answer>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"7"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<<garden>>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be <status>
        And the response body should contain
            """
            <body>
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | answer                          | garden | status | body                                          |
            | pablo    | that it does not exist          | Huerta | 404    | {}                                            |
            | irene    | that it is not theirs to give   | Huerta | 403    | {}                                            |
            | marta    | that the other garden is theirs | Balcon | 409    | { "errors": { "conflictType": "sameOwner" } } |

    Scenario Outline: <gardener> with an outdated version of a crop learns only <answer>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 7, "bedId": "<<bed>>" }] }
            """
        Then the response status code should be <status>
        And the response body should contain
            """
            <body>
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | answer                        | bed       | status | body                                          |
            | pablo    | that it does not exist        | Norte     | 404    | {}                                            |
            | irene    | that it is not theirs to give | Norte     | 403    | {}                                            |
            | marta    | that the other bed is theirs  | Jardinera | 409    | { "errors": { "conflictType": "sameOwner" } } |

    Scenario: The receiver hands over the container received to the garden of a third person
        Given the gardener "lucia" edits the location "Corral"
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<recibido>/handover" with body
            """
            { "locationId": "<Corral>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 201
        And the bed of the response is called "tercero" and its crops "tomillo3"
        And the stored bed "tercero" should have been created by "lucia"
        And the stored crop "tomillo3" should have been created by "lucia"
        And the stored crop "tomillo3" should be exactly:
            """
            {
              "userId": "<elena>", "bedId": "<tercero>", "plantId": "<plantId>", "sownAt": "2026-03-01",
              "position": { "x": 10, "y": 10 }, "growthStatus": "growing",
              "arrival": { "arrivedAt": "2026-05-20" }, "instanceStatus": "active", "version": 0
            }
            """
        And the stored crop "recibido tomillo" should be removed with reason "handed_over", end day "2026-05-20" and growth status "growing"
        And the response body should identify none of "Terraza, Huerta"
        And the response body should not hold the id of "recibido"
        And the response body should not hold the id of "Dado"
        And response matches OpenAPI contract

    Scenario: The receiver hands over a crop received to the garden of a third person
        Given the gardener "marta" handed over the crop "mata" to the bed "Norte" as "mata2" on "2026-05-12"
        And the gardener "lucia" edits the location "Corral"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata2>", "version": 0, "bedId": "<Largo>" }] }
            """
        Then the response status code should be 201
        And the crops of the response are called "mata3"
        And the stored crop "mata3" should have been created by "lucia"
        And the stored crop "mata3" should be exactly:
            """
            {
              "userId": "<elena>", "bedId": "<Largo>", "plantId": "<plantId>", "sownAt": "2026-03-01", "growthStatus": "growing",
              "arrival": { "arrivedAt": "2026-05-20" }, "instanceStatus": "active", "version": 0
            }
            """
        And the response body should identify none of "Terraza, Tiesto, Huerta, Norte"
        And response matches OpenAPI contract
