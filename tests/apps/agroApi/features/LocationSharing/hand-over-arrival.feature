@locations
Feature: What the receiver knows about a crop that arrived
    As the owner of a garden that others help me with
    I want to know when a plant arrived and how old it is
    So that my garden does not look as if it had grown there since it was sown

    Background:
        Given today is "2026-05-20"
        And a family exists
        And a plant with base 10 °C and cut-off 30 °C has the milestones:
            | milestone | targetGdd | fromEvent  |
            | flowering | 5000      | transplant |
            | harvest   | 5000      | sowing     |
        And the gardener "lucia" is the user of the shared tests
        And the gardener "marta" has an activated account
        And the gardener "nora" has an activated account
        And a site "Huerta" at 40.4168, -3.7038
        And the location "Huerta" has these beds:
            | name      | type       | x   | y |
            | Norte     | raised_bed | 0   | 0 |
            | Semillero | seedbed    | 300 | 0 |
        And the gardener "marta" has a location named "Terraza"
        And the location "Terraza" has these beds:
            | name    | type      | x   | y |
            | Bandeja | seedbed   | 0   | 0 |
            | Tiesto  | container | 300 | 0 |
        And the gardener "marta" edits the location "Huerta"
        And the gardener "nora" edits the location "Huerta"
        And the gardener "marta" has these seed lots of the plant:
            | name  | variety  |
            | Sobre | Marmande |
        And the bed "Bandeja" has these crops of the plant:
            | name     | status  | sownAt     | germinatedAt | variety | notes       | lot   | boughtOn   | estimated | x  | y  |
            | sembrado | growing | 2026-03-01 | 2026-03-09   | Cherry  | Keep it dry | Sobre |            |           | 10 | 10 |
            | comprado | growing | 2026-03-01 |              | Raf     |             |       | 2026-04-01 | yes       | 50 | 10 |
            | plantel  | growing | 2026-03-01 |              |         |             |       |            |           | 80 | 10 |
        And the bed "Tiesto" has these crops of the plant:
            | name  | status  | sownAt     | x  | y  |
            | menta | growing | 2026-03-01 | 10 | 10 |
        And the bed "Norte" has these crops of the plant:
            | name   | status  | sownAt     | x  | y  |
            | propio | growing | 2026-03-01 | 80 | 80 |
        And the gardener "marta" handed over the crop "sembrado" to the bed "Norte" as "llegado" on "2026-05-12"
        And the gardener "marta" handed over the crop "comprado" to the bed "Norte" as "estimado" on "2026-05-12"
        And the gardener "marta" handed over the crop "plantel" to the bed "Semillero" as "bandejado" on "2026-05-12"
        And the gardener "marta" handed over the bed "Tiesto" to the location "Huerta" as "nuevo" on "2026-05-12"

    Scenario Outline: <gardener> reads where in time a crop that arrived comes from
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<llegado>"
        Then the response status code should be 200
        And the response body should contain
            """
            {
              "id": "<llegado>", "bedId": "<Norte>", "sownAt": "2026-03-01", "germinatedAt": "2026-03-09", "variety": "Cherry",
              "arrival": { "arrivedAt": "2026-05-12" }, "metadata": { "createdBy": "marta" }
            }
            """
        And the response body should not have the fields "notes,seedLotId,holeId,boughtSeedling,transplants,transplantedAt,arrival.sownAtEstimated"
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | nora     |
            | marta    |

    Scenario: A crop with a guessed sowing day arrives with that mark and is no longer a bought seedling
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<estimado>"
        Then the response status code should be 200
        And the response body should contain
            """
            { "sownAt": "2026-03-01", "variety": "Raf", "arrival": { "arrivedAt": "2026-05-12", "sownAtEstimated": true } }
            """
        And the response body should not have the fields "boughtSeedling"
        And response matches OpenAPI contract

    Scenario: A crop that did not arrive says nothing about an arrival
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<propio>"
        Then the response status code should be 200
        And the response body should not have the fields "arrival"
        And response matches OpenAPI contract

    Scenario: The list of a bed tells the crops that arrived from the others
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances?filter[bedId][eq]=<Norte>"
        Then the response status code should be 200
        And the arrivals of the listed crops should be:
            | crop     | arrivedAt  | estimated |
            | propio   |            |           |
            | llegado  | 2026-05-12 |           |
            | estimado | 2026-05-12 | yes       |
        And response matches OpenAPI contract

    Scenario: The container that arrived shows the arrival of its crops
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/beds/<nuevo>?include=plantInstances"
        Then the response status code should be 200
        And the response body should contain
            """
            {
              "name": "Tiesto",
              "plantInstances": [{ "id": "<nuevo menta>", "sownAt": "2026-03-01", "arrival": { "arrivedAt": "2026-05-12" } }]
            }
            """
        And response matches OpenAPI contract

    Scenario: The canvas counts a crop in its bed from the day it arrived
        Given the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/locations/<Huerta>/layout"
        Then the response status code should be 200
        And the canvas should show these crops in their beds since:
            | crop      | bed       | enteredAt  |
            | propio    | Norte     | 2026-03-01 |
            | llegado   | Norte     | 2026-05-12 |
            | estimado  | Norte     | 2026-05-12 |
            | bandejado | Semillero | 2026-05-12 |
        And response matches OpenAPI contract

    Scenario: The history counts the stay of a crop that ended from the day it arrived
        Given the crop "llegado" was harvested on "2026-05-18"
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/history?filter[bedId][eq]=<Norte>"
        Then the response status code should be 200
        And the history should hold the stays:
            | crop    | bed   | enteredAt  | endedAt    | endReason |
            | llegado | Norte | 2026-05-12 | 2026-05-18 | harvested |
        And response matches OpenAPI contract

    Scenario Outline: The forecast of <crop> counts from its sowing, <mark>
        Given site "Huerta" recorded 14 to 26 °C on each of the last 80 days
        And site "Huerta" has a forecast of 14 to 26 °C for the next 16 days
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<<crop>>?include=thermalProgress"
        Then the response status code should be 200
        And the crop thermal progress should be tracked as of today
        And the harvest milestone should count from 80 days ago
        And the harvest milestone should count from <day>
        And the crop thermal progress should have no warnings
        And the crop thermal progress should count 0 days indoors and 0 days without weather
        And response matches OpenAPI contract

        Examples:
            | crop     | mark                             | day                     |
            | llegado  | which its giver recorded         | a recorded day          |
            | estimado | which its giver had only guessed | an estimated sowing day |

    Scenario: What counts from the transplant starts on the arrival in a bed that is not a seedbed
        Given site "Huerta" recorded 14 to 26 °C on each of the last 80 days
        And site "Huerta" has a forecast of 14 to 26 °C for the next 16 days
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<llegado>?include=thermalProgress"
        Then the response status code should be 200
        And the flowering milestone should count from 8 days ago
        And the flowering milestone should count from a recorded day
        And response matches OpenAPI contract

    Scenario: What counts from the transplant waits while the crop is in the seedbed where it arrived
        Given site "Huerta" recorded 14 to 26 °C on each of the last 80 days
        And site "Huerta" has a forecast of 14 to 26 °C for the next 16 days
        And the gardener "lucia" is signed in
        When I send a GET logged-in request to "/api/v1/plant-instances/<bandejado>?include=thermalProgress"
        Then the response status code should be 200
        And the flowering milestone should be awaitingTransplant
        And the harvest milestone should count from 80 days ago
        And response matches OpenAPI contract

    Scenario Outline: <gardener> corrects the sowing day and the mark of a guess goes away
        Given the gardener "<gardener>" is signed in
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/plant-instances/<estimado>" with body
            """
            { "sownAt": "2026-03-20" }
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "sownAt": "2026-03-20", "arrival": { "arrivedAt": "2026-05-12" }, "version": 1 }
            """
        And the response body should not have the fields "arrival.sownAtEstimated"
        And the stored arrival of the crop "estimado" should be on "2026-05-12" with a recorded sowing day
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | nora     |

    Scenario Outline: <gardener> corrects several crops at once and each keeps the day it arrived
        Given the gardener "<gardener>" is signed in
        When I send a PATCH logged-in request to "/api/v1/plant-instances/batch" with body
            """
            {
              "items": [
                { "id": "<estimado>", "version": 0, "sownAt": "2026-03-20" },
                { "id": "<llegado>", "version": 0, "sownAt": "2026-03-02" }
              ]
            }
            """
        Then the response status code should be 200
        And the stored arrival of the crop "estimado" should be on "2026-05-12" with a recorded sowing day
        And the stored arrival of the crop "llegado" should be on "2026-05-12" with a recorded sowing day
        And response matches OpenAPI contract

        Examples:
            | gardener |
            | lucia    |
            | nora     |

    Scenario Outline: Sending <change> to a crop that arrived changes nothing
        Given the gardener "lucia" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/plant-instances/<estimado>" with body
            """
            <change>
            """
        Then the response status code should be 200
        And the response body should contain
            """
            { "sownAt": "2026-03-01", "arrival": { "arrivedAt": "2026-05-12", "sownAtEstimated": true }, "version": 0 }
            """
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | change                     |
            | { "sownAt": "2026-03-01" } |
            | { "seedLotId": null }      |
            | { "boughtSeedling": null } |

    Scenario Outline: A crop that arrived refuses <change> at <field>
        Given the gardener "lucia" has these seed lots of the plant:
            | name | variety |
            | Bote | Raf     |
        And the gardener "lucia" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        And I use If-Match '"0"'
        When I send a PATCH logged-in request to "/api/v1/plant-instances/<estimado>" with body
            """
            <change>
            """
        Then the response status code should be 400
        And the response errors should include "<field>"
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | change                                              | field          |
            | { "sownAt": "2026-05-13" }                          | sownAt         |
            | { "seedLotId": "<Bote>" }                           | seedLotId      |
            | { "boughtSeedling": { "plantedAt": "2026-05-12" } } | boughtSeedling |
            | { "boughtSeedling": { "sownAtEstimated": false } }  | boughtSeedling |

    Scenario Outline: A batch blames the crop that arrived for <change>
        Given the gardener "lucia" has these seed lots of the plant:
            | name | variety |
            | Bote | Raf     |
        And the gardener "nora" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a PATCH logged-in request to "/api/v1/plant-instances/batch" with body
            """
            {
              "items": [
                { "id": "<propio>", "version": 0, "notes": "Strong stem" },
                { "id": "<estimado>", "version": 0, <change> }
              ]
            }
            """
        Then the response status code should be 400
        And the response errors should include "items.1.<field>"
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | change                                        | field          |
            | "sownAt": "2026-05-13"                        | sownAt         |
            | "seedLotId": "<Bote>"                         | seedLotId      |
            | "boughtSeedling": { "sownAtEstimated": true } | boughtSeedling |
