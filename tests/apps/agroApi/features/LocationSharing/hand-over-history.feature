@locations
Feature: What the giver keeps after a handover
    As someone who gave plants to another person
    I want my log and the history of my beds to stay as they were
    So that the work I did still counts for me, and only for me

    Background:
        Given today is "2026-05-20"
        And a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "irene" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has these beds:
            | name  | type       |
            | Norte | raised_bed |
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
            | lechuga | growing | 2026-03-02 | 50 | 10 |
        And the crop "pepino" of the plant stood in these beds:
            | bed     | since      |
            | Bandeja |            |
            | Estante | 2026-04-15 |
        And the bed "Tiesto" has these crops of the plant:
            | name     | status  | sownAt     | x  | y  |
            | pimiento | growing | 2026-03-03 | 10 | 10 |
        And the cultivation log of the gardener "marta" holds:
            | name    | type     | crop   | bed     | location | author | date       | notes      |
            | riego   | watering | tomate | Bandeja | Terraza  | marta  | 2026-04-01 | A bit more |
            | aporque | pruning  |        | Tiesto  | Terraza  | irene  | 2026-04-02 |            |
        And the gardener "marta" handed over the crop "tomate" to the bed "Norte" as "tomate2" on "2026-05-12"
        And the gardener "marta" handed over the crop "pepino" to the bed "Norte" as "pepino2" on "2026-05-13"
        And the gardener "marta" handed over the bed "Tiesto" to the location "Huerta" as "nuevo" on "2026-05-14"
        And the departure entry of "marta" about "tomate" is called "salida1"
        And the departure entry of "marta" about "pepino" is called "salida2"
        And the departure entry of "marta" about "Tiesto" is called "salida3"
        And the arrival entry of "lucia" about "tomate2" is called "llegada1"
        And the arrival entry of "lucia" about "pepino2" is called "llegada2"
        And the arrival entry of "lucia" about "nuevo" is called "llegada3"

    Scenario Outline: <gardener> still reads the work that was done before the handover
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed ids should be exactly those of "<entries>"
        And response matches OpenAPI contract

        Examples:
            | gardener | entries                                                                 |
            | marta    | riego, aporque, salida1, salida2, salida3, llegada1, llegada2, llegada3 |
            | irene    | riego, aporque, salida1, salida2, salida3                               |

    Scenario Outline: The entry "<entry>" stays as it was written
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 200
        And the response body should contain
            """
            <body>
            """
        And response matches OpenAPI contract

        Examples:
            | entry   | body                                                                                                                                                                  |
            | riego   | { "type": "watering", "bedId": "<Bandeja>", "bedName": "Bandeja", "plantInstanceId": "<tomate>", "date": "2026-04-01", "notes": "A bit more", "recordedBy": "marta" } |
            | aporque | { "type": "pruning", "bedId": "<Tiesto>", "bedName": "Tiesto", "locationName": "Terraza", "date": "2026-04-02", "recordedBy": "irene" }                               |

    Scenario Outline: <gardener> reads only the arrivals, and nothing of the work done before them
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries"
        Then the response status code should be 200
        And the listed ids should be exactly those of "llegada1, llegada2, llegada3"
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | nora     |

    Scenario Outline: The entry "<entry>" does not exist for <gardener>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/cultivation-log-entries/<<entry>>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        Examples:
            | gardener | entry   |
            | lucia    | riego   |
            | lucia    | aporque |
            | nora     | riego   |
            | nora     | aporque |

    Scenario Outline: <gardener> reads the stays of the crops in the beds that they left
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][in]=<Bandeja>,<Estante>"
        Then the response status code should be 200
        And the history should hold the stays:
            | crop   | bed     | enteredAt  | endedAt    | endReason    |
            | pepino | Estante | 2026-04-15 | 2026-05-13 | handed_over  |
            | tomate | Bandeja | 2026-03-01 | 2026-05-12 | handed_over  |
            | pepino | Bandeja | 2026-03-01 | 2026-04-15 | transplanted |
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | irene    |

    Scenario Outline: The history of the beds that the crops left is empty for <gardener>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][in]=<Bandeja>,<Estante>"
        Then the response status code should be 200
        And the history should hold only the crops of ""
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | nora     |

    Scenario Outline: The history of the container that was handed over is not available to <gardener>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][eq]=<Tiesto>"
        Then the response status code should be 200
        And the history should hold only the crops of ""
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | irene    |
            | lucia    |

    Scenario Outline: <gardener> no longer finds the crops that left among those of the garden
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances?filter[bedId][eq]=<Bandeja>"
        Then the response status code should be 200
        And the listed ids should be exactly those of "lechuga"
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | irene    |

    Scenario Outline: <gardener> cannot open a crop that left the garden
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<tomate>"
        Then the response status code should be 404
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | marta    |
            | irene    |

    Scenario: The crop that arrived names no seed lot of the giver
        Given the gardener "marta" has these seed lots of the plant:
            | name  | variety  |
            | Sobre | Marmande |
        And the bed "Bandeja" has these crops of the plant:
            | name     | status  | sownAt     | lot   | hole  | x  | y  |
            | sembrada | growing | 2026-03-01 | Sobre | golpe | 80 | 10 |
        And the gardener "marta" handed over the crop "sembrada" to the bed "Norte" as "sembrada2" on "2026-05-12"
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<sembrada2>"
        Then the response status code should be 200
        And the response body should not have the fields "seedLotId,holeId"
        And the response body should not hold the id of "Sobre"
        And response matches OpenAPI contract
