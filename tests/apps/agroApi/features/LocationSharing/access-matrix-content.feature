@locations
Feature: Content of a shared location
    As a gardener who works in the garden of another person
    I want to read and change everything in it as its owner does
    So that we can keep one garden between us

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "andres" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a greenhouse named "Tunel"
        And the location "Huerta" has a bed named "Norte" at 100, 100
        And the location "Huerta" has a bed named "Sur" at 500, 100
        And the bed "Norte" has a crop named "Tomate" of the plant at 80, 80
        And the gardener "lucia" has a location named "Privada"
        And the location "Privada" has a greenhouse named "Vivero"
        And the location "Privada" has a bed named "Secreto" at 100, 100
        And the bed "Secreto" has a crop named "Ajo" of the plant at 80, 80
        And the gardener "marta" edits the location "Huerta"
        And the gardener "andres" no longer edits the location "Huerta"

    Scenario Outline: <gardener> reads <route>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 200
        And the gardener "lucia" should read the same garden from "/api/v1<route>"
        And response matches OpenAPI contract

        Examples:
            | gardener | route                                   |
            | lucia    | /locations/<Huerta>                     |
            | lucia    | /locations/<Huerta>?include=beds        |
            | lucia    | /locations/<Huerta>/layout              |
            | lucia    | /locations/<Huerta>/greenhouses         |
            | lucia    | /locations/<Huerta>/greenhouses/<Tunel> |
            | lucia    | /beds/<Norte>                           |
            | lucia    | /plant-instances/<Tomate>               |
            | marta    | /locations/<Huerta>                     |
            | marta    | /locations/<Huerta>?include=beds        |
            | marta    | /locations/<Huerta>/layout              |
            | marta    | /locations/<Huerta>/greenhouses         |
            | marta    | /locations/<Huerta>/greenhouses/<Tunel> |
            | marta    | /beds/<Norte>                           |
            | marta    | /plant-instances/<Tomate>               |

    Scenario Outline: <gardener> does not find <route>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        Examples:
            | gardener | route                                     |
            | andres   | /locations/<Huerta>                       |
            | andres   | /locations/<Huerta>?include=beds          |
            | andres   | /locations/<Huerta>/layout                |
            | andres   | /locations/<Huerta>/greenhouses           |
            | andres   | /locations/<Huerta>/greenhouses/<Tunel>   |
            | andres   | /beds/<Norte>                             |
            | andres   | /plant-instances/<Tomate>                 |
            | nora     | /locations/<Huerta>                       |
            | nora     | /locations/<Huerta>?include=beds          |
            | nora     | /locations/<Huerta>/layout                |
            | nora     | /locations/<Huerta>/greenhouses           |
            | nora     | /locations/<Huerta>/greenhouses/<Tunel>   |
            | nora     | /beds/<Norte>                             |
            | nora     | /plant-instances/<Tomate>                 |
            | marta    | /locations/<Privada>                      |
            | marta    | /locations/<Privada>?include=beds         |
            | marta    | /locations/<Privada>/layout               |
            | marta    | /locations/<Privada>/greenhouses          |
            | marta    | /locations/<Privada>/greenhouses/<Vivero> |
            | marta    | /beds/<Secreto>                           |
            | marta    | /plant-instances/<Ajo>                    |

    Scenario Outline: <gardener> writes <what>
        Given the gardener "<gardener>" is signed in
        When I use If-Match '"0"'
        And I send a <method> logged-in request to "/api/v1<route>" with body
            """
            <body>
            """
        Then the response status code should be <status>
        And the stored <kind> "<record>" should belong to "lucia" and name "<gardener>" as its last editor
        And response matches OpenAPI contract

        Examples:
            | gardener | what                 | method | route                                   | body                                                                                                                                               | status | kind       | record                               |
            | lucia    | the location         | PATCH  | /locations/<Huerta>                     | {"name":"Nuevo nombre"}                                                                                                                            | 200    | location   | Huerta                               |
            | lucia    | the layout           | PATCH  | /locations/<Huerta>/layout              | {"beds":[{"id":"<Norte>","position":{"x":100,"y":400},"rotation":0}]}                                                                              | 200    | bed        | Norte                                |
            | lucia    | a new greenhouse     | POST   | /locations/<Huerta>/greenhouses         | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":300,"height":200}                                                              | 201    | greenhouse | aaaaaaaa-0000-4000-8000-000000000001 |
            | lucia    | a greenhouse         | PATCH  | /locations/<Huerta>/greenhouses/<Tunel> | {"name":"Nuevo nombre"}                                                                                                                            | 200    | greenhouse | Tunel                                |
            | lucia    | a new bed            | POST   | /beds                                   | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":100,"height":100,"depth":30,"locationId":"<Huerta>"}                           | 201    | bed        | aaaaaaaa-0000-4000-8000-000000000001 |
            | lucia    | a bed                | PATCH  | /beds/<Norte>                           | {"name":"Nuevo nombre"}                                                                                                                            | 200    | bed        | Norte                                |
            | lucia    | a copy of a bed      | POST   | /beds/<Norte>/copies                    | {"includeCrops":false,"copies":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","position":{"x":100,"y":700}}]}                                       | 201    | bed        | aaaaaaaa-0000-4000-8000-000000000001 |
            | lucia    | a new crop           | POST   | /plant-instances                        | {"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20},"bedId":"<Norte>"}             | 201    | crop       | aaaaaaaa-0000-4000-8000-000000000001 |
            | lucia    | new crops in a batch | POST   | /plant-instances/batch                  | {"bedId":"<Norte>","items":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20}}]} | 201    | crop       | aaaaaaaa-0000-4000-8000-000000000001 |
            | lucia    | a crop               | PATCH  | /plant-instances/<Tomate>               | {"variety":"Rosa"}                                                                                                                                 | 200    | crop       | Tomate                               |
            | lucia    | crops in a batch     | PATCH  | /plant-instances/batch                  | {"items":[{"id":"<Tomate>","version":0,"position":{"x":50,"y":50}}]}                                                                               | 200    | crop       | Tomate                               |
            | lucia    | a transplant         | POST   | /plant-instances/transplant             | {"transplantedAt":"2026-12-01","items":[{"id":"<Tomate>","version":0,"bedId":"<Sur>","position":{"x":50,"y":50}}]}                                 | 200    | crop       | Tomate                               |
            | marta    | the location         | PATCH  | /locations/<Huerta>                     | {"name":"Nuevo nombre"}                                                                                                                            | 200    | location   | Huerta                               |
            | marta    | the layout           | PATCH  | /locations/<Huerta>/layout              | {"beds":[{"id":"<Norte>","position":{"x":100,"y":400},"rotation":0}]}                                                                              | 200    | bed        | Norte                                |
            | marta    | a new greenhouse     | POST   | /locations/<Huerta>/greenhouses         | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":300,"height":200}                                                              | 201    | greenhouse | aaaaaaaa-0000-4000-8000-000000000001 |
            | marta    | a greenhouse         | PATCH  | /locations/<Huerta>/greenhouses/<Tunel> | {"name":"Nuevo nombre"}                                                                                                                            | 200    | greenhouse | Tunel                                |
            | marta    | a new bed            | POST   | /beds                                   | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":100,"height":100,"depth":30,"locationId":"<Huerta>"}                           | 201    | bed        | aaaaaaaa-0000-4000-8000-000000000001 |
            | marta    | a bed                | PATCH  | /beds/<Norte>                           | {"name":"Nuevo nombre"}                                                                                                                            | 200    | bed        | Norte                                |
            | marta    | a copy of a bed      | POST   | /beds/<Norte>/copies                    | {"includeCrops":false,"copies":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","position":{"x":100,"y":700}}]}                                       | 201    | bed        | aaaaaaaa-0000-4000-8000-000000000001 |
            | marta    | a new crop           | POST   | /plant-instances                        | {"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20},"bedId":"<Norte>"}             | 201    | crop       | aaaaaaaa-0000-4000-8000-000000000001 |
            | marta    | new crops in a batch | POST   | /plant-instances/batch                  | {"bedId":"<Norte>","items":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20}}]} | 201    | crop       | aaaaaaaa-0000-4000-8000-000000000001 |
            | marta    | a crop               | PATCH  | /plant-instances/<Tomate>               | {"variety":"Rosa"}                                                                                                                                 | 200    | crop       | Tomate                               |
            | marta    | crops in a batch     | PATCH  | /plant-instances/batch                  | {"items":[{"id":"<Tomate>","version":0,"position":{"x":50,"y":50}}]}                                                                               | 200    | crop       | Tomate                               |
            | marta    | a transplant         | POST   | /plant-instances/transplant             | {"transplantedAt":"2026-12-01","items":[{"id":"<Tomate>","version":0,"bedId":"<Sur>","position":{"x":50,"y":50}}]}                                 | 200    | crop       | Tomate                               |

    Scenario Outline: <gardener> deletes <what>
        Given the gardener "<gardener>" is signed in
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1<route>"
        Then the response status code should be 204
        And the stored <kind> "<record>" should be deleted but kept
        And the stored <kind> "<record>" should belong to "lucia" and name "<gardener>" as its last editor

        Examples:
            | gardener | what         | route                                    | kind       | record |
            | lucia    | a greenhouse | /locations/<Huerta>/greenhouses/<Tunel>  | greenhouse | Tunel  |
            | lucia    | a bed        | /beds/<Norte>                            | bed        | Norte  |
            | lucia    | a crop       | /plant-instances/<Tomate>?reason=mistake | crop       | Tomate |
            | marta    | a greenhouse | /locations/<Huerta>/greenhouses/<Tunel>  | greenhouse | Tunel  |
            | marta    | a bed        | /beds/<Norte>                            | bed        | Norte  |
            | marta    | a crop       | /plant-instances/<Tomate>?reason=mistake | crop       | Tomate |

    Scenario Outline: <gardener> removes crops in a batch
        Given the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/plant-instances/batch" with body
            """
            { "items": [{ "id": "<Tomate>", "version": 0, "reason": "mistake" }] }
            """
        Then the response status code should be <status>
        And the stored crop "Tomate" should be deleted but kept
        And the stored crop "Tomate" should belong to "lucia" and name "<gardener>" as its last editor

        Examples:
            | gardener | status   |
            | lucia    | 204    |
            | marta    | 204    |

    Scenario Outline: <gardener> cannot write <what> with <method> <route>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a <method> logged-in request to "/api/v1<route>" with body
            """
            <body>
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples: People without access to the location
            | gardener | what                 | method | route                                   | body                                                                                                                                               |
            | andres   | the location         | PATCH  | /locations/<Huerta>                     | {"name":"Nuevo nombre"}                                                                                                                            |
            | andres   | the layout           | PATCH  | /locations/<Huerta>/layout              | {"beds":[{"id":"<Norte>","position":{"x":100,"y":400},"rotation":0}]}                                                                              |
            | andres   | a new greenhouse     | POST   | /locations/<Huerta>/greenhouses         | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":300,"height":200}                                                              |
            | andres   | a greenhouse         | PATCH  | /locations/<Huerta>/greenhouses/<Tunel> | {"name":"Nuevo nombre"}                                                                                                                            |
            | andres   | a new bed            | POST   | /beds                                   | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":100,"height":100,"depth":30,"locationId":"<Huerta>"}                           |
            | andres   | a bed                | PATCH  | /beds/<Norte>                           | {"name":"Nuevo nombre"}                                                                                                                            |
            | andres   | a copy of a bed      | POST   | /beds/<Norte>/copies                    | {"includeCrops":false,"copies":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","position":{"x":100,"y":700}}]}                                       |
            | andres   | a new crop           | POST   | /plant-instances                        | {"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20},"bedId":"<Norte>"}             |
            | andres   | new crops in a batch | POST   | /plant-instances/batch                  | {"bedId":"<Norte>","items":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20}}]} |
            | andres   | a crop               | PATCH  | /plant-instances/<Tomate>               | {"variety":"Rosa"}                                                                                                                                 |
            | andres   | crops in a batch     | PATCH  | /plant-instances/batch                  | {"items":[{"id":"<Tomate>","version":0,"position":{"x":50,"y":50}}]}                                                                               |
            | andres   | a transplant         | POST   | /plant-instances/transplant             | {"transplantedAt":"2026-12-01","items":[{"id":"<Tomate>","version":0,"bedId":"<Sur>","position":{"x":50,"y":50}}]}                                 |
            | nora     | the location         | PATCH  | /locations/<Huerta>                     | {"name":"Nuevo nombre"}                                                                                                                            |
            | nora     | the layout           | PATCH  | /locations/<Huerta>/layout              | {"beds":[{"id":"<Norte>","position":{"x":100,"y":400},"rotation":0}]}                                                                              |
            | nora     | a new greenhouse     | POST   | /locations/<Huerta>/greenhouses         | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":300,"height":200}                                                              |
            | nora     | a greenhouse         | PATCH  | /locations/<Huerta>/greenhouses/<Tunel> | {"name":"Nuevo nombre"}                                                                                                                            |
            | nora     | a new bed            | POST   | /beds                                   | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":100,"height":100,"depth":30,"locationId":"<Huerta>"}                           |
            | nora     | a bed                | PATCH  | /beds/<Norte>                           | {"name":"Nuevo nombre"}                                                                                                                            |
            | nora     | a copy of a bed      | POST   | /beds/<Norte>/copies                    | {"includeCrops":false,"copies":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","position":{"x":100,"y":700}}]}                                       |
            | nora     | a new crop           | POST   | /plant-instances                        | {"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20},"bedId":"<Norte>"}             |
            | nora     | new crops in a batch | POST   | /plant-instances/batch                  | {"bedId":"<Norte>","items":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20}}]} |
            | nora     | a crop               | PATCH  | /plant-instances/<Tomate>               | {"variety":"Rosa"}                                                                                                                                 |
            | nora     | crops in a batch     | PATCH  | /plant-instances/batch                  | {"items":[{"id":"<Tomate>","version":0,"position":{"x":50,"y":50}}]}                                                                               |
            | nora     | a transplant         | POST   | /plant-instances/transplant             | {"transplantedAt":"2026-12-01","items":[{"id":"<Tomate>","version":0,"bedId":"<Sur>","position":{"x":50,"y":50}}]}                                 |

        Examples: An editor in another location of the same owner
            | gardener | what                  | method | route                                     | body                                                                                                                                                 |
            | marta    | the location          | PATCH  | /locations/<Privada>                      | {"name":"Nuevo nombre"}                                                                                                                              |
            | marta    | the layout            | PATCH  | /locations/<Privada>/layout               | {"beds":[{"id":"<Secreto>","position":{"x":100,"y":400},"rotation":0}]}                                                                              |
            | marta    | a new greenhouse      | POST   | /locations/<Privada>/greenhouses          | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":300,"height":200}                                                                |
            | marta    | a greenhouse          | PATCH  | /locations/<Privada>/greenhouses/<Vivero> | {"name":"Nuevo nombre"}                                                                                                                              |
            | marta    | a new bed             | POST   | /beds                                     | {"id":"aaaaaaaa-0000-4000-8000-000000000001","name":"Nuevo","width":100,"height":100,"depth":30,"locationId":"<Privada>"}                            |
            | marta    | a bed                 | PATCH  | /beds/<Secreto>                           | {"name":"Nuevo nombre"}                                                                                                                              |
            | marta    | a copy of a bed       | POST   | /beds/<Secreto>/copies                    | {"includeCrops":false,"copies":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","position":{"x":100,"y":700}}]}                                         |
            | marta    | a new crop            | POST   | /plant-instances                          | {"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20},"bedId":"<Secreto>"}             |
            | marta    | new crops in a batch  | POST   | /plant-instances/batch                    | {"bedId":"<Secreto>","items":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","plantId":"<plantId>","sownAt":"2026-05-01","position":{"x":20,"y":20}}]} |
            | marta    | a crop                | PATCH  | /plant-instances/<Ajo>                    | {"variety":"Rosa"}                                                                                                                                   |
            | marta    | crops in a batch      | PATCH  | /plant-instances/batch                    | {"items":[{"id":"<Ajo>","version":0,"position":{"x":50,"y":50}}]}                                                                                    |
            | marta    | a transplant          | POST   | /plant-instances/transplant               | {"transplantedAt":"2026-12-01","items":[{"id":"<Ajo>","version":0,"bedId":"<Secreto>","position":{"x":50,"y":50}}]}                                  |
            | marta    | a move of a bed       | PATCH  | /beds/<Norte>                             | {"locationId":"<Privada>"}                                                                                                                           |
            | marta    | a transplant to a bed | POST   | /plant-instances/transplant               | {"transplantedAt":"2026-12-01","items":[{"id":"<Tomate>","version":0,"bedId":"<Secreto>","position":{"x":50,"y":50}}]}                               |
            | marta    | a foreign greenhouse  | PATCH  | /locations/<Huerta>/greenhouses/<Vivero>  | {"name":"Nuevo nombre"}                                                                                                                              |

    Scenario Outline: <gardener> cannot delete with <route>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1<route>"
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | route                                     |
            | andres   | /locations/<Huerta>                       |
            | andres   | /locations/<Huerta>/greenhouses/<Tunel>   |
            | andres   | /beds/<Norte>                             |
            | andres   | /plant-instances/<Tomate>?reason=mistake  |
            | nora     | /locations/<Huerta>                       |
            | nora     | /locations/<Huerta>/greenhouses/<Tunel>   |
            | nora     | /beds/<Norte>                             |
            | nora     | /plant-instances/<Tomate>?reason=mistake  |
            | marta    | /locations/<Privada>                      |
            | marta    | /locations/<Privada>/greenhouses/<Vivero> |
            | marta    | /beds/<Secreto>                           |
            | marta    | /plant-instances/<Ajo>?reason=mistake     |

    Scenario Outline: <gardener> cannot remove the crop <crop> in a batch
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a DELETE logged-in request to "/api/v1/plant-instances/batch" with body
            """
            { "items": [{ "id": "<<crop>>", "version": 0, "reason": "mistake" }] }
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | crop   |
            | andres   | Tomate |
            | nora     | Tomate |
            | marta    | Ajo    |

    Scenario: The owner deletes the location
        Given the gardener "lucia" is signed in
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 204
        And the stored location "Huerta" should be deleted but kept

    Scenario: An editor cannot delete the location
        Given the gardener "marta" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1/locations/<Huerta>"
        Then the response status code should be 403
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

    Scenario Outline: The canvas refuses <gardener> <what>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a <method> logged-in request to "/api/v1<route>" with body
            """
            <body>
            """
        Then the response status code should be 409
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | what                         | method | route                      | body                                                                                                         |
            | lucia    | a bed smaller than its crops | PATCH  | /beds/<Norte>              | {"width":40,"height":40}                                                                                     |
            | lucia    | a copy over another bed      | POST   | /beds/<Norte>/copies       | {"includeCrops":false,"copies":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","position":{"x":500,"y":100}}]} |
            | lucia    | a layout with an overlap     | PATCH  | /locations/<Huerta>/layout | {"beds":[{"id":"<Norte>","position":{"x":520,"y":120},"rotation":0}]}                                        |
            | marta    | a bed smaller than its crops | PATCH  | /beds/<Norte>              | {"width":40,"height":40}                                                                                     |
            | marta    | a copy over another bed      | POST   | /beds/<Norte>/copies       | {"includeCrops":false,"copies":[{"id":"aaaaaaaa-0000-4000-8000-000000000001","position":{"x":500,"y":100}}]} |
            | marta    | a layout with an overlap     | PATCH  | /locations/<Huerta>/layout | {"beds":[{"id":"<Norte>","position":{"x":520,"y":120},"rotation":0}]}                                        |

    Scenario: An editor cannot give the location the name of another one of its owner
        Given the gardener "marta" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a PATCH logged-in request to "/api/v1/locations/<Huerta>" with body
            """
            { "name": "Privada" }
            """
        Then the response status code should be 409
        And the response body should not hold the id of "Privada"
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

    Scenario Outline: <gardener> cannot overwrite a change saved from the same version
        Given the bed "Norte" is renamed to "Cambiado antes"
        And the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a PATCH logged-in request to "/api/v1/beds/<Norte>" with body
            """
            { "name": "Cambiado despues" }
            """
        Then the response status code should be 412
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | marta    |
