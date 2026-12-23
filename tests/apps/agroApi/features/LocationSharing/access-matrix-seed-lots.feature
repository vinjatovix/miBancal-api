@seedLots
Feature: Seed lots of the owner of a shared location
    As a gardener who sows in the garden of another person
    I want to choose among the seed lots of its owner
    So that the owner knows which seeds were sown

    Background:
        Given a family exists
        And a plant with min spacing 10 exists
        And the gardener "lucia" has an activated account
        And the gardener "marta" has an activated account
        And the gardener "andres" has an activated account
        And the gardener "nora" has an activated account
        And the gardener "lucia" has a location named "Huerta"
        And the location "Huerta" has a bed named "Norte"
        And the gardener "marta" has a location named "Balcon"
        And the location "Balcon" has a bed named "Maceta"
        And the gardener "lucia" has a seed lot named "Sobre" of the plant
        And the gardener "marta" has a seed lot named "Bote" of the plant
        And the gardener "marta" edits the location "Huerta"
        And the gardener "andres" no longer edits the location "Huerta"

    Scenario Outline: <gardener> reads a lot of the owner with status <status>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/seed-lots/<Sobre>"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | gardener | status |
            | lucia    | 200    |
            | marta    | 200    |
            | andres   | 404    |
            | nora     | 404    |

    Scenario: The record of a lot does not hold its germination
        Given the gardener "marta" is signed in
        When I send a GET logged-in request to "/api/v1/seed-lots/<Sobre>"
        Then the response status code should be 200
        And the response body should not have the fields "sown, germinated, percentage, germinationRatio"

    Scenario Outline: <gardener> reads the germination of a lot of the owner with status <status>
        Given the gardener "<gardener>" is signed in
        When I send a GET logged-in request to "/api/v1/seed-lots/<Sobre>/germination-ratio"
        Then the response status code should be <status>
        And response matches OpenAPI contract

        Examples:
            | gardener | status |
            | lucia    | 200    |
            | marta    | 403    |
            | andres   | 404    |
            | nora     | 404    |

    Scenario: The owner corrects their lot
        Given the gardener "lucia" is signed in
        When I use If-Match '"0"'
        And I send a PATCH logged-in request to "/api/v1/seed-lots/<Sobre>" with body
            """
            { "variety": "Romana" }
            """
        Then the response status code should be 200
        And response matches OpenAPI contract

    Scenario: The owner deletes their lot
        Given the gardener "lucia" is signed in
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1/seed-lots/<Sobre>"
        Then the response status code should be 204

    Scenario Outline: <gardener> cannot correct a lot of the owner
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a PATCH logged-in request to "/api/v1/seed-lots/<Sobre>" with body
            """
            { "variety": "Romana" }
            """
        Then the response status code should be <status>
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | status |
            | marta    | 403    |
            | andres   | 404    |
            | nora     | 404    |

    Scenario Outline: <gardener> cannot delete a lot of the owner
        Given the gardener "<gardener>" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I use If-Match '"0"'
        And I send a DELETE logged-in request to "/api/v1/seed-lots/<Sobre>"
        Then the response status code should be <status>
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | gardener | status |
            | marta    | 403    |
            | andres   | 404    |
            | nora     | 404    |

    Scenario: The germination of the owner's lot counts what an editor sowed
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/plant-instances" with body
            """
            { "id": "aaaaaaaa-0000-4000-8000-000000000001", "plantId": "<plantId>", "bedId": "<Norte>", "sownAt": "2026-05-01", "position": { "x": 50, "y": 50 }, "seedLotId": "<Sobre>" }
            """
        Then the response status code should be 201
        And the gardener "lucia" should read from "/api/v1/seed-lots/<Sobre>/germination-ratio" a body containing
            """
            { "seedLotId": "<Sobre>", "sown": 1 }
            """
        And response matches OpenAPI contract

    Scenario Outline: An editor cannot sow the lot <lot> in the bed <bed> of another owner
        Given the gardener "marta" is signed in
        And the stored gardens of "lucia" and "marta" are recorded
        When I send a POST logged-in request to "/api/v1/plant-instances" with body
            """
            { "id": "aaaaaaaa-0000-4000-8000-000000000001", "plantId": "<plantId>", "bedId": "<<bed>>", "sownAt": "2026-05-01", "position": { "x": 50, "y": 50 }, "seedLotId": "<<lot>>" }
            """
        Then the response status code should be 400
        And the response errors should include "seedLotId"
        And the stored gardens of "lucia" and "marta" should be unchanged
        And response matches OpenAPI contract

        Examples:
            | lot   | bed    |
            | Bote  | Norte  |
            | Sobre | Maceta |

    Scenario: A lot that an editor creates belongs to the editor
        Given the gardener "marta" is signed in
        When I send a POST logged-in request to "/api/v1/seed-lots" with body
            """
            { "id": "aaaaaaaa-0000-4000-8000-000000000002", "plantId": "<plantId>", "origin": "purchased" }
            """
        Then the response status code should be 201
        And the stored lot "aaaaaaaa-0000-4000-8000-000000000002" should belong to "marta" and name "marta" as its last editor
        And response matches OpenAPI contract
