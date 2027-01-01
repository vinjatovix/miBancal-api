@locations
Feature: The log entries of a handover
    As someone who gives or receives plants
    I want the log of my garden to tell that day
    So that I can look back at what left and what arrived

    Background:
        Given today is "2026-05-20"
        And a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "irene" has an activated account
        And the gardener "pablo" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has these beds:
            | name  | type       |
            | Norte | raised_bed |
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has these beds:
            | name    | type      | x   | y |
            | Bandeja | seedbed   | 0   | 0 |
            | Tiesto  | container | 300 | 0 |
            | Cubo    | container | 600 | 0 |
        And the gardener "marta" edits the location "Huerta"
        And the gardener "nora" edits the location "Huerta"
        And the gardener "irene" edits the location "Terraza"
        And the bed "Bandeja" has these crops of the plant:
            | name   | status  | sownAt     | x  | y  |
            | tomate | growing | 2026-03-01 | 10 | 10 |
        And the bed "Tiesto" has these crops of the plant:
            | name   | status  | sownAt     | x  | y  |
            | menta  | growing | 2026-03-01 | 10 | 10 |
            | salvia | growing | 2026-03-02 | 40 | 10 |
        And the gardener "marta" handed over the crop "tomate" to the bed "Norte" as "tomate2" on "2026-05-10"
        And the gardener "marta" handed over the bed "Tiesto" to the location "Huerta" as "maceta" on "2026-05-11"
        And the gardener "marta" handed over the bed "Cubo" to the location "Huerta" as "vacia" on "2026-05-12"
        And the departure entry of "marta" about "tomate" is called "salida1"
        And the departure entry of "marta" about "Tiesto" is called "salida2"
        And the departure entry of "marta" about "Cubo" is called "salida3"
        And the arrival entry of "lucia" about "tomate2" is called "llegada1"
        And the arrival entry of "lucia" about "maceta" is called "llegada2"
        And the arrival entry of "lucia" about "vacia" is called "llegada3"

    Scenario Outline: <gardener> reads what left the garden of marta in the entry <entry>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "type": "handover", "locationId": "<Terraza>", "locationName": "Terraza", "details": { "direction": "departure" }, "recordedBy": "marta", <rest> }
            """
        And the response body should identify none of "Huerta, Norte"
        And the response body should not hold the id of "maceta"
        And response matches OpenAPI contract

        Examples:
            | gardener | entry   | rest                                                                                                                 |
            | marta    | salida1 | "scope": "instance", "date": "2026-05-10", "bedId": "<Bandeja>", "bedName": "Bandeja", "plantInstanceId": "<tomate>" |
            | marta    | salida2 | "scope": "bed", "date": "2026-05-11", "bedId": "<Tiesto>", "bedName": "Tiesto"                                       |
            | marta    | salida3 | "scope": "bed", "date": "2026-05-12", "bedId": "<Cubo>", "bedName": "Cubo"                                           |
            | irene    | salida1 | "scope": "instance", "date": "2026-05-10", "bedId": "<Bandeja>", "plantInstanceId": "<tomate>"                       |
            | irene    | salida2 | "scope": "bed", "date": "2026-05-11", "bedId": "<Tiesto>"                                                            |

    Scenario Outline: <gardener> reads what arrived in the garden of lucia in the entry <entry>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "type": "handover", "locationId": "<Huerta>", "locationName": "Huerta", "details": { "direction": "arrival" }, "recordedBy": "marta", <rest> }
            """
        And the response body should identify none of "Terraza, Bandeja"
        And the response body should not hold the id of "Tiesto"
        And response matches OpenAPI contract

        Examples:
            | gardener | entry    | rest                                                                                                              |
            | lucia    | llegada1 | "scope": "instance", "date": "2026-05-10", "bedId": "<Norte>", "bedName": "Norte", "plantInstanceId": "<tomate2>" |
            | lucia    | llegada2 | "scope": "bed", "date": "2026-05-11", "bedId": "<maceta>", "bedName": "Tiesto"                                    |
            | lucia    | llegada3 | "scope": "bed", "date": "2026-05-12", "bedId": "<vacia>", "bedName": "Cubo"                                       |
            | nora     | llegada1 | "scope": "instance", "date": "2026-05-10", "bedId": "<Norte>", "plantInstanceId": "<tomate2>"                     |
            | nora     | llegada2 | "scope": "bed", "date": "2026-05-11", "bedId": "<maceta>"                                                         |
            | marta    | llegada3 | "scope": "bed", "date": "2026-05-12", "bedId": "<vacia>"                                                          |

    Scenario Outline: <gardener> reads which crops went with <entry>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 200
        And the crops of the entry should be <crops>
        And response matches OpenAPI contract

        Examples:
            | gardener | entry    | crops                         |
            | marta    | salida1  | "tomate"                      |
            | marta    | salida2  | "menta, salvia"               |
            | marta    | salida3  | none                          |
            | irene    | salida2  | "menta, salvia"               |
            | lucia    | llegada1 | "tomate2"                     |
            | lucia    | llegada2 | "maceta menta, maceta salvia" |
            | lucia    | llegada3 | none                          |
            | nora     | llegada2 | "maceta menta, maceta salvia" |
            | marta    | llegada2 | "maceta menta, maceta salvia" |

    Scenario Outline: <gardener> lists the entries that belong to the gardens within reach
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<entries>"
        And response matches OpenAPI contract

        Examples:
            | gardener | entries                                                 |
            | marta    | salida1, salida2, salida3, llegada1, llegada2, llegada3 |
            | irene    | salida1, salida2, salida3                               |
            | lucia    | llegada1, llegada2, llegada3                            |
            | nora     | llegada1, llegada2, llegada3                            |
            | pablo    |                                                         |

    Scenario: marta lists only what left once lucia stops sharing
        Given the gardener "marta" stopped editing the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed ids should be exactly those of "salida1, salida2, salida3"
        And response matches OpenAPI contract

    Scenario Outline: marta gets <status> for <entry> once lucia stops sharing
        Given the gardener "marta" stopped editing the location "Huerta"
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | entry    | status |
            | salida1  | 200    |
            | salida2  | 200    |
            | llegada1 | 404    |
            | llegada2 | 404    |

    Scenario: The filter by type returns only the handovers
        Given the cultivation log of the gardener "marta" holds:
            | name  | type     | crop   | bed     | location | author | date       |
            | riego | watering | tomate | Bandeja | Terraza  | marta  | 2026-05-01 |
        And the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries?filter[type][eq]=handover"
        Then the response status code should be 200
        And the listed ids should be exactly those of "salida1, salida2, salida3, llegada1, llegada2, llegada3"
        And response matches OpenAPI contract

    Scenario Outline: The owner <gardener> deletes <entry> and the entry of the other person stays
        Given the gardener "<gardener>" is signed in
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 204
        And no cultivation log entry should be stored with id "<<entry>>"
        And the gardener "<other>" should read from "/api/v1/cultivation-log-entries/<<kept>>" a body containing
            """
            { "id": "<<kept>>", "type": "handover" }
            """
        And the cultivation log of "<other>" should hold 3 entries
        And response matches OpenAPI contract

        Examples:
            | gardener | entry    | other | kept     |
            | marta    | salida1  | lucia | llegada1 |
            | marta    | salida2  | lucia | llegada2 |
            | lucia    | llegada1 | marta | salida1  |
            | lucia    | llegada2 | marta | salida2  |

    Scenario Outline: <gardener> gets <status> when deleting <entry>
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be <status>
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | entry    | status |
            | marta    | llegada1 | 403    |
            | marta    | llegada2 | 403    |
            | nora     | llegada1 | 403    |
            | nora     | llegada2 | 403    |
            | irene    | salida1  | 403    |
            | irene    | salida2  | 403    |
            | nora     | salida1  | 404    |
            | irene    | llegada1 | 404    |
            | lucia    | salida1  | 404    |
            | lucia    | salida2  | 404    |
            | pablo    | salida1  | 404    |
            | pablo    | llegada1 | 404    |

    Scenario Outline: marta finds nothing to delete in <entry> once lucia stops sharing
        Given the gardener "marta" stopped editing the location "Huerta"
        And the gardener "marta" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a DELETE logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 404
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | entry    |
            | llegada1 |
            | llegada2 |

    Scenario: A confirmed sowing stays in the log of who sowed, and the crop that arrives is not confirmed
        Given the gardener "marta" confirmed these sowings:
            | name | count | bed     | sownAt     |
            | haba | 2     | Bandeja | 2026-05-01 |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            {
              "handedOverAt": "2026-05-20",
              "items": [
                { "id": "<haba1>", "version": 0, "bedId": "<Norte>", "position": { "x": 50, "y": 50 } },
                { "id": "<haba2>", "version": 0, "bedId": "<Norte>", "position": { "x": 70, "y": 50 } }
              ]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crops of the response are called "nueva1, nueva2"
        And the crops "nueva1, nueva2" should not be stored as sown in the garden
        And the log of "lucia" should hold no sowing entry
        And the log of "lucia" should hold no thinning entry
        And the log of "marta" should hold no thinning entry
        And the log of "marta" should hold these sowing entries:
            | bed     | date       | crops |
            | Bandeja | 2026-05-01 | haba  |

    Scenario: A crop that arrived cannot be confirmed as sown
        Given the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/plant-instances/<tomate2>" with body
            """
            { "sownHere": true }
            """
        Then the response status code should be 400
        And response matches OpenAPI contract
        And the response errors should have exactly the keys "sownHere"
        And the log of "lucia" should hold no sowing entry

    Scenario: The planting of a bought seedling stays in the log of who gave it, and the crop that arrives has no record of it
        Given the gardener "marta" planted these bought seedlings:
            | name  | bed     | plantedAt  | nursery           |
            | fresa | Bandeja | 2026-05-01 | Vivero del barrio |
        And the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            {
              "handedOverAt": "2026-05-20",
              "items": [{ "id": "<fresa>", "version": 0, "bedId": "<Norte>", "position": { "x": 50, "y": 50 } }]
            }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crops of the response are called "nueva"
        And the crops "nueva" should not be stored as bought
        And the log of "lucia" should hold no seedlingPlanting entry
        And the log of "marta" should hold these seedlingPlanting entries:
            | bed     | date       | nursery           | crops |
            | Bandeja | 2026-05-01 | Vivero del barrio | fresa |
