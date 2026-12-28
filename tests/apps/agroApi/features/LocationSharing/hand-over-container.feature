@locations
Feature: Hand over a container to a shared garden
    As someone who helps in the garden of another person
    I want to give them a pot with everything that grows in it
    So that they do not have to create it again

    Background:
        Given today is "2026-05-20"
        And a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the gardener "marta" has a location named "Terraza"
        And the gardener "marta" edits the location "Huerta"
        And the gardener "marta" is signed in

    Scenario: A pot arrives with its growing crops in the same places, and without a place of its own
        Given the location "Terraza" has these beds:
            | name   | type      | environment | width | height | x  | y  | rotation |
            | Tiesto | container | indoor      | 60    | 40     | 10 | 20 | 90       |
        And the bed "Tiesto" has these crops of the plant:
            | name     | status  | sownAt     | germinatedAt | variety | notes      | x  | y  |
            | pimiento | growing | 2026-03-10 | 2026-03-20   | Padron  | Water less | 10 | 10 |
            | albahaca | planted | 2026-03-01 |              |         |            | 30 | 10 |
            | oregano  | seeded  | 2026-03-20 |              |         |            | 50 | 10 |
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 201
        And the response should have ETag '"0"'
        And response matches OpenAPI contract
        And the response body should not have the fields "position,rotation,netOrientation"
        And the response body should identify none of "pimiento, albahaca, oregano, Terraza"
        And the response body should not hold the id of "Tiesto"
        And the bed of the response is called "nuevo" and its crops "albahaca2, pimiento2, oregano2"
        And the stored bed "nuevo" should be exactly:
            """
            {
              "userId": "<lucia>", "locationId": "<Huerta>", "name": "Tiesto", "bedType": "container", "environment": "indoor",
              "width": 60, "height": 40, "depth": 30, "shape": { "kind": "rectangle" }, "latitude": 40.4168, "longitude": -3.7038, "deleted": false, "version": 0
            }
            """
        And the stored bed "nuevo" should have been created by "marta"
        And the stored crop "pimiento2" should be exactly:
            """
            {
              "userId": "<lucia>", "bedId": "<nuevo>", "plantId": "<plantId>", "sownAt": "2026-03-10", "germinatedAt": "2026-03-20",
              "variety": "Padron", "position": { "x": 10, "y": 10 }, "growthStatus": "growing",
              "arrival": { "arrivedAt": "2026-05-20" }, "instanceStatus": "active", "version": 0
            }
            """
        And the stored crop "oregano2" should be exactly:
            """
            {
              "userId": "<lucia>", "bedId": "<nuevo>", "plantId": "<plantId>", "sownAt": "2026-03-20",
              "position": { "x": 50, "y": 10 }, "growthStatus": "seeded",
              "arrival": { "arrivedAt": "2026-05-20" }, "instanceStatus": "active", "version": 0
            }
            """
        And the stored crop "pimiento" should be removed with reason "handed_over", end day "2026-05-20" and growth status "growing"
        And the handover entries of "marta" should be exactly:
            | direction | bed    | location | crops                       | date       | author |
            | departure | Tiesto | Terraza  | albahaca, pimiento, oregano | 2026-05-20 | marta  |
        And the handover entries of "lucia" should be exactly:
            | direction | bed   | bedName | location | crops                          | date       | author |
            | arrival   | nuevo | Tiesto  | Huerta   | albahaca2, pimiento2, oregano2 | 2026-05-20 | marta  |
        And the stored records of "lucia" should identify none of "Terraza, pimiento, albahaca, oregano"
        And the stored records of "lucia" should hold the id of none of "Tiesto"
        And the stored records of "marta" should identify none of "Huerta, nuevo, pimiento2, albahaca2, oregano2"
        And the outbox eventNames in _id order should be "plant-instance.removed, plant-instance.removed, plant-instance.removed, bed.deleted"

    Scenario: The pot no longer exists for whoever gave it
        Given the location "Terraza" has these beds:
            | name   | type      |
            | Tiesto | container |
        And the gardener "marta" handed over the bed "Tiesto" to the location "Huerta" as "nuevo" on "2026-05-20"
        When I send a GET logged-in request to "/api/v1/beds/<Tiesto>"
        Then the response status code should be 404
        And response matches OpenAPI contract

    Scenario Outline: An empty <type> can be handed over
        Given the location "Terraza" has these beds:
            | name   | type   |
            | Tiesto | <type> |
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the bed of the response is called "nuevo" and its crops ""
        And the response body should contain
            """
            { "bedType": "<type>", "locationId": "<Huerta>" }
            """
        And the handover entries of "marta" should be exactly:
            | direction | bed    | location | crops | date       | author |
            | departure | Tiesto | Terraza  |       | 2026-05-20 | marta  |
        And the handover entries of "lucia" should be exactly:
            | direction | bed   | bedName | location | crops | date       | author |
            | arrival   | nuevo | Tiesto  | Huerta   |       | 2026-05-20 | marta  |

        Examples:
            | type      |
            | container |
            | seedbed   |

    Scenario: A pot that was in no garden arrives, and its departure names none
        Given the gardener "marta" has a container bed named "Tiesto" without a location
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-18" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the bed of the response is called "nuevo" and its crops ""
        And the handover entries of "marta" should be exactly:
            | direction | bed    | location | crops | date       | author |
            | departure | Tiesto |          |       | 2026-05-18 | marta  |

    Scenario: The harvested and the dead crops do not pass, and are closed as they ended
        Given the location "Terraza" has these beds:
            | name   | type      |
            | Tiesto | container |
        And the bed "Tiesto" has these crops of the plant:
            | name     | status    | sownAt     | x  | y  |
            | pimiento | growing   | 2026-03-01 | 10 | 10 |
            | albahaca | dead      | 2026-03-02 | 30 | 10 |
            | oregano  | harvested | 2026-03-03 | 50 | 10 |
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-18" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the bed of the response is called "nuevo" and its crops "pimiento2"
        And the bed "nuevo" should hold 1 active crops
        And the stored crop "pimiento" should be removed with reason "handed_over", end day "2026-05-18" and growth status "growing"
        And the stored crop "albahaca" should be removed with reason "dead", end day "2026-05-18" and growth status "dead"
        And the stored crop "oregano" should be removed with reason "harvested", end day "2026-05-18" and growth status "harvested"
        And the handover entries of "marta" should be exactly:
            | direction | bed    | location | crops    | date       | author |
            | departure | Tiesto | Terraza  | pimiento | 2026-05-18 | marta  |

    Scenario: A pot with only finished crops arrives empty
        Given the location "Terraza" has these beds:
            | name   | type      |
            | Tiesto | container |
        And the bed "Tiesto" has these crops of the plant:
            | name     | status    | sownAt     |
            | albahaca | dead      | 2026-03-02 |
            | oregano  | harvested | 2026-03-03 |
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the bed of the response is called "nuevo" and its crops ""
        And the handover entries of "lucia" should be exactly:
            | direction | bed   | bedName | location | crops | date       | author |
            | arrival   | nuevo | Tiesto  | Huerta   |       | 2026-05-20 | marta  |

    Scenario: A pot of a greenhouse arrives outdoors, although other beds stand where it stood
        Given the location "Huerta" has a greenhouse named "Cristal"
        And the location "Huerta" has these beds:
            | name  | type       | x  | y  |
            | Norte | raised_bed | 10 | 20 |
        And the location "Terraza" has these beds:
            | name   | type      | environment | x  | y  |
            | Tiesto | container | greenhouse  | 10 | 20 |
        And the gardener "lucia" holds the layout tag of the location "Huerta"
        And the gardener "marta" holds the layout tag of the location "Terraza"
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 201
        And response matches OpenAPI contract
        And the bed of the response is called "nuevo" and its crops ""
        And the response body should contain
            """
            { "environment": "outdoor" }
            """
        And the response body should not have the fields "position,rotation,netOrientation"
        And the layout tag that "lucia" held should be outdated
        And the layout tag that "marta" held should be outdated

    Scenario: The new pot waits among the unplaced beds of the garden
        Given the location "Huerta" has these beds:
            | name  | type       | x  | y  |
            | Norte | raised_bed | 10 | 20 |
        And the location "Terraza" has these beds:
            | name   | type      | x  | y  |
            | Tiesto | container | 10 | 20 |
        And the gardener "marta" handed over the bed "Tiesto" to the location "Huerta" as "nuevo" on "2026-05-20"
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/layout"
        Then the response status code should be 200
        And the response body should contain
            """
            { "placedBeds": [{ "id": "<Norte>" }], "unplacedBeds": [{ "id": "<nuevo>" }] }
            """
        And response matches OpenAPI contract

    Scenario Outline: A handover without If-Match is refused first, even with <case>
        Given the location "Terraza" has these beds:
            | name   | type      |
            | Tiesto | container |
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            <body>
            """
        Then the response status code should be 428
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged

        Examples:
            | case         | body                                                       |
            | a right body | { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" } |
            | a wrong body | { "handedOverAt": "yesterday" }                            |

    Scenario Outline: A handover with <case> is refused and nothing changes in either account
        Given the location "Terraza" has these beds:
            | name   | type      |
            | Tiesto | container |
        And the bed "Tiesto" has these crops of the plant:
            | name     | status   | sownAt     | x  | y  |
            | oregano  | growing  | 2026-02-01 | 10 | 10 |
            | pimiento | <pepper> | 2026-03-01 | 30 | 10 |
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"<version>"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "handedOverAt": "<day>"<rest> }
            """
        Then the response status code should be <status>
        And the response body should contain
            """
            <body>
            """
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged

        Examples:
            | case                                    | pepper    | version | day        | rest                                                       | status | body                                                                                                                  |
            | no garden                               | growing   | 0       | 2026-05-20 |                                                            | 400    | {}                                                                                                                    |
            | a position                              | growing   | 0       | 2026-05-20 | , "locationId": "<Huerta>", "position": { "x": 0, "y": 0 } | 400    | { "errors": { "position": "Unknown field" } }                                                                         |
            | a rotation                              | growing   | 0       | 2026-05-20 | , "locationId": "<Huerta>", "rotation": 90                 | 400    | { "errors": { "rotation": "Unknown field" } }                                                                         |
            | a day not yet started on Earth          | growing   | 0       | 2026-05-23 | , "locationId": "<Huerta>"                                 | 400    | { "errors": { "handedOverAt": "must not be in the future" } }                                                         |
            | an outdated version                     | growing   | 7       | 2026-05-20 | , "locationId": "<Huerta>"                                 | 412    | {}                                                                                                                    |
            | a day before a crop entered the pot     | growing   | 0       | 2026-02-15 | , "locationId": "<Huerta>"                                 | 400    | { "errors": { "handedOverAt": "must not be earlier than the day the crop entered its bed", "cropId": "<pimiento>" } } |
            | a day before a dead crop entered it     | dead      | 0       | 2026-02-15 | , "locationId": "<Huerta>"                                 | 400    | { "errors": { "handedOverAt": "must not be earlier than the day the crop entered its bed", "cropId": "<pimiento>" } } |
            | a day before a harvested one entered it | harvested | 0       | 2026-02-15 | , "locationId": "<Huerta>"                                 | 400    | { "errors": { "handedOverAt": "must not be earlier than the day the crop entered its bed", "cropId": "<pimiento>" } } |

    Scenario: A pot with a crop whose sowing is still planned is refused, and the answer names it
        Given the location "Terraza" has these beds:
            | name   | type      |
            | Tiesto | container |
        And the bed "Tiesto" has these crops of the plant:
            | name     | status  | sownAt     | x  | y  |
            | pimiento | growing | 2026-03-01 | 10 | 10 |
            | lechuga  | seeded  | 2026-05-27 | 30 | 10 |
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Tiesto>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 400
        And the response errors should be exactly:
            """
            { "handedOverAt": "must not be earlier than the day the crop entered its bed", "cropId": "<lechuga>" }
            """
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged

    Scenario Outline: A <type> bed cannot be handed over
        Given the location "Terraza" has these beds:
            | name  | type   |
            | Largo | <type> |
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Largo>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 409
        And the response errors should be exactly:
            """
            { "conflictType": "immovableBedType", "bedId": "<Largo>", "bedType": "<type>" }
            """
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged

        Examples:
            | type       |
            | in_ground  |
            | raised_bed |

    Scenario: A fixed bed that is in no garden cannot be handed over either
        Given the gardener "marta" has a raised_bed bed named "Largo" without a location
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a POST logged-in request to "/api/v1/beds/<Largo>/handover" with body
            """
            { "locationId": "<Huerta>", "handedOverAt": "2026-05-20" }
            """
        Then the response status code should be 409
        And the response errors should be exactly:
            """
            { "conflictType": "immovableBedType", "bedId": "<Largo>", "bedType": "raised_bed" }
            """
        And response matches OpenAPI contract
        And the stored gardens of "lucia" and "marta" should be unchanged
