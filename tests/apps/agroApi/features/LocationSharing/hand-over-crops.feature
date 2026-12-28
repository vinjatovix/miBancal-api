@locations
Feature: Hand over crops to a shared garden
    As someone who helps in the garden of another person
    I want to give them some of my plants
    So that the plants go on in their garden and I keep my own history

    Background:
        Given today is "2026-05-20"
        And a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "elena" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has these beds:
            | name  | type       | x   | y |
            | Norte | raised_bed | 0   | 0 |
            | Sur   | seedbed    | 300 | 0 |
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has these beds:
            | name    | type    | x   | y |
            | Bandeja | seedbed | 0   | 0 |
            | Estante | seedbed | 300 | 0 |
        And the gardener "marta" edits the location "Huerta"
        And the gardener "marta" is signed in

    Scenario: The crops arrive in the order sent, and only they and their closed originals remain
        Given the bed "Bandeja" has these crops of the plant:
            | name  | status  | sownAt     | x  | y  |
            | mata1 | growing | 2026-03-01 | 10 | 10 |
            | mata2 | growing | 2026-03-02 | 30 | 10 |
            | mata3 | growing | 2026-03-03 | 50 | 10 |
        And the bed "Estante" has these crops of the plant:
            | name  | status  | sownAt     | x  | y  |
            | mata4 | growing | 2026-03-04 | 10 | 10 |
            | mata5 | growing | 2026-03-05 | 30 | 10 |
            | mata6 | growing | 2026-03-06 | 50 | 10 |
        And the gardener "lucia" holds the layout tag of the location "Huerta"
        And the gardener "marta" holds the layout tag of the location "Terraza"
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            {
              "handedOverAt": "2026-05-20",
              "items": [
                { "id": "<mata6>", "version": 0, "bedId": "<Norte>", "position": { "x": 10, "y": 10 } },
                { "id": "<mata1>", "version": 0, "bedId": "<Norte>", "position": { "x": 30, "y": 10 } },
                { "id": "<mata2>", "version": 0, "bedId": "<Norte>", "position": { "x": 50, "y": 10 } },
                { "id": "<mata3>", "version": 0, "bedId": "<Norte>", "position": { "x": 70, "y": 10 } },
                { "id": "<mata4>", "version": 0, "bedId": "<Norte>" },
                { "id": "<mata5>", "version": 0, "bedId": "<Norte>" }
              ]
            }
            """
        Then the response status code should be 201
        And the response should not have an ETag
        And response matches OpenAPI contract
        And the crops of the response are called "nueva6, nueva1, nueva2, nueva3, nueva4, nueva5"
        And the response body should identify none of "mata1, mata2, mata3, mata4, mata5, mata6, Bandeja, Estante, Terraza"
        And the stored crop "nueva6" should be exactly:
            """
            {
              "userId": "<lucia>", "bedId": "<Norte>", "plantId": "<plantId>", "sownAt": "2026-03-06",
              "position": { "x": 10, "y": 10 }, "growthStatus": "growing",
              "arrival": { "arrivedAt": "2026-05-20" }, "instanceStatus": "active", "version": 0
            }
            """
        And the stored crop "nueva6" should have been created by "marta"
        And the bed "Norte" should hold 6 active crops
        And the bed "Bandeja" should hold 0 active crops
        And the bed "Estante" should hold 0 active crops
        And the stored crop "mata1" should be removed with reason "handed_over", end day "2026-05-20" and growth status "growing"
        And the stored crop "mata6" should be removed with reason "handed_over", end day "2026-05-20" and growth status "growing"
        And the beds "Norte, Bandeja, Estante" should be stored at version 1
        And the handover entries of "marta" should be exactly:
            | direction | bed     | location | crop  | date       | author |
            | departure | Estante | Terraza  | mata6 | 2026-05-20 | marta  |
            | departure | Bandeja | Terraza  | mata1 | 2026-05-20 | marta  |
            | departure | Bandeja | Terraza  | mata2 | 2026-05-20 | marta  |
            | departure | Bandeja | Terraza  | mata3 | 2026-05-20 | marta  |
            | departure | Estante | Terraza  | mata4 | 2026-05-20 | marta  |
            | departure | Estante | Terraza  | mata5 | 2026-05-20 | marta  |
        And the handover entries of "lucia" should be exactly:
            | direction | bed   | location | crop   | date       | author |
            | arrival   | Norte | Huerta   | nueva6 | 2026-05-20 | marta  |
            | arrival   | Norte | Huerta   | nueva1 | 2026-05-20 | marta  |
            | arrival   | Norte | Huerta   | nueva2 | 2026-05-20 | marta  |
            | arrival   | Norte | Huerta   | nueva3 | 2026-05-20 | marta  |
            | arrival   | Norte | Huerta   | nueva4 | 2026-05-20 | marta  |
            | arrival   | Norte | Huerta   | nueva5 | 2026-05-20 | marta  |
        And the stored records of "lucia" should identify none of "mata1, mata2, mata3, mata4, mata5, mata6, Bandeja, Estante, Terraza"
        And the stored records of "marta" should identify none of "nueva1, nueva2, nueva3, nueva4, nueva5, nueva6, Norte, Huerta"
        And the layout tag that "lucia" held should be outdated
        And the layout tag that "marta" held should be outdated
        And the outbox eventNames in _id order should be "plant-instance.removed, plant-instance.removed, plant-instance.removed, plant-instance.removed, plant-instance.removed, plant-instance.removed"

    Scenario Outline: A crop <case> arrives with its origin and nothing of the account it left
        Given the gardener "marta" has these seed lots of the plant:
            | name    | variety  | deleted |
            | Sobre   | Marmande |         |
            | Gastado | Raf      | yes     |
        And the bed "Bandeja" has these crops of the plant:
            | name | status   | sownAt     | germinatedAt | variety   | lot   | notes         | hole   | boughtOn | arrivedOn | estimated   | x  | y  |
            | mata | <status> | 2026-03-01 | <germinated> | <variety> | <lot> | Behind a wall | <hole> | <bought> | <arrived> | <estimated> | 20 | 20 |
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 0, "bedId": "<<target>>" }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crops of the response are called "nueva"
        And the stored crop "nueva" should be exactly:
            """
            {
              "userId": "<lucia>", "bedId": "<<target>>", "plantId": "<plantId>", "sownAt": "2026-03-01", <origin>
              "growthStatus": "<arrives>", "arrival": <arrival>, "instanceStatus": "active", "version": 0
            }
            """

        Examples:
            | case                            | status  | germinated | variety | lot     | hole  | bought     | arrived    | estimated | target | arrives | origin                                               | arrival                                                |
            | sown from a lot with no variety | growing | 2026-03-10 |         | Sobre   | golpe |            |            |           | Norte  | growing | "germinatedAt": "2026-03-10", "variety": "Marmande", | { "arrivedAt": "2026-05-20" }                          |
            | of a deleted lot                | growing |            |         | Gastado |       |            |            |           | Norte  | growing | "variety": "Raf",                                    | { "arrivedAt": "2026-05-20" }                          |
            | with a variety of its own       | growing |            | Cherry  | Sobre   |       |            |            |           | Norte  | growing | "variety": "Cherry",                                 | { "arrivedAt": "2026-05-20" }                          |
            | just sown, out of a seedbed     | seeded  |            |         |         |       |            |            |           | Norte  | planted |                                                      | { "arrivedAt": "2026-05-20" }                          |
            | just sown, to another seedbed   | seeded  |            |         |         |       |            |            |           | Sur    | seeded  |                                                      | { "arrivedAt": "2026-05-20" }                          |
            | bought with an estimated sowing | planted |            |         |         |       | 2026-04-01 |            | yes       | Norte  | planted |                                                      | { "arrivedAt": "2026-05-20", "sownAtEstimated": true } |
            | bought with a known sowing      | planted |            |         |         |       | 2026-04-01 |            |           | Norte  | planted |                                                      | { "arrivedAt": "2026-05-20" }                          |
            | that had arrived from others    | growing |            |         |         |       |            | 2026-04-01 | yes       | Norte  | growing |                                                      | { "arrivedAt": "2026-05-20", "sownAtEstimated": true } |

    Scenario: The seeds of a hole that stay keep it, and those that leave lose it
        Given the bed "Bandeja" has these crops of the plant:
            | name | status | hole  | x  | y  |
            | s1   | seeded | golpe | 20 | 20 |
            | s2   | seeded | golpe | 20 | 20 |
            | s3   | seeded | golpe | 20 | 20 |
            | s4   | seeded | golpe | 20 | 20 |
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-20", "items": [{ "id": "<s1>", "version": 0, "bedId": "<Norte>" }, { "id": "<s2>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crops of the response are called "n1, n2"
        And the crops "s3, s4" should be stored in the hole "golpe"
        And the crops "n1, n2" should be stored in no hole

    Scenario: A handover noted some days later counts from the day it happened
        Given the bed "Bandeja" has these crops of the plant:
            | name | status  | sownAt     | x  | y  |
            | mata | growing | 2026-03-01 | 20 | 20 |
        And the cultivation log of the gardener "marta" holds:
            | name  | type     | crop | bed     | location | author | date       |
            | riego | watering | mata | Bandeja | Terraza  | marta  | 2026-05-18 |
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "2026-05-16", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }] }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the crops of the response are called "nueva"
        And the stored crop "mata" should be removed with reason "handed_over", end day "2026-05-16" and growth status "growing"
        And the handover entries of "marta" should be exactly:
            | direction | bed     | location | crop | date       | author |
            | departure | Bandeja | Terraza  | mata | 2026-05-16 | marta  |
        And the handover entries of "lucia" should be exactly:
            | direction | bed   | location | crop  | date       | author |
            | arrival   | Norte | Huerta   | nueva | 2026-05-16 | marta  |
        And the cultivation log of "marta" should hold 2 entries
        And the cultivation log of "lucia" should hold 1 entry

    Scenario Outline: A request with <case> is refused before anything is looked up
        Given the bed "Bandeja" has these crops of the plant:
            | name | x  | y  |
            | mata | 20 | 20 |
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            <body>
            """
        Then the response status code should be 400
        And the response errors should include "<field>"
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged

        Examples:
            | case                           | field         | body                                                                                                                                                  |
            | no day                         | handedOverAt  | { "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }] }                                                                                   |
            | no crops                       | items         | { "handedOverAt": "2026-05-20", "items": [] }                                                                                                         |
            | a repeated crop                | items         | { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }, { "id": "<mata>", "version": 0, "bedId": "<Sur>" }] } |
            | an unknown field               | items.0.notes | { "handedOverAt": "2026-05-20", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>", "notes": "x" }] }                                       |
            | a day not yet started on Earth | handedOverAt  | { "handedOverAt": "2026-05-23", "items": [{ "id": "<mata>", "version": 0, "bedId": "<Norte>" }] }                                                     |

    Scenario Outline: A request with <case> is refused and nothing changes in either account
        Given the gardener "elena" has a location named "Balcon"
        And the location "Balcon" has these beds:
            | name  | type       |
            | Largo | raised_bed |
        And the gardener "marta" edits the location "Balcon"
        And the bed "Norte" has these crops of the plant:
            | name   | x  | y  |
            | vecina | 50 | 50 |
        And the bed "Bandeja" has these crops of the plant:
            | name      | status    | sownAt     | version | x  | y  |
            | temprana  | growing   | 2026-02-01 |         | 10 | 10 |
            | mata      | growing   | 2026-03-01 |         | 30 | 10 |
            | cambiada  | growing   | 2026-02-01 | 3       | 50 | 10 |
            | cosechada | harvested | 2026-02-01 |         | 70 | 10 |
            | muerta    | dead      | 2026-02-01 |         | 90 | 10 |
            | prevista  | seeded    | 2026-06-01 |         | 10 | 30 |
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            { "handedOverAt": "<day>", "items": [{ "id": "<temprana>", "version": 0, "bedId": "<Norte>" }, <second>] }
            """
        Then the response status code should be <status>
        And the response body should contain
            """
            <body>
            """
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged

        Examples:
            | case                                 | day        | second                                                                                     | status | body                                                                                                  |
            | an outdated version                  | 2026-05-20 | { "id": "<cambiada>", "version": 2, "bedId": "<Norte>" }                                   | 412    | {}                                                                                                    |
            | an outdated version and no room      | 2026-05-20 | { "id": "<cambiada>", "version": 2, "bedId": "<Norte>", "position": { "x": 900, "y": 5 } } | 412    | {}                                                                                                    |
            | beds of two people                   | 2026-05-20 | { "id": "<mata>", "version": 0, "bedId": "<Largo>" }                                       | 409    | { "errors": { "conflictType": "differentOwner" } }                                                    |
            | a harvested crop                     | 2026-05-20 | { "id": "<cosechada>", "version": 0, "bedId": "<Norte>" }                                  | 409    | {}                                                                                                    |
            | a dead crop                          | 2026-05-20 | { "id": "<muerta>", "version": 0, "bedId": "<Norte>" }                                     | 409    | {}                                                                                                    |
            | a day before a crop entered its bed  | 2026-02-15 | { "id": "<mata>", "version": 0, "bedId": "<Norte>" }                                       | 400    | { "errors": { "items.1.handedOverAt": "must not be earlier than the day the crop entered its bed" } } |
            | a crop whose sowing is still planned | 2026-05-20 | { "id": "<prevista>", "version": 0, "bedId": "<Norte>" }                                   | 400    | { "errors": { "items.1.handedOverAt": "must not be earlier than the day the crop entered its bed" } } |
            | a crop outside the bed               | 2026-05-20 | { "id": "<mata>", "version": 0, "bedId": "<Norte>", "position": { "x": 900, "y": 5 } }     | 409    | { "errors": { "conflictType": "bounds", "itemIndex": "1", "cropId": "<mata>" } }                      |
            | a crop over another of the bed       | 2026-05-20 | { "id": "<mata>", "version": 0, "bedId": "<Norte>", "position": { "x": 52, "y": 50 } }     | 409    | { "errors": { "conflictType": "existing", "itemIndex": "1", "collidingWithCropId": "<vecina>" } }     |

    Scenario: Two crops of the request that would overlap are refused
        Given the bed "Bandeja" has these crops of the plant:
            | name | x  | y  |
            | a    | 10 | 10 |
            | b    | 30 | 10 |
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances/handover" with body
            """
            {
              "handedOverAt": "2026-05-20",
              "items": [
                { "id": "<a>", "version": 0, "bedId": "<Norte>", "position": { "x": 50, "y": 50 } },
                { "id": "<b>", "version": 0, "bedId": "<Norte>", "position": { "x": 52, "y": 50 } }
              ]
            }
            """
        Then the response status code should be 409
        And the response body should contain
            """
            { "errors": { "conflictType": "internal" } }
            """
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged

    Scenario: The receiver edits a crop that arrived like any other
        Given the bed "Bandeja" has these crops of the plant:
            | name | status  | x  | y  |
            | mata | growing | 20 | 20 |
        And the gardener "marta" handed over the crop "mata" to the bed "Norte" as "nueva" on "2026-05-18"
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/plant-instances/<nueva>" with body
            """
            { "notes": "Next to the door", "position": { "x": 40, "y": 40 } }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "id": "<nueva>", "notes": "Next to the door", "position": { "x": 40, "y": 40 }, "arrival": { "arrivedAt": "2026-05-18" } }
            """
        And response matches OpenAPI contract

    Scenario: The receiver transplants a crop that arrived like any other
        Given the bed "Bandeja" has these crops of the plant:
            | name | status  | x  | y  |
            | mata | growing | 20 | 20 |
        And the gardener "marta" handed over the crop "mata" to the bed "Norte" as "nueva" on "2026-05-18"
        And the gardener "lucia" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances/transplant" with body
            """
            { "transplantedAt": "2026-05-19", "items": [{ "id": "<nueva>", "version": 0, "bedId": "<Sur>" }] }
            """
        Then the response status code should be 200
        And the listed ids should be exactly those of "nueva"
        And the bed "Sur" should hold 1 active crops
        And response matches OpenAPI contract

    Scenario: The receiver removes a crop that arrived like any other
        Given the bed "Bandeja" has these crops of the plant:
            | name | status  | x  | y  |
            | mata | growing | 20 | 20 |
        And the gardener "marta" handed over the crop "mata" to the bed "Norte" as "nueva" on "2026-05-18"
        And the gardener "lucia" is signed in
        And I use If-Match '"0"'
        When I send a DELETE logged-in request to "/api/v1/plant-instances/<nueva>?reason=harvested&endedAt=2026-05-20"
        Then the response status code should be 204
        And the bed "Norte" should hold 0 active crops
        And response matches OpenAPI contract
