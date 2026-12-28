@locations
Feature: What each person sees after a handover
    As someone who gives or receives plants
    I want each person to see only what is in the gardens that they own or edit
    So that a gift does not tell anything about the garden it came from

    Background:
        Given today is "2026-05-20"
        And a family exists
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent |
            | harvest   | 5000      | sowing    |
        And the gardener "lucia" is the user of the shared tests
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "irene" has an activated account
        And the gardener "pablo" has an activated account
        And a site "Huerta" at 40.4168, -3.7038
        And the location "Huerta" has these beds:
            | name  | type       | x | y |
            | Norte | raised_bed | 0 | 0 |
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has these beds:
            | name    | type      | x   | y |
            | Bandeja | seedbed   | 0   | 0 |
            | Estante | seedbed   | 300 | 0 |
            | Tiesto  | container | 600 | 0 |
        And the gardener "marta" edits the location "Huerta"
        And the gardener "nora" edits the location "Huerta"
        And the gardener "irene" edits the location "Terraza"
        And the bed "Bandeja" has these crops of the plant:
            | name    | status  | sownAt     | x  | y  |
            | tomate  | growing | 2026-03-01 | 10 | 10 |
            | cebolla | growing | 2026-03-01 | 30 | 10 |
            | lechuga | growing | 2026-03-01 | 60 | 10 |
        And the bed "Tiesto" has these crops of the plant:
            | name     | status  | sownAt     | x  | y  |
            | pimiento | growing | 2026-03-01 | 10 | 10 |
            | albahaca | growing | 2026-03-01 | 40 | 10 |
        And the cultivation log of the gardener "marta" holds:
            | name  | type     | crop   | bed     | location | author | date       |
            | riego | watering | tomate | Bandeja | Terraza  | marta  | 2026-04-01 |
            | abono | watering |        | Tiesto  | Terraza  | irene  | 2026-04-02 |
        And the gardener "marta" handed over the crop "tomate" to the bed "Norte" as "llegado" on "2026-05-12"
        And the gardener "marta" handed over the crop "cebolla" to the bed "Norte" as "cebolla2" on "2026-05-12"
        And the gardener "marta" handed over the bed "Tiesto" to the location "Huerta" as "nuevo" on "2026-05-13"
        And the crop "cebolla2" was harvested on "2026-05-16"
        And the crop "nuevo albahaca" was harvested on "2026-05-16"
        And the departure entry of "marta" about "tomate" is called "salida1"
        And the departure entry of "marta" about "Tiesto" is called "salida2"
        And the arrival entry of "lucia" about "llegado" is called "llegada1"
        And the arrival entry of "lucia" about "nuevo" is called "llegada2"
        And site "Huerta" recorded 14 to 26 °C on each of the last 80 days
        And site "Huerta" has a forecast of 14 to 26 °C for the next 16 days

    Scenario Outline: <gardener> learns nothing of the garden that the plants left from <route>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 200
        And the response body should identify none of "Terraza, Bandeja, Estante"
        And the response body should hold the id of none of "Tiesto, tomate, cebolla, lechuga, pimiento, albahaca, riego, abono, salida1, salida2"
        And response matches OpenAPI contract

        Examples:
            | gardener | route                                                                      |
            | lucia    | /plant-instances/<llegado>?include=thermalProgress                         |
            | lucia    | /plant-instances/<nuevo pimiento>?include=thermalProgress                  |
            | lucia    | /beds/<nuevo>?include=plantInstances,location                              |
            | lucia    | /beds/<Norte>?include=plantInstances,location                              |
            | lucia    | /beds?filter[locationId]=<Huerta>&include=plantInstances,location          |
            | lucia    | /plant-instances?filter[bedId][in]=<Norte>,<nuevo>&include=thermalProgress |
            | lucia    | /plant-instances/history?filter[bedId][in]=<Norte>,<nuevo>                 |
            | lucia    | /locations/<Huerta>/layout                                                 |
            | lucia    | /cultivation-log-entries                                                   |
            | lucia    | /cultivation-log-entries/<llegada1>                                        |
            | lucia    | /cultivation-log-entries/<llegada2>                                        |
            | nora     | /plant-instances/<llegado>?include=thermalProgress                         |
            | nora     | /plant-instances/<nuevo pimiento>?include=thermalProgress                  |
            | nora     | /beds/<nuevo>?include=plantInstances,location                              |
            | nora     | /beds/<Norte>?include=plantInstances,location                              |
            | nora     | /beds?filter[locationId]=<Huerta>&include=plantInstances,location          |
            | nora     | /plant-instances?filter[bedId][in]=<Norte>,<nuevo>&include=thermalProgress |
            | nora     | /plant-instances/history?filter[bedId][in]=<Norte>,<nuevo>                 |
            | nora     | /locations/<Huerta>/layout                                                 |
            | nora     | /cultivation-log-entries                                                   |
            | nora     | /cultivation-log-entries/<llegada1>                                        |
            | nora     | /cultivation-log-entries/<llegada2>                                        |
            | nora     | /users/me/export                                                           |

    Scenario Outline: marta learns nothing of the garden that received the plants from <route>
        Given the gardener "marta" stopped editing the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 200
        And the response body should identify none of "Huerta, Norte"
        And the response body should hold the id of none of "nuevo, llegado, cebolla2, nuevo pimiento, nuevo albahaca"
        And the response body should not echo "lucia"
        And response matches OpenAPI contract

        Examples:
            | route                                                         |
            | /cultivation-log-entries                                      |
            | /cultivation-log-entries/<salida1>                            |
            | /cultivation-log-entries/<salida2>                            |
            | /plant-instances/history?filter[bedId][in]=<Bandeja>,<Tiesto> |
            | /plant-instances?filter[bedId][eq]=<Bandeja>                  |
            | /locations/<Terraza>/layout                                   |
            | /beds                                                         |

    Scenario: The records of each person name nothing of the other garden
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<salida2>"
        Then the response status code should be 200
        And the stored records of "marta" should identify none of "Huerta, Norte"
        And the stored records of "marta" should hold the id of none of "nuevo, llegado, cebolla2, nuevo pimiento, nuevo albahaca"
        And the stored records of "lucia" should identify none of "Terraza, Bandeja, Estante"
        And the stored records of "lucia" should hold the id of none of "Tiesto, tomate, cebolla, pimiento, albahaca"
        And response matches OpenAPI contract

    Scenario Outline: <gardener> reads what arrived from <route>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 200
        And response matches OpenAPI contract

        Examples:
            | gardener | route                             |
            | lucia    | /beds/<nuevo>                     |
            | lucia    | /plant-instances/<nuevo pimiento> |
            | lucia    | /plant-instances/<llegado>        |
            | marta    | /beds/<nuevo>                     |
            | marta    | /plant-instances/<nuevo pimiento> |
            | marta    | /plant-instances/<llegado>        |
            | nora     | /beds/<nuevo>                     |
            | nora     | /plant-instances/<nuevo pimiento> |
            | nora     | /plant-instances/<llegado>        |

    Scenario Outline: <gardener> changes what arrived at <route>
        Given the gardener "<gardener>" is signed in
        And I use If-Match '"<version>"'
        When I send a PATCH logged-in request to "/api/v1<route>" with body
            """
            <body>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            <body>
            """
        And response matches OpenAPI contract

        Examples:
            | gardener | route                             | version | body                 |
            | lucia    | /beds/<nuevo>                     | 0       | { "name": "Other" }  |
            | lucia    | /plant-instances/<nuevo pimiento> | 0       | { "notes": "Other" } |
            | lucia    | /plant-instances/<llegado>        | 0       | { "notes": "Other" } |
            | marta    | /beds/<nuevo>                     | 0       | { "name": "Other" }  |
            | marta    | /plant-instances/<nuevo pimiento> | 0       | { "notes": "Other" } |
            | marta    | /plant-instances/<llegado>        | 0       | { "notes": "Other" } |
            | nora     | /beds/<nuevo>                     | 0       | { "name": "Other" }  |
            | nora     | /plant-instances/<nuevo pimiento> | 0       | { "notes": "Other" } |
            | nora     | /plant-instances/<llegado>        | 0       | { "notes": "Other" } |

    Scenario Outline: <gardener> finds nothing at <route>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 404
        And the response body should not echo "Tiesto"
        And response matches OpenAPI contract

        Examples: What arrived
            | gardener | route                             |
            | irene    | /beds/<nuevo>                     |
            | irene    | /plant-instances/<nuevo pimiento> |
            | irene    | /plant-instances/<llegado>        |
            | pablo    | /beds/<nuevo>                     |
            | pablo    | /plant-instances/<nuevo pimiento> |
            | pablo    | /plant-instances/<llegado>        |

        Examples: What was given
            | gardener | route                       |
            | marta    | /beds/<Tiesto>              |
            | marta    | /plant-instances/<pimiento> |
            | marta    | /plant-instances/<tomate>   |
            | irene    | /beds/<Tiesto>              |
            | irene    | /plant-instances/<pimiento> |
            | irene    | /plant-instances/<tomate>   |
            | lucia    | /beds/<Tiesto>              |
            | lucia    | /plant-instances/<pimiento> |
            | lucia    | /plant-instances/<tomate>   |
            | nora     | /beds/<Tiesto>              |
            | nora     | /plant-instances/<pimiento> |
            | nora     | /plant-instances/<tomate>   |
            | pablo    | /beds/<Tiesto>              |
            | pablo    | /plant-instances/<pimiento> |
            | pablo    | /plant-instances/<tomate>   |

        Examples: The earlier entries of the log
            | gardener | route                            |
            | lucia    | /cultivation-log-entries/<riego> |
            | lucia    | /cultivation-log-entries/<abono> |
            | nora     | /cultivation-log-entries/<riego> |
            | nora     | /cultivation-log-entries/<abono> |
            | pablo    | /cultivation-log-entries/<riego> |
            | pablo    | /cultivation-log-entries/<abono> |

    Scenario Outline: marta finds nothing at <route> once lucia stops sharing
        Given the gardener "marta" stopped editing the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1<route>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        Examples:
            | route                             |
            | /beds/<nuevo>                     |
            | /plant-instances/<nuevo pimiento> |
            | /plant-instances/<llegado>        |
            | /beds/<Tiesto>                    |
            | /plant-instances/<pimiento>       |
            | /plant-instances/<tomate>         |

    Scenario Outline: marta changes nothing at <route> once lucia stops sharing
        Given the gardener "marta" stopped editing the location "Huerta"
        And the gardener "marta" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1<route>" with body
            """
            <body>
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | route                             | body                 |
            | /beds/<nuevo>                     | { "name": "Other" }  |
            | /plant-instances/<nuevo pimiento> | { "notes": "Other" } |
            | /plant-instances/<llegado>        | { "notes": "Other" } |

    Scenario Outline: <gardener> changes nothing of what was given at <route>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"1"'
        When I send a <method> logged-in request to "/api/v1<route>" with body
            """
            <body>
            """
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | method | route                       | body                 |
            | marta    | PATCH  | /beds/<Tiesto>              | { "name": "Other" }  |
            | marta    | PATCH  | /plant-instances/<pimiento> | { "notes": "Other" } |
            | marta    | PATCH  | /plant-instances/<tomate>   | { "notes": "Other" } |
            | irene    | PATCH  | /beds/<Tiesto>              | { "name": "Other" }  |
            | irene    | PATCH  | /plant-instances/<pimiento> | { "notes": "Other" } |
            | irene    | PATCH  | /plant-instances/<tomate>   | { "notes": "Other" } |
            | lucia    | PATCH  | /beds/<Tiesto>              | { "name": "Other" }  |
            | lucia    | PATCH  | /plant-instances/<pimiento> | { "notes": "Other" } |
            | lucia    | PATCH  | /plant-instances/<tomate>   | { "notes": "Other" } |
            | nora     | PATCH  | /beds/<Tiesto>              | { "name": "Other" }  |
            | nora     | PATCH  | /plant-instances/<pimiento> | { "notes": "Other" } |
            | nora     | PATCH  | /plant-instances/<tomate>   | { "notes": "Other" } |
            | pablo    | PATCH  | /beds/<Tiesto>              | { "name": "Other" }  |
            | pablo    | PATCH  | /plant-instances/<pimiento> | { "notes": "Other" } |
            | pablo    | PATCH  | /plant-instances/<tomate>   | { "notes": "Other" } |

    Scenario Outline: <gardener> removes nothing of what was given at <route>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"1"'
        When I send a DELETE logged-in request to "/api/v1<route>"
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | route                                   |
            | marta    | /beds/<Tiesto>                          |
            | marta    | /plant-instances/<pimiento>?reason=dead |
            | marta    | /plant-instances/<tomate>?reason=dead   |
            | irene    | /beds/<Tiesto>                          |
            | irene    | /plant-instances/<pimiento>?reason=dead |
            | irene    | /plant-instances/<tomate>?reason=dead   |
            | lucia    | /beds/<Tiesto>                          |
            | lucia    | /plant-instances/<pimiento>?reason=dead |
            | lucia    | /plant-instances/<tomate>?reason=dead   |
            | nora     | /beds/<Tiesto>                          |
            | nora     | /plant-instances/<pimiento>?reason=dead |
            | nora     | /plant-instances/<tomate>?reason=dead   |
            | pablo    | /beds/<Tiesto>                          |
            | pablo    | /plant-instances/<pimiento>?reason=dead |
            | pablo    | /plant-instances/<tomate>?reason=dead   |

    Scenario Outline: <gardener> reads the history of the beds that the crops left as <crops>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][eq]=<Bandeja>&filter[endReason][eq]=handed_over"
        Then the response status code should be 200
        And the history should hold only the crops of "<crops>"
        And response matches OpenAPI contract

        Examples:
            | gardener | crops           |
            | marta    | tomate, cebolla |
            | irene    | tomate, cebolla |
            | lucia    |                 |
            | nora     |                 |
            | pablo    |                 |

    Scenario Outline: <gardener> reads the earlier work on what was given, in <entry>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 200
        And response matches OpenAPI contract

        Examples:
            | gardener | entry |
            | marta    | riego |
            | marta    | abono |
            | irene    | riego |
            | irene    | abono |

    Scenario: The receiver who edits the garden of the giver still reads that garden
        Given the gardener "lucia" edits the location "Terraza"
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][eq]=<Bandeja>"
        Then the response status code should be 200
        And the history should hold only the crops of "tomate, cebolla"
        And the gardener "lucia" should read from "/api/v1/plant-instances/<lechuga>" a body containing
            """
            { "id": "<lechuga>", "bedId": "<Bandeja>" }
            """
        And the gardener "lucia" should read from "/api/v1/cultivation-log-entries/<salida1>" a body containing
            """
            { "id": "<salida1>", "details": { "direction": "departure" } }
            """
        And the gardener "lucia" should get a 404 from "/api/v1/plant-instances/<tomate>"
        And response matches OpenAPI contract

    Scenario Outline: A copy that <gardener> makes of the container received is of its owner and starts today
        Given the gardener "<gardener>" is signed in
        When I send a POST logged-in request to "/api/v1/beds/<nuevo>/copies" with body
            """
            { "includeCrops": true, "copies": [{ "id": "aaaaaaaa-0000-4000-8000-000000000001", "position": { "x": 100, "y": 700 } }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crops of the bed with id "aaaaaaaa-0000-4000-8000-000000000001" should be 1 of "lucia", sown on "2026-05-20", without an arrival

        Examples:
            | gardener |
            | lucia    |
            | nora     |
